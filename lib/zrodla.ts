// Lekcja 4, W1: funkcje pobierające dane z darmowych źródeł (bez kluczy API).
// Z tych samych funkcji korzystają narzędzia agenta (lib/narzedzia.ts) i dashboard (W3).
//
// Wspólne granice każdego źródła (pilnuje ich kod, nie instrukcja dla modelu):
// - stały, zatwierdzony serwer — adres zapytania budujemy sami, model podaje tylko parametry,
// - limit czasu 10 s i limit wielkości odpowiedzi 300 KB,
// - zwracamy tylko potrzebne pola i godzinę pobrania,
// - błąd = czytelny komunikat po polsku ({ ok: false, blad }), nigdy wyjątek aplikacji.

export type Wynik<T> = ({ ok: true } & T & { zrodlo: string; pobrano: string }) | { ok: false; blad: string };

const LIMIT_CZASU_MS = 10_000; // W2 standard: 10 s na źródło
const LIMIT_WIELKOSCI = 300_000;
const NAGLOWKI = { "User-Agent": "laba-kurs-agent/1.0 (kurs LABA)", Accept: "application/json" };

class BladZrodla extends Error {}

async function pobierzJson<T>(adres: string, nazwaZrodla: string, sygnal?: AbortSignal): Promise<T | null> {
  const limit = AbortSignal.timeout(LIMIT_CZASU_MS);
  let res: Response;
  try {
    res = await fetch(adres, {
      headers: NAGLOWKI,
      signal: sygnal ? AbortSignal.any([sygnal, limit]) : limit,
      cache: "no-store",
    });
  } catch {
    throw new BladZrodla(`Źródło nie odpowiada: ${nazwaZrodla} (limit ${LIMIT_CZASU_MS / 1000} s).`);
  }
  if (res.status === 404) return null; // „nie ma takiego” — obsługuje wywołujący
  // 204 = źródło działa, ale nie ma danych (np. Nager.Date nie obsługuje danego kraju).
  if (res.status === 204) throw new BladZrodla(`${nazwaZrodla} nie ma danych dla tego zapytania.`);
  if (!res.ok) throw new BladZrodla(`${nazwaZrodla} zwróciło błąd (kod ${res.status}). Spróbuj za chwilę.`);
  const tekst = await res.text();
  if (!tekst.trim()) throw new BladZrodla(`${nazwaZrodla} nie ma danych dla tego zapytania.`);
  if (tekst.length > LIMIT_WIELKOSCI) throw new BladZrodla(`${nazwaZrodla} zwróciło za dużą odpowiedź.`);
  try {
    return JSON.parse(tekst) as T;
  } catch {
    throw new BladZrodla(`${nazwaZrodla} zwróciło nieczytelne dane.`);
  }
}

/** Godzina pobrania w czasie polskim, np. „12.11.2026, 19:40 (czas polski)”.
 *  Nie ISO/UTC — model przepisywał UTC jako godzinę polską (lekcja 4). */
export function czasPolski(kiedy = new Date()) {
  return (
    kiedy.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" }) +
    " (czas polski)"
  );
}
const teraz = () => czasPolski();

function bladZ(e: unknown): { ok: false; blad: string } {
  return { ok: false, blad: e instanceof BladZrodla ? e.message : "Nie udało się pobrać danych. Spróbuj ponownie." };
}

/** Dzisiejsza data RRRR-MM-DD w podanej strefie. */
export function dzisiaj(strefa = "Europe/Warsaw") {
  return new Date().toLocaleDateString("sv-SE", { timeZone: strefa });
}

// ─── Geokodowanie (Open-Meteo): nazwa miasta → współrzędne, kraj, strefa ───
export type Miejsce = {
  id: number; nazwa: string; region: string; kraj: string; kodKraju: string;
  lat: number; lon: number; strefa: string; populacja: number | null;
};

type MiejsceApi = {
  id: number; name: string; admin1?: string; country?: string; country_code?: string;
  latitude: number; longitude: number; timezone?: string; population?: number;
};

const GEO = "https://geocoding-api.open-meteo.com/v1";

function naMiejsce(m: MiejsceApi): Miejsce {
  return {
    id: m.id,
    nazwa: m.name,
    region: m.admin1 ?? "",
    kraj: m.country ?? "",
    kodKraju: (m.country_code ?? "").toUpperCase(),
    lat: m.latitude,
    lon: m.longitude,
    strefa: m.timezone ?? "UTC",
    populacja: m.population ?? null,
  };
}

/** Podpowiedzi miast do listy wyboru: najwyżej 6 wyników, także dla niepełnej nazwy („Marb”). */
export async function szukajMiast(fraza: string, sygnal?: AbortSignal): Promise<Miejsce[]> {
  const dane = await pobierzJson<{ results?: MiejsceApi[] }>(
    `${GEO}/search?count=6&language=pl&format=json&name=${encodeURIComponent(fraza)}`,
    "Wyszukiwarka miast Open-Meteo",
    sygnal,
  );
  return (dane?.results ?? []).map(naMiejsce);
}

/** Miejsce wybrane z listy — po identyfikatorze, bez ponownego zgadywania po nazwie. */
export async function miejscePoId(id: number, sygnal?: AbortSignal): Promise<Miejsce | null> {
  const m = await pobierzJson<MiejsceApi>(`${GEO}/get?language=pl&id=${id}`, "Wyszukiwarka miast Open-Meteo", sygnal);
  return m?.id ? naMiejsce(m) : null;
}

/** Nazwa wpisana bez wyboru z listy: bierzemy pierwszy (najlepiej pasujący) wynik. */
export async function znajdzMiasto(miasto: string, sygnal?: AbortSignal): Promise<Miejsce | null> {
  return (await szukajMiast(miasto, sygnal))[0] ?? null;
}

// ─── 1. Pogoda (Open-Meteo) ───
const OPISY_WMO: Record<number, string> = {
  0: "bezchmurnie", 1: "przeważnie słonecznie", 2: "częściowe zachmurzenie", 3: "pochmurno",
  45: "mgła", 48: "mgła z szadzią", 51: "lekka mżawka", 53: "mżawka", 55: "gęsta mżawka",
  56: "marznąca mżawka", 57: "gęsta marznąca mżawka", 61: "lekki deszcz", 63: "deszcz", 65: "ulewny deszcz",
  66: "marznący deszcz", 67: "silny marznący deszcz", 71: "lekki śnieg", 73: "śnieg", 75: "intensywny śnieg",
  77: "ziarna śniegu", 80: "przelotne opady", 81: "przelotny deszcz", 82: "gwałtowne ulewy",
  85: "przelotny śnieg", 86: "intensywny przelotny śnieg", 95: "burza", 96: "burza z gradem", 99: "silna burza z gradem",
};

type WynikPogody = Wynik<{
  miasto: string; kraj: string; data: string; opis: string;
  temperaturaMax: string; temperaturaMin: string; szansaOpadow: string; wiatrMax: string;
}>;

/** Pogoda dla miasta podanego nazwą (narzędzie agenta). */
export async function pogoda(miasto: string, data?: string, sygnal?: AbortSignal): Promise<WynikPogody> {
  try {
    const m = await znajdzMiasto(miasto, sygnal);
    if (!m) return { ok: false, blad: `Nie znalazłem miasta „${miasto}”. Sprawdź nazwę.` };
    return await pogodaDlaMiejsca(m, data, sygnal);
  } catch (e) {
    return bladZ(e);
  }
}

/** Pogoda dla już ustalonego miejsca (dashboard) — po współrzędnych, bez ponownego szukania po nazwie. */
export async function pogodaDlaMiejsca(m: Miejsce, data?: string, sygnal?: AbortSignal): Promise<WynikPogody> {
  type T = WynikPogody;
  try {
    const dzien = data ?? dzisiaj(m.strefa);
    const dni = Math.round((Date.parse(dzien) - Date.parse(dzisiaj(m.strefa))) / 86_400_000);
    if (Number.isNaN(dni) || dni < 0 || dni > 15) {
      return { ok: false, blad: "Prognoza jest dostępna tylko na dziś i najbliższe 15 dni." } as T;
    }
    const adres =
      `https://api.open-meteo.com/v1/forecast?latitude=${m.lat}&longitude=${m.lon}&timezone=auto` +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,wind_speed_10m_max" +
      `&start_date=${dzien}&end_date=${dzien}`;
    const d = await pobierzJson<{
      daily?: {
        temperature_2m_max: number[]; temperature_2m_min: number[];
        precipitation_probability_max: (number | null)[]; weather_code: number[]; wind_speed_10m_max: number[];
      };
    }>(adres, "Prognoza Open-Meteo", sygnal);
    const p = d?.daily;
    if (!p || p.temperature_2m_max[0] == null) return { ok: false, blad: "Brak prognozy na ten dzień." } as T;
    return {
      ok: true,
      miasto: m.nazwa,
      kraj: m.kraj,
      data: dzien,
      opis: OPISY_WMO[p.weather_code[0]] ?? "brak opisu",
      temperaturaMax: `${p.temperature_2m_max[0]} °C`,
      temperaturaMin: `${p.temperature_2m_min[0]} °C`,
      szansaOpadow: p.precipitation_probability_max[0] == null ? "brak danych" : `${p.precipitation_probability_max[0]}%`,
      wiatrMax: `${p.wind_speed_10m_max[0]} km/h`,
      zrodlo: "Open-Meteo",
      pobrano: teraz(),
    } as T;
  } catch (e) {
    return bladZ(e) as T;
  }
}

// ─── 2. Waluty (NBP, tabela A — kursy średnie) ───
export async function waluty(waluta: string, kwota?: number, kierunek: "na_zlote" | "na_walute" = "na_zlote", sygnal?: AbortSignal) {
  type T = Wynik<{
    waluta: string; nazwa: string; kursSredni: number; dataKursu: string;
    przeliczenie?: { kwota: number; z: string; wynik: number; na: string };
  }>;
  const kod = waluta.toUpperCase();
  if (kod === "PLN") return { ok: false, blad: "Złoty to waluta bazowa — podaj inną walutę, np. EUR." } as T;
  try {
    const d = await pobierzJson<{ currency: string; code: string; rates: { effectiveDate: string; mid: number }[] }>(
      `https://api.nbp.pl/api/exchangerates/rates/a/${encodeURIComponent(kod.toLowerCase())}/?format=json`,
      "API NBP",
      sygnal,
    );
    const kurs = d?.rates?.[0];
    if (!d || !kurs) return { ok: false, blad: `NBP nie publikuje kursu waluty „${kod}” w tabeli A.` } as T;
    const wynik: T = {
      ok: true,
      waluta: d.code,
      nazwa: d.currency,
      kursSredni: kurs.mid,
      dataKursu: kurs.effectiveDate, // ostatni opublikowany kurs (w weekend — z piątku)
      zrodlo: "NBP, tabela A (kurs średni)",
      pobrano: teraz(),
    };
    if (kwota !== undefined) {
      const naZlote = kierunek === "na_zlote";
      wynik.przeliczenie = {
        kwota,
        z: naZlote ? d.code : "PLN",
        wynik: Math.round((naZlote ? kwota * kurs.mid : kwota / kurs.mid) * 100) / 100,
        na: naZlote ? "PLN" : d.code,
      };
    }
    return wynik;
  } catch (e) {
    return bladZ(e) as T;
  }
}

// ─── 3. Święta (Nager.Date) ───
export async function swieta(kraj: string, rok: number, miesiac?: number, sygnal?: AbortSignal) {
  type T = Wynik<{ kraj: string; rok: number; miesiac?: number; dni: { data: string; nazwa: string; nazwaAngielska: string }[] }>;
  const kod = kraj.toUpperCase();
  try {
    const d = await pobierzJson<{ date: string; localName: string; name: string; types?: string[]; global?: boolean }[]>(
      `https://date.nager.at/api/v3/PublicHolidays/${rok}/${encodeURIComponent(kod)}`,
      "Nager.Date",
      sygnal,
    );
    if (!d) return { ok: false, blad: `Nie znam kraju o kodzie „${kod}”. Podaj dwuliterowy kod, np. PT, PL, DE.` } as T;
    const dni = d
      .filter((s) => s.types?.includes("Public") ?? true) // tylko dni ustawowo wolne
      .filter((s) => !miesiac || Number(s.date.slice(5, 7)) === miesiac)
      .slice(0, 30)
      .map((s) => ({ data: s.date, nazwa: s.localName, nazwaAngielska: s.name }));
    return { ok: true, kraj: kod, rok, miesiac, dni, zrodlo: "Nager.Date", pobrano: teraz() } as T;
  } catch (e) {
    return bladZ(e) as T;
  }
}

// ─── 4. Wikipedia (polska, streszczenie hasła) ───
export async function wikipedia(haslo: string, sygnal?: AbortSignal) {
  type T = Wynik<{ tytul: string; streszczenie: string; link: string }>;
  try {
    const d = await pobierzJson<{ type?: string; title: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(
      "https://pl.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(haslo.trim().replace(/ /g, "_")),
      "Wikipedia",
      sygnal,
    );
    if (!d || !d.extract) return { ok: false, blad: `Nie znalazłem w polskiej Wikipedii hasła „${haslo}”.` } as T;
    if (d.type === "disambiguation") {
      return { ok: false, blad: `„${haslo}” ma kilka znaczeń w Wikipedii. Doprecyzuj hasło.` } as T;
    }
    return {
      ok: true,
      tytul: d.title,
      streszczenie: d.extract.slice(0, 1200),
      link: d.content_urls?.desktop?.page ?? `https://pl.wikipedia.org/wiki/${encodeURIComponent(d.title)}`,
      zrodlo: "Wikipedia (pl)",
      pobrano: teraz(),
    } as T;
  } catch (e) {
    return bladZ(e) as T;
  }
}

// ─── 5. Czas w strefie (bez sieci; miasto → strefa przez geokodowanie) ───
export function poprawnaStrefa(strefa: string) {
  try {
    new Intl.DateTimeFormat("pl-PL", { timeZone: strefa });
    return true;
  } catch {
    return false;
  }
}

function przesuniecieMinut(strefa: string, kiedy = new Date()) {
  const czesci = new Intl.DateTimeFormat("en-US", {
    timeZone: strefa, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(kiedy);
  const v = (t: string) => Number(czesci.find((c) => c.type === t)?.value);
  const lokalnie = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  return Math.round((lokalnie - Math.floor(kiedy.getTime() / 60_000) * 60_000) / 60_000);
}

export function czasWStrefie(strefa: string) {
  const kiedy = new Date();
  const roznica = (przesuniecieMinut(strefa, kiedy) - przesuniecieMinut("Europe/Warsaw", kiedy)) / 60;
  return {
    ok: true as const,
    strefa,
    data: kiedy.toLocaleDateString("pl-PL", { timeZone: strefa, dateStyle: "long" }),
    dataISO: kiedy.toLocaleDateString("sv-SE", { timeZone: strefa }),
    dzienTygodnia: kiedy.toLocaleDateString("pl-PL", { timeZone: strefa, weekday: "long" }),
    godzina: kiedy.toLocaleTimeString("pl-PL", { timeZone: strefa, hour: "2-digit", minute: "2-digit" }),
    roznicaWzgledemPolski: roznica === 0 ? "ten sam czas co w Polsce" : `${roznica > 0 ? "+" : ""}${roznica} h względem Polski`,
    zrodlo: "zegar serwera",
    pobrano: czasPolski(kiedy),
  };
}

export async function czas(miasto?: string, strefa?: string, sygnal?: AbortSignal) {
  try {
    if (strefa) {
      if (!poprawnaStrefa(strefa)) return { ok: false as const, blad: `Nie znam strefy „${strefa}”. Przykład: Europe/Lisbon.` };
      return czasWStrefie(strefa);
    }
    if (miasto) {
      const m = await znajdzMiasto(miasto, sygnal);
      if (!m) return { ok: false as const, blad: `Nie znalazłem miasta „${miasto}”. Sprawdź nazwę.` };
      return { ...czasWStrefie(m.strefa), miasto: m.nazwa };
    }
    return czasWStrefie("Europe/Warsaw");
  } catch (e) {
    return bladZ(e);
  }
}

// ─── 6. Prasówka (Google News RSS) — lekcja 9, poranny briefing ───
// Granice: stały serwer news.google.com, temat tylko jako zakodowany parametr,
// 10 s, 300 KB, najwyżej 5 wiadomości z ostatnich 7 dni. Bez klucza i bez bibliotek.
export type Wiadomosc = { tytul: string; serwis: string; data: string; link: string };

function odkoduj(tekst: string) {
  return tekst
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .trim();
}

function pole(item: string, nazwa: string) {
  const m = item.match(new RegExp(`<${nazwa}(?:\\s[^>]*)?>([\\s\\S]*?)</${nazwa}>`));
  return m ? odkoduj(m[1]) : "";
}

export async function wiadomosci(temat: string, ile = 3, sygnal?: AbortSignal) {
  type T = Wynik<{ temat: string; wiadomosci: Wiadomosc[] }>;
  const ilosc = Math.min(Math.max(ile, 1), 5);
  const nazwaZrodla = "Google News (RSS)";
  const adres =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(`${temat.trim().slice(0, 100)} when:7d`) +
    "&hl=pl&gl=PL&ceid=PL:pl";
  const limit = AbortSignal.timeout(LIMIT_CZASU_MS);
  try {
    let res: Response;
    try {
      res = await fetch(adres, {
        headers: { ...NAGLOWKI, Accept: "application/rss+xml, application/xml" },
        signal: sygnal ? AbortSignal.any([sygnal, limit]) : limit,
        cache: "no-store",
      });
    } catch {
      throw new BladZrodla(`Źródło nie odpowiada: ${nazwaZrodla} (limit ${LIMIT_CZASU_MS / 1000} s).`);
    }
    if (!res.ok) throw new BladZrodla(`${nazwaZrodla} zwróciło błąd (kod ${res.status}).`);
    const xml = await res.text();
    if (xml.length > LIMIT_WIELKOSCI) throw new BladZrodla(`${nazwaZrodla} zwróciło za dużą odpowiedź.`);

    const tydzienTemu = Date.now() - 7 * 86_400_000;
    const lista = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
      .map(([, item]) => {
        const serwis = pole(item, "source");
        let tytul = pole(item, "title");
        // Google dopisuje do tytułu „ - Nazwa serwisu” — serwis trzymamy osobno.
        if (serwis && tytul.endsWith(` - ${serwis}`)) tytul = tytul.slice(0, -(serwis.length + 3));
        const czas = Date.parse(pole(item, "pubDate"));
        return { tytul, serwis, czas, link: pole(item, "link") };
      })
      .filter((w) => w.tytul && w.link.startsWith("https://") && !Number.isNaN(w.czas) && w.czas >= tydzienTemu)
      .sort((a, b) => b.czas - a.czas)
      .slice(0, ilosc)
      .map(({ tytul, serwis, czas, link }) => ({
        tytul: tytul.slice(0, 300),
        serwis: (serwis || "nieznany serwis").slice(0, 100),
        data: new Date(czas).toLocaleDateString("pl-PL", { timeZone: "Europe/Warsaw" }),
        link,
      }));

    if (lista.length === 0) return { ok: false, blad: `Brak wiadomości z ostatnich 7 dni na temat „${temat}”.` } as T;
    return { ok: true, temat, wiadomosci: lista, zrodlo: nazwaZrodla, pobrano: teraz() } as T;
  } catch (e) {
    return bladZ(e) as T;
  }
}
