import type { SupabaseClient } from "@supabase/supabase-js";
import type { Uzytkownik } from "./auth";
import { supabase } from "./supabase.ts";
import { zapiszZdarzenie } from "./zdarzenia.ts";
import type { Zuzycie } from "./zuzycie";

// Lekcja 10, W2 + W3: wspólne limity wywołań modelu i płatnych usług na zalogowaną osobę.
// - limit godzinowy: liczba wierszy api_usage z ostatnich 60 minut (RATE_LIMIT_PER_HOUR, domyślnie 50),
// - limit dzienny: suma tokenów od północy czasu polskiego (DAILY_TOKEN_LIMIT, domyślnie 10 000).
// Oba działają niezależnie. Licznik to tabela api_usage (RLS bez polityk), więc czytamy ją i zapisujemy
// kluczem secret — zawsze PO sprawdzeniu logowania i tylko dla user_id z sesji sprawdzonej na serwerze.
// Cron i webhook nie korzystają z tej funkcji: chroni je sekret.

export type Miejsce =
  | "czat"
  | "analiza"
  | "misje"
  | "triage"
  | "obraz"
  | "obraz-agent"
  | "dokument"
  | "podsumowanie";

export type WynikLimitu = { ok: true; id: number } | { ok: false; status: 403 | 429 | 503; komunikat: string };

const DOMYSLNY_LIMIT_GODZINOWY = 50;
const DOMYSLNY_LIMIT_DZIENNY = 10_000;
const GODZINA_MS = 60 * 60 * 1000;
const STRONA = 1000; // Supabase oddaje najwyżej 1000 wierszy naraz
const BRAK_LICZNIKA =
  "Nie mogę teraz sprawdzić limitu użycia, więc wstrzymuję to wywołanie. Spróbuj ponownie za chwilę.";

function liczbaZeZmiennej(nazwa: string, domyslna: number): number {
  const n = Number(process.env[nazwa]);
  return Number.isInteger(n) && n > 0 ? n : domyslna;
}

export const limitGodzinowy = () => liczbaZeZmiennej("RATE_LIMIT_PER_HOUR", DOMYSLNY_LIMIT_GODZINOWY);
export const limitDzienny = () => liczbaZeZmiennej("DAILY_TOKEN_LIMIT", DOMYSLNY_LIMIT_DZIENNY);

/** Północ czasu polskiego (Europe/Warsaw) dla dnia, w którym jest podana chwila. Uwzględnia czas letni. */
export function poczatekDniaWPolsce(chwila: Date = new Date()): Date {
  const dzien = chwila.toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" }); // RRRR-MM-DD
  const polnocUtc = Date.parse(`${dzien}T00:00:00Z`);
  // Ile Warszawa jest „przed” UTC w tej chwili (1 h zimą, 2 h latem).
  const zegarWarszawy = Date.parse(
    `${new Date(polnocUtc).toLocaleString("sv-SE", { timeZone: "Europe/Warsaw" }).replace(" ", "T")}Z`,
  );
  return new Date(polnocUtc - (zegarWarszawy - polnocUtc));
}

/** Północ następnego dnia w Polsce — wtedy odnawia się limit dzienny. */
export function koniecDniaWPolsce(chwila: Date = new Date()): Date {
  return poczatekDniaWPolsce(new Date(poczatekDniaWPolsce(chwila).getTime() + 26 * GODZINA_MS));
}

export function minuty(n: number): string {
  if (n === 1) return "1 minutę";
  const r10 = n % 10;
  const r100 = n % 100;
  return r10 >= 2 && r10 <= 4 && (r100 < 12 || r100 > 14) ? `${n} minuty` : `${n} minut`;
}

function zaIle(ms: number): string {
  const wszystkie = Math.max(1, Math.ceil(ms / 60_000));
  if (wszystkie < 60) return minuty(wszystkie);
  const godz = Math.floor(wszystkie / 60);
  const min = wszystkie % 60;
  return min ? `${godz} godz. ${min} min` : `${godz} godz.`;
}

/** Suma tokenów (wejście + wyjście) tej osoby od podanej chwili. Czyta stronami po 1000 wierszy. */
export async function tokenyOd(db: SupabaseClient, userId: string, od: Date): Promise<number> {
  let suma = 0;
  for (let start = 0; ; start += STRONA) {
    const { data, error } = await db
      .from("api_usage")
      .select("input_tokens, output_tokens")
      .eq("user_id", userId)
      .gte("created_at", od.toISOString())
      .order("id", { ascending: true })
      .range(start, start + STRONA - 1);
    if (error) throw error;
    for (const w of data) suma += (w.input_tokens ?? 0) + (w.output_tokens ?? 0);
    if (data.length < STRONA) return suma;
  }
}

/**
 * Wołaj zaraz po sprawdzeniu logowania, przed walidacją i przed modelem.
 * W granicach obu limitów dopisuje jeden wiersz do api_usage i zwraca jego id
 * (po wywołaniu uzupełnij w nim tokeny funkcją zapiszZuzycie).
 * Gdy licznika nie da się odczytać ani zapisać — odmawia. Nigdy nie przepuszcza bez limitu.
 */
export async function sprawdzLimit(uzytkownik: Uzytkownik, miejsce: Miejsce, model?: string): Promise<WynikLimitu> {
  try {
    const db = supabase();

    // 0. Lekcja 11, W2: konto zablokowane w panelu działa od razu (sesja w przeglądarce może jeszcze żyć do godziny).
    const { data: konto, error: bladKonta } = await db.auth.admin.getUserById(uzytkownik.id);
    if (bladKonta || !konto?.user) throw bladKonta ?? new Error("Nie znaleziono konta.");
    const zablokowaneDo = konto.user.banned_until ? new Date(konto.user.banned_until).getTime() : 0;
    if (zablokowaneDo > Date.now()) {
      await zapiszZdarzenie(uzytkownik, "brak dostępu", `konto zablokowane (${miejsce})`, true);
      return { ok: false, status: 403, komunikat: "To konto jest zablokowane. Skontaktuj się z administratorem." };
    }

    // 1. Limit godzinowy: liczba wywołań z ostatnich 60 minut.
    const naGodzine = limitGodzinowy();
    const odGodziny = new Date(Date.now() - GODZINA_MS).toISOString();
    const { count, error } = await db
      .from("api_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uzytkownik.id)
      .gte("created_at", odGodziny);
    if (error || count === null) throw error ?? new Error("Brak liczby wierszy w api_usage.");

    if (count >= naGodzine) {
      // Miejsce zwolni się, gdy z okna 60 minut wypadnie tyle wierszy, żeby zostało ich mniej niż limit.
      const { data, error: bladCzasu } = await db
        .from("api_usage")
        .select("created_at")
        .eq("user_id", uzytkownik.id)
        .gte("created_at", odGodziny)
        .order("created_at", { ascending: true })
        .range(count - naGodzine, count - naGodzine)
        .maybeSingle();
      if (bladCzasu) throw bladCzasu;
      const zwolni = data ? new Date(data.created_at).getTime() + GODZINA_MS : Date.now() + GODZINA_MS;
      await zapiszZdarzenie(uzytkownik, "limit godzinowy", `${count}/${naGodzine} wywołań w 60 min (${miejsce})`, true);
      return {
        ok: false,
        status: 429,
        komunikat: `Wykorzystano limit ${naGodzine} wywołań na godzinę. Spróbuj ponownie za ${zaIle(zwolni - Date.now())}.`,
      };
    }

    // 2. Limit dzienny: tokeny od północy czasu polskiego.
    const naDzien = limitDzienny();
    const dzisiaj = await tokenyOd(db, uzytkownik.id, poczatekDniaWPolsce());
    if (dzisiaj >= naDzien) {
      const odnowienie = koniecDniaWPolsce();
      await zapiszZdarzenie(uzytkownik, "limit dzienny", `${dzisiaj}/${naDzien} tokenów dziś (${miejsce})`, true);
      return {
        ok: false,
        status: 429,
        komunikat: `Dzienny limit ${naDzien.toLocaleString("pl-PL")} tokenów się skończył. Odnowi się o północy czasu polskiego (za ${zaIle(odnowienie.getTime() - Date.now())}).`,
      };
    }

    // 3. W granicach obu limitów: jeden nowy wiersz. Tokeny uzupełnia zapiszZuzycie po wywołaniu.
    const { data: wiersz, error: bladZapisu } = await db
      .from("api_usage")
      .insert({ user_id: uzytkownik.id, user_email: uzytkownik.email, endpoint: miejsce, model: model ?? null })
      .select("id")
      .single();
    if (bladZapisu || !wiersz) throw bladZapisu ?? new Error("Brak id nowego wiersza api_usage.");
    return { ok: true, id: wiersz.id as number };
  } catch (error) {
    console.error("Błąd licznika api_usage:", error);
    return { ok: false, status: 503, komunikat: BRAK_LICZNIKA };
  }
}

/** Po zakończeniu wywołania: nazwa modelu i tokeny z AI SDK. Błąd zapisu tylko logujemy (odpowiedź już poszła). */
export async function zapiszZuzycie(id: number, zuzycie: Zuzycie): Promise<void> {
  try {
    const zmiany: Record<string, unknown> = { input_tokens: zuzycie.wejscie, output_tokens: zuzycie.wyjscie };
    if (zuzycie.model) zmiany.model = zuzycie.model;
    const { error } = await supabase().from("api_usage").update(zmiany).eq("id", id);
    if (error) throw error;
  } catch (error) {
    console.error("Błąd zapisu tokenów w api_usage:", error);
  }
}
