import {
  APICallError,
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  type LanguageModel,
} from "ai";
import { z } from "zod";
import { ANALIZA_INSTRUCTIONS } from "./studio-nova.ts";
import { dodajZuzycie, type Zuzycie } from "./zuzycie.ts";

// strictObject odrzuca dodatkowe pola, np. send_now. Zwykły z.object po cichu by je usunął.
export const wynikAnalizySchema = z.strictObject({
  category: z.enum(["sales", "support", "billing", "unknown"]),
  priority: z.enum(["normal", "high"]),
  draft: z.string(),
  needs_review: z.boolean(),
});

export type WynikAnalizy = z.infer<typeof wynikAnalizySchema>;

// Przeglądarka może przysłać tylko treść wiadomości. Każde inne pole oznacza odrzucenie.
export const zapytanieSchema = z.strictObject({
  wiadomosc: z.string().trim().min(1).max(4000),
});

// Kontrola serwera niezależna od modelu: kwota inna niż cena konsultacji trafia do pracownika.
function zawieraInnaKwote(draft: string) {
  const kwoty = draft.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:zł|pln)/gi);
  return [...kwoty].some(([, kwota]) => kwota !== "150");
}

export type KodBledu = "odmowa" | "przerwana" | "format" | "brak_obslugi" | "dostawca";

export type RezultatAnalizy =
  | { ok: true; wynik: WynikAnalizy }
  | { ok: false; kod: KodBledu; komunikat: string };

export const KOMUNIKATY: Record<KodBledu, string> = {
  odmowa: "Model odmówił odpowiedzi albo zwrócił pusty wynik. Tę wiadomość musi obsłużyć pracownik.",
  przerwana: "Odpowiedź modelu została przerwana przed końcem. Spróbuj ponownie.",
  format: "Model zwrócił wynik niezgodny ze schematem, więc aplikacja go odrzuciła. Spróbuj ponownie.",
  brak_obslugi:
    "Ustawiony model nie obsługuje uporządkowanego wyniku. Wybierz w OPENROUTER_MODEL model z funkcją structured outputs.",
  dostawca: "Dostawca modelu zwrócił błąd. Sprawdź klucz i nazwę modelu albo spróbuj ponownie.",
};

function blad(kod: KodBledu): RezultatAnalizy {
  return { ok: false, kod, komunikat: KOMUNIKATY[kod] };
}

export function kodPowoduZakonczenia(powod: string | undefined): KodBledu | null {
  if (powod === "length" || powod === "interrupted") return "przerwana";
  if (powod === "content-filter") return "odmowa";
  return null;
}

export function kodBleduDostawcy(error: APICallError): KodBledu {
  const tresc = `${error.message} ${error.responseBody ?? ""}`;
  const brakObslugi = /response_format|json_schema|structured/i.test(tresc);
  return error.statusCode === 400 && brakObslugi ? "brak_obslugi" : "dostawca";
}

// Zamienia każdą nieudaną próbę na nazwany błąd. Nigdy nie zwraca wyniku zastępczego.
export async function analizujWiadomosc(
  model: LanguageModel,
  wiadomosc: string,
  zuzycie?: Zuzycie,
): Promise<RezultatAnalizy> {
  try {
    const result = await generateText({
      model,
      instructions: ANALIZA_INSTRUCTIONS,
      prompt: wiadomosc,
      output: Output.object({ schema: wynikAnalizySchema }),
      maxOutputTokens: 1000,
    });
    dodajZuzycie(zuzycie, result.usage, result.response.modelId);

    const kod = kodPowoduZakonczenia(result.finishReason);
    if (kod) return blad(kod);

    // Druga kontrola po stronie aplikacji, niezależna od biblioteki.
    const sprawdzony = wynikAnalizySchema.safeParse(result.output);
    if (!sprawdzony.success) return blad("format");

    const wynik = sprawdzony.data;
    return {
      ok: true,
      wynik: { ...wynik, needs_review: wynik.needs_review || zawieraInnaKwote(wynik.draft) },
    };
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      dodajZuzycie(zuzycie, error.usage);
      const kod = kodPowoduZakonczenia(error.finishReason);
      if (kod) return blad(kod);
      return blad(error.text?.trim() ? "format" : "odmowa");
    }
    if (NoOutputGeneratedError.isInstance(error)) return blad("format");
    if (APICallError.isInstance(error)) return blad(kodBleduDostawcy(error));

    console.error("Błąd analizy:", error);
    return blad("dostawca");
  }
}
