// Lekcja 10, W3: licznik tokenów jednego wywołania (np. jednej misji z kilkoma zapytaniami do modelu).
// Liczby bierzemy wyłącznie z informacji o użyciu, którą zwraca AI SDK — niczego nie szacujemy.
// Plik bez zależności, żeby mogły go używać biblioteki i testy.

export type Zuzycie = { wejscie: number; wyjscie: number; model?: string };

export function noweZuzycie(): Zuzycie {
  return { wejscie: 0, wyjscie: 0 };
}

/** Dodaje użycie z AI SDK (`usage` z generateText albo `totalUsage` z rozmowy). */
export function dodajZuzycie(
  zuzycie: Zuzycie | undefined,
  usage: { inputTokens?: number; outputTokens?: number } | undefined,
  model?: string,
): void {
  if (!zuzycie || !usage) return;
  zuzycie.wejscie += usage.inputTokens ?? 0;
  zuzycie.wyjscie += usage.outputTokens ?? 0;
  if (model) zuzycie.model = model;
}
