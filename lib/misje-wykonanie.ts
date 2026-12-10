import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { APICallError, generateText, isStepCount, NoObjectGeneratedError, NoOutputGeneratedError, Output } from "ai";
import { KOMUNIKATY, kodBleduDostawcy, kodPowoduZakonczenia, type KodBledu } from "@/lib/analiza";
import { LIMIT_KROKOW } from "@/lib/hamulce";
import { BladWyniku, BrakDanychWejscia, type DefinicjaMisji, type Sekcja } from "@/lib/misje";
import { szukajWiedzy } from "@/lib/wiedza";
import { dodajZuzycie, type Zuzycie } from "@/lib/zuzycie";

// Lekcja 8, W2: wykonanie misji. Dwa kroki, żeby źródła były prawdziwe:
// 1) agent szuka w internecie (web_search, limit kroków jak w czacie) i robi notatki,
// 2) drugi model pisze wynik w ustalonych polach WYŁĄCZNIE z notatek.
// Listę źródeł układa serwer z tego, co naprawdę wróciło z wyszukiwania — model nie wpisuje adresów.

const LIMIT_CZASU_MS = 55_000; // cała misja; maxDuration endpointu jest dłuższy
const MAX_ZRODEL = 15;

export type Zrodlo = { tytul: string; url: string };
export type WynikMisji =
  | { ok: true; sekcje: Sekcja[]; zrodla: Zrodlo[]; wykonano: string; brakWynikow?: boolean }
  | { ok: false; kod: KodBledu | "dopasowanie" | "za_malo_danych"; komunikat: string };

function blad(kod: KodBledu): WynikMisji {
  return { ok: false, kod, komunikat: KOMUNIKATY[kod] };
}

function daneJakoTekst(m: DefinicjaMisji, dane: Record<string, string>) {
  return m.pola.map((p) => `${p.etykieta}: ${dane[p.nazwa]?.trim() || "(nie podano)"}`).join("\n");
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

export async function wykonajMisje(m: DefinicjaMisji, dane: Record<string, string>, zuzycie?: Zuzycie): Promise<WynikMisji> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const nazwaModelu = process.env.OPENROUTER_MODEL;
  if (!apiKey || !nazwaModelu) return blad("dostawca");
  const openrouter = createOpenRouter({ apiKey });
  const model = openrouter.chat(nazwaModelu);
  // Niski wysiłek: 11.12.2026 jedna misja zużyła 72 tys. tokenów, w tym równo 2000 na odpowiedź (ówczesny limit),
  // i wróciła bez źródeł — najpewniej limit skończył się, zanim model napisał notatki.
  const modelZWyszukiwaniem = openrouter.chat(nazwaModelu, {
    plugins: [{ id: "web", max_results: 5, engine: "native" }],
    reasoning: { effort: "low" },
  });
  const sygnal = AbortSignal.timeout(LIMIT_CZASU_MS);
  const wejscie = daneJakoTekst(m, dane);

  try {
    let notatki = wejscie;
    let zrodla: Zrodlo[] = [];
    // Baza wiedzy (jeśli misja jej używa) szuka równolegle z internetem. Błąd bazy = pusta lista + jawna adnotacja.
    const pytanieDoBazy = m.bazaWiedzy?.(dane);
    const wiedzaObietnica = pytanieDoBazy ? szukajWiedzy(pytanieDoBazy) : Promise.resolve(null);

    if (m.narzedzia === "internet") {
      // Jedno wyszukiwanie albo kilka równoległych (np. osobno dla każdej firmy) — każde z tym samym limitem kroków co czat.
      const zapytania = m.osobneWyszukiwania?.(dane) ?? [wejscie];
      const wyniki = await Promise.all(
        zapytania.map((z) =>
          generateText({
            // Wyszukiwanie jako wtyczka OpenRoutera: wykonuje się przy KAŻDYM zapytaniu.
            // Narzędzie web_search model czasem pomijał i odpowiadał „z pamięci”, bez żadnej strony
            // (test 26.11: 2 z 4 prób), a wymuszenie toolChoice dostawca odrzucał (502).
            model: modelZWyszukiwaniem,
            instructions: m.instrukcjaWyszukiwania,
            prompt: `<dane_z_formularza>\n${z}\n</dane_z_formularza>`,
            stopWhen: isStepCount(LIMIT_KROKOW),
            maxOutputTokens: 4000,
            abortSignal: sygnal,
          }),
        ),
      );
      for (const w of wyniki) dodajZuzycie(zuzycie, w.usage, w.response.modelId);
      zrodla = prawdziweZrodla(wyniki.flatMap((w) => [...w.sources, ...w.steps.flatMap((s) => s.sources)]));
      // Bez stron z wyszukiwania nie piszemy raportu „z pamięci” — mówimy to wprost.
      if (zrodla.length === 0) {
        // Ucięta odpowiedź to nie to samo co „nic nie znaleziono” — mówimy prawdziwy powód.
        const przerwane = wyniki.map((w) => kodPowoduZakonczenia(w.finishReason)).find((k) => k !== null);
        if (przerwane) return blad(przerwane);
        return {
          ok: true,
          brakWynikow: true,
          wykonano: new Date().toISOString(),
          zrodla: [],
          sekcje: [
            {
              tytul: "Podsumowanie",
              tekst:
                "Wyszukiwanie w internecie nie zwróciło żadnych stron, więc agent nie przygotował wyniku — bez źródeł musiałby zgadywać. Spróbuj ponownie albo sformułuj dane inaczej.",
            },
          ],
        };
      }
      const tekstNotatek = wyniki.map((w, i) => (zapytania.length > 1 ? `### ${zapytania[i].split("\n")[0]}\n${w.text}` : w.text)).join("\n\n");
      notatki = `${tekstNotatek}\n\nStrony, które zwróciło wyszukiwanie:\n${zrodla.map((z, i) => `[${i + 1}] ${z.tytul} — ${z.url}`).join("\n")}`;
    }

    const wiedzaWynik = await wiedzaObietnica;
    const wiedza = wiedzaWynik?.ok ? wiedzaWynik.fragmenty.map((f) => ({ tytul: f.tytul, tresc: f.tresc })) : [];
    const blokWiedzy = !pytanieDoBazy
      ? ""
      : `\n\n<baza_wiedzy>\n${
          wiedzaWynik?.ok
            ? wiedza.map((f, i) => `(${i + 1}) Tytuł: ${f.tytul}\n${f.tresc}`).join("\n\n") || "(Brak dokumentów w bazie wiedzy.)"
            : "(Baza wiedzy nie odpowiedziała — nie masz fragmentów.)"
        }\n</baza_wiedzy>`;

    const pisanie = await generateText({
      model,
      instructions: m.instrukcja,
      prompt: `<dane_z_formularza>\n${wejscie}\n</dane_z_formularza>\n\n<notatki>\n${notatki}\n</notatki>${blokWiedzy}`,
      output: Output.object({ schema: m.schemat }),
      maxOutputTokens: 2000,
      abortSignal: sygnal,
    });
    dodajZuzycie(zuzycie, pisanie.usage, pisanie.response.modelId);
    const kod = kodPowoduZakonczenia(pisanie.finishReason);
    if (kod) return blad(kod);
    const sprawdzony = m.schemat.safeParse(pisanie.output);
    if (!sprawdzony.success) return blad("format");

    return { ok: true, sekcje: m.naSekcje(sprawdzony.data, dane, { liczbaZrodel: zrodla.length, wiedza }), zrodla, wykonano: new Date().toISOString() };
  } catch (error) {
    if (error instanceof BrakDanychWejscia) return { ok: false, kod: "za_malo_danych", komunikat: error.message };
    if (error instanceof BladWyniku) return { ok: false, kod: "dopasowanie", komunikat: error.message };
    if (NoObjectGeneratedError.isInstance(error)) {
      dodajZuzycie(zuzycie, error.usage);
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
