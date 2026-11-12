// Lekcja 4, W3: asystent podróży. Pięć kart z tych samych funkcji, z których korzystają narzędzia agenta
// (lib/zrodla.ts). Każda karta ma własny stan: jedno źródło może zawieść, pozostałe działają dalej.
// Nigdy nie wstawiamy danych zastępczych ani wymyślonych.
import { czasPolski, czasWStrefie, dzisiaj, miejscePoId, pogodaDlaMiejsca, swieta, type Miejsce, waluty, wikipedia, znajdzMiasto } from "./zrodla";

export type Karta = {
  klucz: "pogoda" | "waluty" | "swieta" | "wikipedia" | "czas";
  tytul: string;
  stan: "ok" | "brak";
  wartosc?: string;      // główna wartość z jednostką
  szczegoly?: string[];  // dodatkowe linijki
  link?: string;
  zrodlo: string;
  pobrano: string;       // czas polski
  blad?: string;         // przy stanie „brak”
};

export type Dashboard =
  | { ok: true; id: number; miasto: string; region: string; kraj: string; kodKraju: string; data: string; karty: Karta[] }
  | { ok: false; blad: string };

// Waluta kraju (ISO 3166 → ISO 4217). Stała lista najczęstszych kierunków; brak na liście = karta „Brak danych”.
const STREFA_EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
const WALUTY: Record<string, string> = {
  ...Object.fromEntries(STREFA_EURO.map((k) => [k, "EUR"])),
  US: "USD", GB: "GBP", CH: "CHF", CZ: "CZK", HU: "HUF", NO: "NOK", SE: "SEK", DK: "DKK", IS: "ISK",
  RO: "RON", BG: "BGN", TR: "TRY", UA: "UAH", JP: "JPY", CN: "CNY", CA: "CAD", AU: "AUD", NZ: "NZD",
  MX: "MXN", BR: "BRL", ZA: "ZAR", IN: "INR", IL: "ILS", TH: "THB", KR: "KRW", SG: "SGD", HK: "HKD",
  ID: "IDR", MY: "MYR", PH: "PHP", CL: "CLP",
};

function brak(klucz: Karta["klucz"], tytul: string, zrodlo: string, blad: string): Karta {
  return { klucz, tytul, stan: "brak", zrodlo, pobrano: czasPolski(), blad };
}

// Polskie skróty z kropką, po których zdanie się NIE kończy (np. „Położona jest ok. 50 km…”).
const SKROTY = new Set(["ok", "np", "m.in", "tzw", "tj", "ul", "r", "w", "wg", "ks", "św", "tys", "mln", "mld", "n.p.m", "p.n.e", "n.e", "zm", "ur", "gen", "prof", "dr", "im", "pow", "km", "ang", "łac", "niem", "port", "hiszp", "wł", "fr"]);

function dwaZdania(tekst: string) {
  const slowa = tekst.split(/\s+/);
  let wynik = "";
  let zdania = 0;
  for (let i = 0; i < slowa.length; i++) {
    const slowo = slowa[i];
    wynik += (wynik ? " " : "") + slowo;
    const koniec = /[.!?]$/.test(slowo);
    const skrot = SKROTY.has(slowo.replace(/[.!?]+$/, "").toLowerCase().replace(/^[(„"]+/, ""));
    const nastepne = slowa[i + 1] ?? "";
    // Koniec zdania: kropka, to nie skrót, a następne słowo zaczyna się wielką literą (albo to koniec tekstu).
    if (koniec && !skrot && (!nastepne || /^[„"(]?[A-ZĄĆĘŁŃÓŚŹŻ]/.test(nastepne))) {
      zdania += 1;
      if (zdania === 2) break;
    }
  }
  return wynik.trim();
}

async function kartaPogody(m: Miejsce, data: string): Promise<Karta> {
  const p = await pogodaDlaMiejsca(m, data);
  if (!p.ok) return brak("pogoda", "Pogoda", "Open-Meteo", p.blad);
  return {
    klucz: "pogoda", tytul: "Pogoda", stan: "ok",
    wartosc: `${p.temperaturaMin} … ${p.temperaturaMax}`,
    szczegoly: [`${p.opis}, ${data}`, `szansa opadów: ${p.szansaOpadow}`, `wiatr do ${p.wiatrMax}`],
    zrodlo: p.zrodlo, pobrano: p.pobrano,
  };
}

async function kartaWalut(kodKraju: string): Promise<Karta> {
  if (kodKraju === "PL") {
    return {
      klucz: "waluty", tytul: "Waluta", stan: "ok", wartosc: "złoty (PLN)",
      szczegoly: ["Polska — przeliczenie niepotrzebne"], zrodlo: "—", pobrano: czasPolski(),
    };
  }
  const kod = WALUTY[kodKraju];
  if (!kod) return brak("waluty", "Waluta", "NBP", `Nie znam waluty kraju o kodzie ${kodKraju}.`);
  const w = await waluty(kod, 100);
  if (!w.ok) return brak("waluty", "Waluta", "NBP", w.blad);
  return {
    klucz: "waluty", tytul: "Waluta", stan: "ok",
    wartosc: `1 ${w.waluta} = ${w.kursSredni.toLocaleString("pl-PL", { maximumFractionDigits: 4 })} zł`,
    szczegoly: [
      `${w.nazwa}`,
      w.przeliczenie ? `100 ${w.waluta} = ${w.przeliczenie.wynik.toLocaleString("pl-PL")} zł` : "",
      `kurs z dnia ${w.dataKursu}`,
    ].filter(Boolean),
    zrodlo: w.zrodlo, pobrano: w.pobrano,
  };
}

async function kartaSwiat(kodKraju: string, data: string): Promise<Karta> {
  const rok = Number(data.slice(0, 4));
  const [ten, nastepny] = await Promise.all([swieta(kodKraju, rok), swieta(kodKraju, rok + 1)]);
  if (!ten.ok) return brak("swieta", "Dni wolne", "Nager.Date", ten.blad);
  const dni = [...ten.dni, ...(nastepny.ok ? nastepny.dni : [])].filter((d) => d.data >= data).slice(0, 3);
  if (dni.length === 0) return brak("swieta", "Dni wolne", "Nager.Date", "Brak danych o najbliższych dniach wolnych.");
  return {
    klucz: "swieta", tytul: "Dni wolne", stan: "ok",
    wartosc: `${dni[0].data}`,
    szczegoly: dni.map((d) => `${d.data} — ${d.nazwa}`),
    zrodlo: ten.zrodlo, pobrano: ten.pobrano,
  };
}

async function kartaWiki(miasto: string): Promise<Karta> {
  const w = await wikipedia(miasto);
  if (!w.ok) return brak("wikipedia", "O mieście", "Wikipedia (pl)", w.blad);
  return {
    klucz: "wikipedia", tytul: "O mieście", stan: "ok",
    wartosc: w.tytul, szczegoly: [dwaZdania(w.streszczenie)], link: w.link,
    zrodlo: w.zrodlo, pobrano: w.pobrano,
  };
}

function kartaCzasu(strefa: string): Karta {
  const c = czasWStrefie(strefa);
  return {
    klucz: "czas", tytul: "Czas na miejscu", stan: "ok",
    wartosc: c.godzina, szczegoly: [`${c.dzienTygodnia}, ${c.data}`, c.roznicaWzgledemPolski, strefa],
    zrodlo: c.zrodlo, pobrano: c.pobrano,
  };
}

const KOLEJNOSC: Karta["klucz"][] = ["pogoda", "waluty", "swieta", "wikipedia", "czas"];
const TYTULY: Record<Karta["klucz"], [string, string]> = {
  pogoda: ["Pogoda", "Open-Meteo"], waluty: ["Waluta", "NBP"], swieta: ["Dni wolne", "Nager.Date"],
  wikipedia: ["O mieście", "Wikipedia (pl)"], czas: ["Czas na miejscu", "zegar serwera"],
};

export async function zbierzDashboard(miasto: string, data?: string, id?: number): Promise<Dashboard> {
  let m;
  try {
    // Miejsce wybrane z listy podpowiedzi idzie po identyfikatorze; wpisane ręcznie — po nazwie.
    m = id ? await miejscePoId(id) : await znajdzMiasto(miasto);
  } catch {
    return { ok: false, blad: "Wyszukiwarka miast nie odpowiada. Spróbuj odświeżyć." };
  }
  if (!m) return { ok: false, blad: `Nie znalazłem miasta „${miasto}”. Sprawdź nazwę.` };
  const dzien = data ?? dzisiaj(m.strefa);

  // allSettled: wyjątek w jednym źródle nie psuje pozostałych kart.
  const wyniki = await Promise.allSettled([
    kartaPogody(m, dzien),
    kartaWalut(m.kodKraju),
    kartaSwiat(m.kodKraju, dzien),
    kartaWiki(m.nazwa),
    Promise.resolve().then(() => kartaCzasu(m.strefa)),
  ]);
  const karty = wyniki.map((w, i) => {
    if (w.status === "fulfilled") return w.value;
    const klucz = KOLEJNOSC[i];
    return brak(klucz, TYTULY[klucz][0], TYTULY[klucz][1], "Źródło nie odpowiada.");
  });
  return { ok: true, id: m.id, miasto: m.nazwa, region: m.region, kraj: m.kraj, kodKraju: m.kodKraju, data: dzien, karty };
}
