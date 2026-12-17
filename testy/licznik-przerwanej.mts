// Zadanie 10, uwaga prowadzącego: czy licznik w api_usage zgadza się z sumą kroków JEDNEJ przerwanej rozmowy?
//   npm run test:licznik
// Prawdziwy model i prawdziwy licznik (te same funkcje co w app/api/agent/route.ts), zmyślone narzędzie.
// Rozmowę przerywamy po drugim kroku, w trakcie trzeciego. Zostaje jeden wiersz w api_usage na koncie administratora.

import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { isStepCount, streamText, tool } from "ai";
import { z } from "zod";
import { sprawdzLimit, zapiszZuzycie } from "../lib/limity.ts";
import { supabase } from "../lib/supabase.ts";
import { dodajZuzycie, noweZuzycie } from "../lib/zuzycie.ts";

// Progi podniesione tylko na czas skryptu, żeby dzienny limit konta nie zablokował próby.
process.env.RATE_LIMIT_PER_HOUR = "1000";
process.env.DAILY_TOKEN_LIMIT = "100000000";

const apiKey = process.env.OPENROUTER_API_KEY;
const nazwaModelu = process.env.OPENROUTER_MODEL;
const email = (process.env.ADMIN_EMAILS ?? "").split(",")[0].trim().toLowerCase();
if (!apiKey || !nazwaModelu || !email) {
  console.error("Brak OPENROUTER_API_KEY / OPENROUTER_MODEL / ADMIN_EMAILS (uruchom przez npm run test:licznik).");
  process.exit(1);
}
const { data, error } = await supabase().auth.admin.listUsers();
const konto = data?.users.find((u) => u.email?.toLowerCase() === email);
if (error || !konto) {
  console.error("Nie znalazłem konta administratora (ADMIN_EMAILS).");
  process.exit(1);
}

const limit = await sprawdzLimit({ id: konto.id, email: konto.email ?? null, imie: null, avatar: null }, "czat", nazwaModelu);
if (!limit.ok) {
  console.error(`Licznik odmówił: ${limit.komunikat}`);
  process.exit(1);
}

const PRZERWIJ_PO_KROKU = 2;
const kroki: number[] = []; // tokeny każdego zakończonego kroku, zapisane niezależnie od licznika
const zuzycie = noweZuzycie();
const stop = new AbortController();
let wywolania = 0;

const wynik = streamText({
  model: createOpenRouter({ apiKey }).chat(nazwaModelu),
  instructions: "Wykonuj polecenie dokładnie. W jednym kroku wolno Ci wywołać narzędzie tylko raz.",
  prompt:
    "Narzędzie nastepnyKod zwraca kolejny kod na podstawie poprzedniego. Zacznij od kodu START i pobierz po kolei pięć kodów: " +
    "każde wywołanie dostaje kod zwrócony przez poprzednie. Na końcu wypisz wszystkie pięć.",
  tools: {
    nastepnyKod: tool({
      description: "Zwraca kolejny kod. Wymaga kodu zwróconego przez poprzednie wywołanie (pierwszy raz: START).",
      inputSchema: z.object({ poprzedni: z.string().max(20) }),
      execute: async () => ({ kod: `K${++wywolania}-${Math.random().toString(36).slice(2, 6).toUpperCase()}` }),
    }),
  },
  stopWhen: isStepCount(8),
  abortSignal: stop.signal,
  // Tak samo jak w app/api/agent/route.ts: po każdym kroku dodajemy użycie i zapisujemy je w api_usage.
  onStepEnd: async ({ usage, response }) => {
    kroki.push((usage.inputTokens ?? 0) + (usage.outputTokens ?? 0));
    dodajZuzycie(zuzycie, usage, response.modelId);
    await zapiszZuzycie(limit.id, zuzycie);
    if (kroki.length === PRZERWIJ_PO_KROKU) stop.abort();
  },
});
await wynik.consumeStream({ onError: () => {} });

const { data: wiersz, error: bladOdczytu } = await supabase()
  .from("api_usage")
  .select("input_tokens, output_tokens, model")
  .eq("id", limit.id)
  .single();
if (bladOdczytu || !wiersz) {
  console.error("Nie udało się odczytać wiersza api_usage.");
  process.exit(1);
}
const licznik = (wiersz.input_tokens ?? 0) + (wiersz.output_tokens ?? 0);
const suma = kroki.reduce((a, b) => a + b, 0);
const przerwana = kroki.length === PRZERWIJ_PO_KROKU;
const zgodne = licznik === suma && suma > 0;

kroki.forEach((t, i) => console.log(`Krok ${i + 1}: ${t} tokenów`));
console.log(`Rozmowa przerwana w trakcie kroku ${kroki.length + 1}: ${przerwana ? "tak" : "NIE (model skończył wcześniej albo poszedł dalej)"}`);
console.log(`Suma zakończonych kroków: ${suma}`);
console.log(`Licznik w api_usage (wiersz ${limit.id}, model ${wiersz.model}): ${licznik}`);
console.log(`${zgodne && przerwana ? "✅" : "❌"} licznik ${zgodne ? "zgadza się" : "NIE zgadza się"} z sumą kroków przerwanej rozmowy`);
console.log("Uwaga: krok przerwany w połowie nie zwraca liczby tokenów, więc nie ma go ani w sumie, ani w liczniku.");
process.exit(zgodne && przerwana ? 0 : 1);
