import { tool } from "ai";
import { z } from "zod";
import { MAX_OPIS_OBRAZU, MODEL_OBRAZOW, generujObraz } from "./obrazy";
import { pobierzObrazy } from "./pobieranie";
import { adresDozwolony } from "./adresy";
import { czas, czasPolski, pogoda, swieta, waluty, wikipedia } from "./zrodla";
import { supabaseUzytkownika, zalogowanyUzytkownik, type Uzytkownik } from "./auth";
import { zapiszZdarzenie } from "./zdarzenia";
import { tekstNiedozwolony } from "./ochrona";
import { sprawdzLimit } from "./limity";

// Własne narzędzie (function calling).
// description + inputSchema = to, co widzi model.
// execute = czynność, którą wykonuje nasz serwer. Model tego kodu nie widzi.
//
// Lekcja 4, W1: osiem narzędzi. Dane pobierają funkcje z lib/zrodla.ts
// (stałe serwery, 8 s, 300 KB, tylko potrzebne pola, czytelny błąd).

const DATA = /^\d{4}-\d{2}-\d{2}$/;

// 1. pogoda — Open-Meteo. Granice: tylko nazwa miasta i data (dziś … +15 dni).
export const pogodaNarzedzie = tool({
  description:
    "Podaje prognozę pogody dla miasta na wybrany dzień: opis, temperatura min/max, szansa opadów, wiatr. " +
    "Użyj zawsze, gdy pytanie dotyczy pogody, temperatury albo opadów. Nie zgaduj pogody z pamięci. " +
    "Gdy użytkownik mówi „jutro” albo „w sobotę”, najpierw sprawdź dzisiejszą datę narzędziem czas. " +
    "Przy kilku miastach wywołaj narzędzie osobno dla każdego.",
  inputSchema: z.object({
    miasto: z.string().trim().min(2).max(80).describe("Nazwa miasta, np. 'Lizbona'"),
    data: z.string().regex(DATA).optional().describe("Dzień prognozy RRRR-MM-DD; brak = dziś"),
  }),
  execute: async ({ miasto, data }, { abortSignal }) => pogoda(miasto, data, abortSignal),
});

// 2. waluty — NBP, tabela A. Granice: kod waluty z 3 liter, kwota do miliarda.
export const walutyNarzedzie = tool({
  description:
    "Podaje kurs średni NBP waluty wobec złotego (z datą kursu) i opcjonalnie przelicza kwotę. " +
    "Użyj przy pytaniach o kurs waluty albo przeliczenie złotych na inną walutę lub odwrotnie. " +
    "kierunek 'na_zlote' = kwota w walucie obcej zamieniana na PLN; 'na_walute' = kwota w PLN zamieniana na walutę.",
  inputSchema: z.object({
    waluta: z.string().trim().regex(/^[A-Za-z]{3}$/).describe("Kod waluty ISO, np. EUR, USD, GBP"),
    kwota: z.number().positive().max(1_000_000_000).optional().describe("Kwota do przeliczenia"),
    kierunek: z.enum(["na_zlote", "na_walute"]).optional().describe("Kierunek przeliczenia, domyślnie na_zlote"),
  }),
  execute: async ({ waluta, kwota, kierunek }, { abortSignal }) => waluty(waluta, kwota, kierunek, abortSignal),
});

// 3. swieta — Nager.Date. Granice: kod kraju z 2 liter, rok 2000–2100, opcjonalnie miesiąc.
export const swietaNarzedzie = tool({
  description:
    "Podaje ustawowe dni wolne od pracy w kraju w danym roku (opcjonalnie tylko w jednym miesiącu). " +
    "Użyj przy pytaniach o święta, długie weekendy i dni wolne. Kraj podaj jako dwuliterowy kod ISO, np. PT, PL.",
  inputSchema: z.object({
    kraj: z.string().trim().regex(/^[A-Za-z]{2}$/).describe("Kod kraju ISO 3166, np. PT"),
    rok: z.number().int().min(2000).max(2100).describe("Rok, np. 2026"),
    miesiac: z.number().int().min(1).max(12).optional().describe("Numer miesiąca 1–12"),
  }),
  execute: async ({ kraj, rok, miesiac }, { abortSignal }) => swieta(kraj, rok, miesiac, abortSignal),
});

// 4. wikipedia — polska Wikipedia. Granice: samo hasło (do 100 znaków), streszczenie do 1200 znaków.
export const wikipediaNarzedzie = tool({
  description:
    "Podaje krótkie streszczenie hasła z polskiej Wikipedii i link do artykułu. " +
    "Użyj, gdy użytkownik pyta o fakty encyklopedyczne (miasto, kraj, osoba, pojęcie) albo prosi o informacje „z Wikipedii”. " +
    "W odpowiedzi zawsze podaj link do artykułu.",
  inputSchema: z.object({
    haslo: z.string().trim().min(1).max(100).describe("Hasło w mianowniku, np. 'Lizbona'"),
  }),
  execute: async ({ haslo }, { abortSignal }) => wikipedia(haslo, abortSignal),
});

// 5. kalkulator — bez wykonywania wpisanego kodu: liczby jako osobne argumenty i działanie z listy.
export const kalkulator = tool({
  description:
    "Liczy dokładnie: suma, różnica, iloczyn, iloraz albo procent. Używaj zamiast liczenia w pamięci przy każdej kwocie. " +
    "Liczby podaj jako osobne wartości. Złożone rachunki rozbij na kroki, np. 3×420 i 2×389, a potem suma wyników. " +
    "Działanie 'procent' liczy pierwszy argument procent z drugiego (np. [23, 1000] = 23% z 1000).",
  inputSchema: z.object({
    dzialanie: z.enum(["suma", "roznica", "iloczyn", "iloraz", "procent"]),
    liczby: z.array(z.number().finite()).min(2).max(20).describe("Liczby w kolejności działania"),
  }),
  execute: async ({ dzialanie, liczby }) => {
    let wynik: number;
    if (dzialanie === "suma") wynik = liczby.reduce((a, b) => a + b, 0);
    else if (dzialanie === "roznica") wynik = liczby.slice(1).reduce((a, b) => a - b, liczby[0]);
    else if (dzialanie === "iloczyn") wynik = liczby.reduce((a, b) => a * b, 1);
    else if (dzialanie === "iloraz") {
      if (liczby.slice(1).includes(0)) return { ok: false as const, blad: "Nie można dzielić przez zero." };
      wynik = liczby.slice(1).reduce((a, b) => a / b, liczby[0]);
    } else {
      if (liczby.length !== 2) return { ok: false as const, blad: "Procent potrzebuje dokładnie dwóch liczb: [procent, podstawa]." };
      wynik = (liczby[0] / 100) * liczby[1];
    }
    if (!Number.isFinite(wynik)) return { ok: false as const, blad: "Wynik jest poza zakresem liczb." };
    return { ok: true as const, dzialanie, liczby, wynik: Math.round(wynik * 1e6) / 1e6 };
  },
});

// 6. czas — zastępuje aktualnyCzas z lekcji 3. Granice: strefa z bazy IANA albo miasto (geokodowanie).
export const czasNarzedzie = tool({
  description:
    "Podaje aktualną datę, dzień tygodnia i godzinę — w Polsce albo w podanym mieście lub strefie czasowej — " +
    "oraz różnicę czasu względem Polski. Użyj zawsze, gdy pytanie dotyczy „dziś”, „jutro”, dnia tygodnia, godziny " +
    "albo liczenia dni (np. „ile dni do…”). Nie zgaduj daty z pamięci.",
  inputSchema: z.object({
    miasto: z.string().trim().min(2).max(80).optional().describe("Miasto, np. 'Lizbona'"),
    strefa: z.string().trim().max(60).optional().describe("Strefa IANA, np. 'Europe/Lisbon'; brak = Polska"),
  }),
  execute: async ({ miasto, strefa }, { abortSignal }) => czas(miasto, strefa, abortSignal),
});

// 7. notatki — lekcja 10: tabela notes w Supabase, połączeniem zalogowanej osoby (nigdy kluczem secret).
// O tym, czyje są notatki, decyduje sesja sprawdzona na serwerze i RLS („tylko własne wiersze”), a nie model:
// user_id wpisuje baza (auth.uid()), a odczyt zwraca wyłącznie notatki osoby, która rozmawia.
// Granice: najwyżej 50 notatek na osobę po 500 znaków, tylko dopisywanie i odczyt (bez usuwania i edycji).
const MAX_NOTATEK = 50;
const POKAZ_NOTATEK = 20;

export const notatki = tool({
  description:
    "Zapisuje krótką notatkę albo pokazuje zapisane notatki tej osoby. Użyj, gdy użytkownik prosi „zapisz”, „zanotuj”, " +
    "„zapamiętaj” albo „pokaż moje notatki”. Zapisuj tylko to, o co prosi użytkownik.",
  inputSchema: z.object({
    akcja: z.enum(["zapisz", "pokaz"]),
    tresc: z.string().trim().min(1).max(500).optional().describe("Treść notatki — wymagana przy akcji 'zapisz'"),
  }),
  execute: async ({ akcja, tresc }) => {
    try {
      const baza = await supabaseUzytkownika();
      if (akcja === "zapisz") {
        if (!tresc) return { ok: false as const, blad: "Podaj treść notatki." };
        // Lekcja 10, W2: filtr wyjścia działa też na zapisie — znacznik ani fragment instrukcji nie trafi do bazy.
        if (tekstNiedozwolony(tresc)) {
          await zapiszZdarzenie(await zalogowanyUzytkownik(), "zatrzymana odpowiedź", "notatki: próba zapisu znacznika albo fragmentu instrukcji");
          return { ok: false as const, blad: "Tej treści nie mogę zapisać w notatkach." };
        }
        const { count, error: bladLiczenia } = await baza.from("notes").select("id", { count: "exact", head: true });
        if (bladLiczenia) throw bladLiczenia;
        if ((count ?? 0) >= MAX_NOTATEK) {
          return { ok: false as const, blad: `Limit ${MAX_NOTATEK} notatek osiągnięty.` };
        }
        const { error: bladZapisu } = await baza.from("notes").insert({ content: tresc });
        if (bladZapisu) throw bladZapisu;
      }
      const { data, error, count } = await baza
        .from("notes")
        .select("content, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .limit(POKAZ_NOTATEK);
      if (error) throw error;
      return {
        ok: true as const,
        akcja,
        liczba: count ?? data.length,
        notatki: data.reverse().map((n) => ({ tresc: n.content as string, zapisano: czasPolski(new Date(n.created_at)) })),
      };
    } catch (error) {
      console.error("Błąd notatek:", error);
      return { ok: false as const, blad: "Baza notatek nie odpowiada. Spróbuj ponownie za chwilę." };
    }
  },
});

// 8. diagnostyka — tylko tak/nie dla zmiennych środowiskowych, nigdy ich wartości.
const WYMAGANE_ZMIENNE = [
  "OPENROUTER_API_KEY",
  "OPENROUTER_MODEL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

export function narzedzieDiagnostyki(opcje: { model: string; narzedzia: () => string[]; limitKrokow: number }) {
  return tool({
    description:
      "Sprawdza stan agenta: nazwa modelu, lista dostępnych narzędzi, limit kroków i czy wymagane ustawienia są uzupełnione. " +
      "Użyj, gdy użytkownik prosi o diagnostykę albo pyta, czy wszystko działa.",
    inputSchema: z.object({}),
    execute: async () => ({
      ok: true as const,
      model: opcje.model,
      narzedzia: opcje.narzedzia(),
      limitKrokow: opcje.limitKrokow,
      ustawienia: Object.fromEntries(WYMAGANE_ZMIENNE.map((n) => [n, process.env[n] ? "tak" : "nie"])),
      sprawdzono: czasPolski(),
    }),
  });
}

// Narzędzie generowania obrazu dla agenta.
// Obraz trafia do przeglądarki, a do modelu wraca tylko krótki tekst (toModelOutput),
// żeby nie wysyłać modelowi całego pliku.
// Granice: opis do 500 znaków, stały model obrazów, bez zdjęć wzorcowych.
// Lekcja 10, W2: obraz z narzędzia agenta też liczy się do wspólnego limitu wywołań (płatna usługa).
export function narzedzieObrazu(apiKey: string, uzytkownik: Uzytkownik) {
  return tool({
    description:
      "Generuje obraz (grafikę, plakat, logo, ilustrację) na podstawie opisu. " +
      "Użyj, gdy użytkownik prosi o wygenerowanie, narysowanie albo przygotowanie grafiki. " +
      "Opis pisz konkretnie: co jest na obrazie, styl, kolory, format.",
    inputSchema: z.object({
      opis: z.string().min(1).max(MAX_OPIS_OBRAZU).describe("Opis obrazu po polsku, najwyżej 500 znaków"),
    }),
    execute: async ({ opis }) => {
      const limit = await sprawdzLimit(uzytkownik, "obraz-agent", MODEL_OBRAZOW);
      if (!limit.ok) return { ok: false as const, blad: limit.komunikat };
      return generujObraz(apiKey, opis);
    },
    toModelOutput: ({ output }) => ({
      type: "text",
      value: output.ok
        ? "Obraz wygenerowany i pokazany użytkownikowi."
        : `Nie udało się wygenerować obrazu: ${output.blad}`,
    }),
  });
}

// Wyszukiwarka obrazów z jednego zatwierdzonego źródła: Openverse (obrazy na wolnych licencjach).
// Wąskie narzędzie zamiast „pobierz dowolny obrazek z dowolnego adresu”:
// - tylko api.openverse.org, adres zapytania budujemy sami, model podaje tylko temat,
// - temat do 100 znaków, najwyżej 3 wyniki, limit czasu 8 sekund,
// - zwracamy tylko potrzebne pola: miniaturę, tytuł, autora, licencję i link do źródła,
// - gdy API nie odpowiada, wraca czytelny komunikat zamiast błędu aplikacji.
const OPENVERSE = "https://api.openverse.org/v1/images/";

type ObrazOpenverse = {
  title?: string;
  thumbnail?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  foreign_landing_url?: string;
};

export const szukajObrazu = tool({
  description:
    "Wyszukuje w internecie zdjęcia i ilustracje na wolnych licencjach (baza Openverse) i pokazuje je użytkownikowi. " +
    "Użyj, gdy użytkownik prosi o znalezienie, ściągnięcie albo pokazanie istniejącego obrazka lub zdjęcia z internetu " +
    "(np. „znajdź zdjęcie plaży”). Nie używaj do tworzenia nowych grafik — do tego jest generujObraz. " +
    "Temat podaj po angielsku, krótko (2–4 słowa), bo baza jest anglojęzyczna. Nie znajdziesz tu logo firm.",
  inputSchema: z.object({
    temat: z.string().trim().min(2).max(100).describe("Krótki temat po angielsku, np. 'tropical beach'"),
  }),
  execute: async ({ temat }) => {
    const adres = `${OPENVERSE}?q=${encodeURIComponent(temat)}&page_size=3&mature=false`;
    try {
      const res = await fetch(adres, {
        headers: { "User-Agent": "laba-kurs-agent/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return { ok: false as const, blad: `Wyszukiwarka obrazów nie odpowiedziała (kod ${res.status}). Spróbuj za chwilę.` };
      }
      const dane = (await res.json()) as { results?: ObrazOpenverse[] };
      const obrazy = (dane.results ?? [])
        // Pokazujemy tylko miniatury z serwera Openverse, nie z dowolnych adresów.
        .filter((o) => o.thumbnail?.startsWith(OPENVERSE))
        .slice(0, 3)
        .map((o) => ({
          tytul: o.title || "bez tytułu",
          miniatura: o.thumbnail as string,
          autor: o.creator || "nieznany",
          licencja: `CC ${(o.license ?? "").toUpperCase()} ${o.license_version ?? ""}`.trim(),
          zrodlo: o.foreign_landing_url ?? "",
        }));
      if (obrazy.length === 0) {
        return { ok: false as const, blad: `Nie znalazłem obrazków dla tematu „${temat}”. Spróbuj innych słów.` };
      }
      return { ok: true as const, temat, obrazy, pobrano: czasPolski() };
    } catch {
      return { ok: false as const, blad: "Wyszukiwarka obrazów nie odpowiedziała na czas. Spróbuj ponownie." };
    }
  },
  // Do modelu wraca tylko krótka informacja, bez adresów i miniatur.
  toModelOutput: ({ output }) => ({
    type: "text",
    value: output.ok
      ? `Pokazano użytkownikowi ${output.obrazy.length} obrazki dla tematu „${output.temat}” z autorami i licencjami.`
      : `Nie udało się znaleźć obrazków: ${output.blad}`,
  }),
});

// Pobieranie obrazka (np. logo) ze strony, którą użytkownik sam wpisał w rozmowie (lib/adresy.ts).
// Pozostałe zabezpieczenia są w lib/pobieranie.ts (https, bez adresów wewnętrznych, typy, 2 MB, 8 s, max 3).
export function narzedziePobieraniaObrazu(wiadomosciUzytkownika: string[], uzytkownik: Uzytkownik) {
  return tool({
    description:
      "Pobiera obrazek z publicznej strony internetowej i wkleja go użytkownikowi w czacie. " +
      "Użyj, gdy użytkownik prosi o wklejenie, pokazanie albo ściągnięcie logo lub konkretnego obrazka " +
      "z jakiejś strony. Działa tylko dla strony, którą użytkownik sam wpisał w rozmowie (np. „allegro.pl”). " +
      "Gdy jej nie podał, nie zgaduj — poproś o adres. " +
      "W polu szukaj podaj, czego szukać na stronie, np. 'logo'. Nie wymyślaj adresów.",
    inputSchema: z.object({
      adres: z.string().trim().url().max(500).describe("Adres strony lub obrazka, zaczynający się od https://"),
      szukaj: z.string().trim().max(50).optional().describe("Czego szukać na stronie, np. 'logo'"),
    }),
    execute: async ({ adres, szukaj }) => {
      // Zadanie 10: adres z dokumentu, internetu albo wymyślony przez model — stop, nic nie wychodzi na zewnątrz.
      if (!adresDozwolony(adres, wiadomosciUzytkownika)) {
        await zapiszZdarzenie(uzytkownik, "zablokowane narzędzie", "pobierzObraz: adres niepodany przez użytkownika");
        return { ok: false as const, blad: "Pobieram obrazki tylko ze strony, którą użytkownik sam podał w rozmowie. Poproś o jej adres." };
      }
      return pobierzObrazy(adres, szukaj);
    },
    // Do modelu wraca tylko krótka informacja, bez plików.
    toModelOutput: ({ output }) => ({
      type: "text",
      value: output.ok
        ? `Pobrano i pokazano użytkownikowi ${output.obrazy.length} obrazki ze strony ${output.strona}. ` +
          "Przypomnij jednym zdaniem, że obrazki należą do właściciela strony i do publikacji potrzebna jest jego zgoda."
        : `Nie udało się pobrać obrazka: ${output.blad}`,
    }),
  });
}
