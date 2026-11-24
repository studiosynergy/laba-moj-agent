"use client";

import { createBrowserClient } from "@supabase/ssr";

// Lekcja 7, W1: klient Supabase w przeglądarce — logowanie, rejestracja.
// Klucz publishable może tu być: sam niczego nie otwiera, danych pilnują reguły w bazie.
export function supabasePrzegladarka() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
