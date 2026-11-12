// Lekcja 4, W2 standard: hamulce pętli agenta. Pilnuje ich kod, nie instrukcja dla modelu.
//
// - LIMIT_KROKOW: ile razy model może zostać wywołany w jednym zadaniu,
// - MAX_WYWOLAN_NARZEDZI: ile narzędzi łącznie (liczone osobno od kroków — w jednym kroku może być kilka),
// - LIMIT_CZASU_ZADANIA_MS: czas na całe zadanie; krótszy niż maxDuration Vercela,
//   żeby agent zdążył oddać wynik częściowy, zanim Vercel go utnie,
// - LIMIT_CZASU_NARZEDZIA_MS: ile czeka pojedyncze narzędzie, potem „źródło nie odpowiada”,
// - to samo nieudane wywołanie (narzędzie + te same dane) nie jest powtarzane.
import type { ToolSet } from "ai";

export const LIMIT_KROKOW = 6;
export const MAX_WYWOLAN_NARZEDZI = 16;
export const LIMIT_CZASU_ZADANIA_MS = 60_000;
export const LIMIT_CZASU_NARZEDZIA_MS = 10_000;
// Zapas na ostatni krok (podsumowanie) przed końcem czasu zadania.
export const ZAPAS_NA_PODSUMOWANIE_MS = 15_000;

export type StanZadania = {
  start: number;
  wywolania: number;
  nieudane: Set<string>;
};

export function nowyStan(): StanZadania {
  return { start: Date.now(), wywolania: 0, nieudane: new Set() };
}

type Blad = { ok: false; blad: string };

function poCzasie(ms: number, blad: string): Promise<Blad> {
  return new Promise((resolve) => setTimeout(() => resolve({ ok: false, blad }), ms));
}

/** Owija execute każdego własnego narzędzia hamulcami. Narzędzia dostawcy (web_search) zostają bez zmian. */
export function zHamulcami<T extends ToolSet>(narzedzia: T, stan: StanZadania): T {
  const wynik: ToolSet = {};
  for (const [nazwa, narzedzie] of Object.entries(narzedzia)) {
    const execute = narzedzie.execute;
    if (!execute) {
      wynik[nazwa] = narzedzie;
      continue;
    }
    wynik[nazwa] = {
      ...narzedzie,
      execute: async (input: unknown, opcje: Parameters<typeof execute>[1]) => {
        if (stan.wywolania >= MAX_WYWOLAN_NARZEDZI) {
          return { ok: false, blad: `Limit ${MAX_WYWOLAN_NARZEDZI} wywołań narzędzi na zadanie osiągnięty.` };
        }
        const klucz = `${nazwa}:${JSON.stringify(input)}`;
        if (stan.nieudane.has(klucz)) {
          return {
            ok: false,
            blad: "To samo wywołanie przed chwilą się nie udało. Nie powtarzaj go — napisz, czego nie udało się sprawdzić.",
          };
        }
        stan.wywolania += 1;
        const odp = await Promise.race([
          Promise.resolve(execute(input as never, opcje)),
          poCzasie(LIMIT_CZASU_NARZEDZIA_MS, `Źródło nie odpowiada (limit ${LIMIT_CZASU_NARZEDZIA_MS / 1000} s).`),
        ]);
        if (odp && typeof odp === "object" && (odp as { ok?: unknown }).ok === false) stan.nieudane.add(klucz);
        return odp;
      },
    } as ToolSet[string];
  }
  return wynik as T;
}

/** Czy przed następnym krokiem trzeba już kończyć — i dlaczego. */
export function powodZatrzymania(stepNumber: number, wywolaniaWKrokach: number, stan: StanZadania): string | null {
  if (stepNumber >= LIMIT_KROKOW - 1) return `limit ${LIMIT_KROKOW} kroków`;
  if (Math.max(wywolaniaWKrokach, stan.wywolania) >= MAX_WYWOLAN_NARZEDZI) {
    return `limit ${MAX_WYWOLAN_NARZEDZI} wywołań narzędzi`;
  }
  if (Date.now() - stan.start >= LIMIT_CZASU_ZADANIA_MS - ZAPAS_NA_PODSUMOWANIE_MS) {
    return `limit czasu ${LIMIT_CZASU_ZADANIA_MS / 1000} s`;
  }
  return null;
}

export function instrukcjaPodsumowania(powod: string) {
  return `

Zadanie dochodzi do hamulca (${powod}). To ostatni krok — nie używaj już narzędzi.
Napisz krótko, co udało się ustalić na podstawie wyników narzędzi, i wprost, czego nie zdążyłeś sprawdzić.`;
}
