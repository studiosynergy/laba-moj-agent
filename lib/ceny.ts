// Lekcja 11, W2: ceny modeli do SZACUNKU kosztów w panelu (nie zapisujemy kosztu wywołań w bazie).
// USD za 1 milion tokenów. Źródło: lista modeli OpenRouter (openrouter.ai/api/v1/models), stan 2026-12-08.
// Model spoza listy = „brak danych”, nigdy zero. Nowy model → dopisz tu jego cenę.

export const CENY_USD_ZA_MILION: Record<string, { wejscie: number; wyjscie: number }> = {
  "openai/gpt-6-luna": { wejscie: 0.1, wyjscie: 0.5 },
};

/** Szacunek w USD albo null, gdy nie znamy ceny modelu. */
export function szacunekKosztu(model: string | null, wejscie: number, wyjscie: number): number | null {
  if (!model) return wejscie + wyjscie === 0 ? 0 : null;
  const cena = CENY_USD_ZA_MILION[model];
  if (!cena) return null;
  return (wejscie * cena.wejscie + wyjscie * cena.wyjscie) / 1_000_000;
}
