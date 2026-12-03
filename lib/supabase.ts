import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Połączenie z bazą Supabase kluczem secret — TYLKO na serwerze (lekcja 5).
// Klucz secret omija RLS, więc nie może trafić do przeglądarki:
// żadnego NEXT_PUBLIC_ i żadnego importu tego pliku w komponentach "use client".
//
// Od lekcji 7 dane użytkowników (rozmowy, wiadomości, profile, baza wiedzy) idą połączeniem
// zalogowanej osoby: supabaseUzytkownika() z lib/auth.ts. Tego pliku do nich NIE używamy.
// Jedyny świadomy wyjątek (lekcja 9): tabela briefings — cron i webhook nie mają zalogowanej
// osoby, więc briefingi zapisuje i czyta tylko serwer tym połączeniem (zob. AGENTS.md).
// Drugi wyjątek (lekcja 10): licznik api_usage w lib/limity.ts — zawsze po sprawdzeniu logowania.
if (typeof window !== "undefined") {
  throw new Error("lib/supabase.ts działa tylko na serwerze.");
}

let klient: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (klient) return klient;
  const url = process.env.SUPABASE_URL;
  const klucz = process.env.SUPABASE_SECRET_KEY;
  if (!url || !klucz) {
    const brak = [!url && "SUPABASE_URL", !klucz && "SUPABASE_SECRET_KEY"].filter(Boolean).join(" i ");
    throw new Error(`Brak konfiguracji bazy: uzupełnij ${brak} w pliku .env.local i uruchom serwer ponownie.`);
  }
  klient = createClient(url, klucz, {
    // Serwer nie loguje użytkowników przez Supabase — nie trzymamy sesji Supabase.
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return klient;
}
