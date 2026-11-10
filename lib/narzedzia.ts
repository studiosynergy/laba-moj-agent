import { tool } from "ai";
import { z } from "zod";
import { MAX_OPIS_OBRAZU, generujObraz } from "./obrazy";

// Własne narzędzie (function calling).
// description + inputSchema = to, co widzi model.
// execute = czynność, którą wykonuje nasz serwer. Model tego kodu nie widzi.
export const aktualnyCzas = tool({
  description:
    "Podaje dzisiejszą datę, dzień tygodnia i godzinę w Polsce (strefa Europe/Warsaw). " +
    "Użyj zawsze, gdy pytanie dotyczy „dziś”, „jutro”, „wczoraj”, dnia tygodnia, godziny " +
    "albo liczenia dni (np. „ile dni do…”, „za ile dni”). Nie zgaduj daty z pamięci.",
  inputSchema: z.object({}),
  execute: async () => {
    const teraz = new Date();
    const strefa = "Europe/Warsaw";
    return {
      data: teraz.toLocaleDateString("pl-PL", { timeZone: strefa, dateStyle: "long" }),
      dataISO: teraz.toLocaleDateString("sv-SE", { timeZone: strefa }), // RRRR-MM-DD
      dzienTygodnia: teraz.toLocaleDateString("pl-PL", { timeZone: strefa, weekday: "long" }),
      godzina: teraz.toLocaleTimeString("pl-PL", { timeZone: strefa, hour: "2-digit", minute: "2-digit" }),
      strefa,
    };
  },
});

// Narzędzie generowania obrazu dla agenta.
// Obraz trafia do przeglądarki, a do modelu wraca tylko krótki tekst (toModelOutput),
// żeby nie wysyłać modelowi całego pliku.
// Granice: opis do 500 znaków, stały model obrazów, bez zdjęć wzorcowych.
export function narzedzieObrazu(apiKey: string) {
  return tool({
    description:
      "Generuje obraz (grafikę, plakat, logo, ilustrację) na podstawie opisu. " +
      "Użyj, gdy użytkownik prosi o wygenerowanie, narysowanie albo przygotowanie grafiki. " +
      "Opis pisz konkretnie: co jest na obrazie, styl, kolory, format.",
    inputSchema: z.object({
      opis: z.string().min(1).max(MAX_OPIS_OBRAZU).describe("Opis obrazu po polsku, najwyżej 500 znaków"),
    }),
    execute: async ({ opis }) => generujObraz(apiKey, opis),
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
      return { ok: true as const, temat, obrazy, pobrano: new Date().toISOString() };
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
