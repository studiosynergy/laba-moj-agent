import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

// Lekcja 7, W1: konta użytkowników przez Supabase Auth.
// Klient Supabase „jako zalogowana osoba” — klucz publishable + sesja z ciasteczek.
// (Klucz secret z lib/supabase.ts zostaje tylko do rzeczy wspólnych, np. bazy wiedzy.)

function ustawienia() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const klucz = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !klucz) {
    throw new Error(
      "Brakuje NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY w konfiguracji serwera.",
    );
  }
  return { url, klucz };
}

export async function supabaseUzytkownika() {
  const { url, klucz } = ustawienia();
  const magazyn = await cookies();
  return createServerClient(url, klucz, {
    cookies: {
      getAll() {
        return magazyn.getAll();
      },
      setAll(doUstawienia) {
        try {
          for (const { name, value, options } of doUstawienia) magazyn.set(name, value, options);
        } catch {
          // Strona (Server Component) nie może zapisywać ciasteczek — sesję odświeża proxy.ts.
        }
      },
    },
  });
}

export type Uzytkownik = { id: string; email: string | null };

// Kim jest osoba po drugiej stronie? Odpowiada wyłącznie serwer:
// getClaims() sprawdza podpis sesji, więc podrobione ciasteczko nie przejdzie.
// (getSession() tylko czyta ciasteczko — dlatego go tu nie używamy.)
export async function zalogowanyUzytkownik(): Promise<Uzytkownik | null> {
  // Poza try: odczyt ciasteczek oznacza stronę jako dynamiczną i Next.js musi zobaczyć ten sygnał.
  const supabase = await supabaseUzytkownika();
  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) return null;
    return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
  } catch (error) {
    console.error("Błąd sprawdzania sesji:", error);
    return null; // Wątpliwość = brak dostępu, nie otwarte drzwi.
  }
}

// Dla endpointów: brak sesji = 401, zanim dotkniemy bazy albo modelu.
export function brakSesji(json = false) {
  const tekst = "Brak sesji. Zaloguj się ponownie.";
  return json
    ? Response.json({ ok: false, blad: tekst, error: tekst }, { status: 401 })
    : new Response(tekst, { status: 401 });
}
