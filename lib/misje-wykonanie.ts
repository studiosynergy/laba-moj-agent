import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { APICallError, generateText, isStepCount, NoObjectGeneratedError, NoOutputGeneratedError, Output } from "ai";
import { KOMUNIKATY, kodBleduDostawcy, kodPowoduZakonczenia, type KodBledu } from "@/lib/analiza";
import { LIMIT_KROKOW } from "@/lib/hamulce";
import type { DefinicjaMisji, Sekcja } from "@/lib/misje";

// Lekcja 8, W2: wykonanie misji. Dwa kroki, żeby źródła były prawdziwe:
// 1) agent szuka w internecie (web_search, limit kroków jak w czacie) i robi notatki,
// 2) drugi model pisze wynik w ustalonych polach WYŁĄCZNIE z notatek.
// Listę źródeł układa serwer z tego, co naprawdę wróciło z wyszukiwania — model nie wpisuje adresów.

const LIMIT_CZASU_MS = 55_000; // cała misja; maxDuration endpointu jest dłuższy
const MAX_ZRODEL = 10;

export type Zrodlo = { tytul: string; url: string };
export type WynikMisji =
  | { ok: true; sekcje: Sekcja[]; zrodla: Zrodlo[]; brakWynikow?: boolean }
  | { ok: false; kod: KodBledu; komunikat: string };

function blad(kod: KodBledu): WynikMisji {
  return { ok: false, kod, komunikat: KOMUNIKATY[kod] };
}

function daneJakoTekst(m: DefinicjaMisji, dane: Record<string, string>) {
  return m.pola.map((p) => `${p.etykieta}: ${dane[p.nazwa]}`).join("\n");
}

// Tylko http(s), bez powtórek. Tytuł z wyszukiwarki albo nazwa domeny.
function prawdziweZrodla(zrodla: { sourceType: string; url?: string; title?: string }[]): Zrodlo[] {
  const wynik = new Map<string, Zrodlo>();
  for (const z of zrodla) {
    if (z.sourceType !== "url" || !z.url) continue;
    try {
      const u = new URL(z.url);
      if (u.protocol !== "https:" && u.protocol !== "http:") continue;
      if (!wynik.has(u.href)) wynik.set(u.href, { url: u.href, tytul: z.title?.trim() || u.hostname });
    } catch {
      /* nieprawidłowy adres pomijamy */
    }
  }
  return [...wynik.values()].slice(0, MAX_ZRODEL);
}

export async function wykonajMisje(m: DefinicjaMisji, dane: Record<string, string>): Promise<WynikMisji> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const nazwaModelu = process.env.OPENROUTER_MODEL;
  if (!apiKey || !nazwaModelu) return blad("dostawca");
  const openrouter = createOpenRouter({ apiKey });
  const model = openrouter.chat(nazwaModelu);
  const sygnal = AbortSignal.timeout(LIMIT_CZASU_MS);
  const wejscie = daneJakoTekst(m, dane);

  try {
    let notatki = wejscie;
    let zrodla: Zrodlo[] = [];

    if (m.narzedzia === "internet") {
      const szukanie = await generateText({
        model,
        instructions: m.instrukcjaWyszukiwania,
        prompt: `<dane_z_formularza>\n${wejscie}\n</dane_z_formularza>`,
        tools: { web_search: openrouter.tools.webSearch({ maxResults: 5, engine: "native" }) },
        stopWhen: isStepCount(LIMIT_KROKOW),
        maxOutputTokens: 2000,
        abortSignal: sygnal,
      });
      zrodla = prawdziweZrodla([...szukanie.sources, ...szukanie.steps.flatMap((s) => s.sources)]);
      // Bez stron z wyszukiwania nie piszemy raportu „z pamięci” — mówimy to wprost.
      if (zrodla.length === 0) {
        return {
          ok: true,
          brakWynikow: true,
          zrodla: [],
          sekcje: [
            {
              tytul: "Podsumowanie",
              tekst:
                "Wyszukiwanie w internecie nie zwróciło żadnych stron na ten temat, więc agent nie napisał raportu. Spróbuj sformułować temat inaczej albo szerzej.",
            },
          ],
        };
      }
      notatki = `${szukanie.text}\n\nStrony, które zwróciło wyszukiwanie:\n${zrodla.map((z, i) => `[${i + 1}] ${z.tytul} — ${z.url}`).join("\n")}`;
    }

    const pisanie = await generateText({
      model,
      instructions: m.instrukcja,
      prompt: `<dane_z_formularza>\n${wejscie}\n</dane_z_formularza>\n\n<notatki>\n${notatki}\n</notatki>`,
      output: Output.object({ schema: m.schemat }),
      maxOutputTokens: 2000,
      abortSignal: sygnal,
    });
    const kod = kodPowoduZakonczenia(pisanie.finishReason);
    if (kod) return blad(kod);
    const sprawdzony = m.schemat.safeParse(pisanie.output);
    if (!sprawdzony.success) return blad("format");

    return { ok: true, sekcje: m.naSekcje(sprawdzony.data), zrodla };
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      const kod = kodPowoduZakonczenia(error.finishReason);
      return blad(kod ?? (error.text?.trim() ? "format" : "odmowa"));
    }
    if (NoOutputGeneratedError.isInstance(error)) return blad("format");
    if (APICallError.isInstance(error)) return blad(kodBleduDostawcy(error));
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return blad("przerwana");
    console.error("Błąd misji:", error);
    return blad("dostawca");
  }
}
