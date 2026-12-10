import type { Uzytkownik } from "./auth";
import { supabase } from "./supabase.ts";

// Lekcja 10, W3: rejestr zdarzeń bezpieczeństwa (tabela security_events).
// RLS bez polityk: zapis i odczyt tylko kluczem secret, zawsze po sprawdzeniu logowania.
// Zapisujemy KAŻDĄ blokadę, ale nigdy treści rozmów ani odrzuconych wiadomości — tylko krótki powód.

export type RodzajZdarzenia =
  | "odrzucone wejście"
  | "odrzucony dokument"
  | "zatrzymana odpowiedź"
  | "limit godzinowy"
  | "limit dzienny"
  | "brak dostępu"
  | "zablokowane narzędzie"
  | "blokada konta"
  | "odblokowanie konta";

const DZIESIEC_MINUT_MS = 10 * 60 * 1000;

/**
 * Zapisuje zdarzenie. Nigdy nie rzuca błędu: awaria rejestru nie może zablokować ani przepuścić wywołania —
 * o tym decydują same warstwy ochrony.
 * razNa10Min: dla przekroczeń limitów — najwyżej jeden wpis na 10 minut dla tej osoby i tego rodzaju.
 */
export async function zapiszZdarzenie(
  uzytkownik: Pick<Uzytkownik, "id" | "email"> | null,
  rodzaj: RodzajZdarzenia,
  powod: string,
  razNa10Min = false,
): Promise<void> {
  try {
    const db = supabase();
    if (razNa10Min && uzytkownik) {
      const { count, error } = await db
        .from("security_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uzytkownik.id)
        .eq("kind", rodzaj)
        .gte("created_at", new Date(Date.now() - DZIESIEC_MINUT_MS).toISOString());
      if (error) throw error;
      if ((count ?? 0) > 0) return;
    }
    const { error } = await db.from("security_events").insert({
      user_id: uzytkownik?.id ?? null,
      user_email: uzytkownik?.email ?? null,
      kind: rodzaj,
      reason: powod.slice(0, 200),
    });
    if (error) throw error;
  } catch (error) {
    console.error("Błąd zapisu security_events:", error);
  }
}
