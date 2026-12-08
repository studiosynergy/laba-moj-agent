"use server";

import { revalidatePath } from "next/cache";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { czyAdmin } from "@/lib/ochrona";
import { supabase } from "@/lib/supabase";
import { zapiszZdarzenie } from "@/lib/zdarzenia";

// Lekcja 11, W2: blokada i odblokowanie konta. Wąskie narzędzie:
// - tylko zalogowany administrator (sprawdzane tutaj, na serwerze, przy każdym wywołaniu),
// - tylko identyfikator istniejącego konta (format UUID + odczyt z Supabase Auth),
// - nie siebie i nie innego adresu z ADMIN_EMAILS,
// - tylko blokada wbudowana w Supabase Auth (ban_duration). Bez usuwania kont.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NA_ZAWSZE = "876000h"; // ok. 100 lat; odblokowanie = "none"

export type WynikAkcji = { ok: boolean; komunikat: string };

export async function zmienBlokade(_poprzedni: WynikAkcji | null, dane: FormData): Promise<WynikAkcji> {
  const admin = await zalogowanyUzytkownik();
  if (!admin) return { ok: false, komunikat: "Sesja wygasła. Zaloguj się ponownie." };
  if (!czyAdmin(admin.email)) {
    await zapiszZdarzenie(admin, "brak dostępu", "akcja blokady konta bez uprawnień administratora");
    return { ok: false, komunikat: "Brak dostępu." };
  }

  const id = dane.get("id");
  const akcja = dane.get("akcja");
  if (typeof id !== "string" || !UUID.test(id) || (akcja !== "zablokuj" && akcja !== "odblokuj")) {
    return { ok: false, komunikat: "Nieprawidłowe dane." };
  }
  if (id === admin.id) return { ok: false, komunikat: "Nie możesz zablokować własnego konta." };

  const db = supabase();
  const { data, error } = await db.auth.admin.getUserById(id);
  if (error || !data?.user) return { ok: false, komunikat: "Nie znaleziono konta." };
  const cel = data.user;
  if (czyAdmin(cel.email)) return { ok: false, komunikat: "Konta administratora nie można blokować." };

  const { error: bladZmiany } = await db.auth.admin.updateUserById(id, {
    ban_duration: akcja === "zablokuj" ? NA_ZAWSZE : "none",
  });
  if (bladZmiany) return { ok: false, komunikat: "Nie udało się zmienić stanu konta." };

  await zapiszZdarzenie(
    { id: cel.id, email: cel.email ?? null },
    akcja === "zablokuj" ? "blokada konta" : "odblokowanie konta",
    `${akcja === "zablokuj" ? "zablokował" : "odblokował"}: ${admin.email}`,
  );
  revalidatePath("/admin/users");
  return {
    ok: true,
    komunikat: akcja === "zablokuj" ? `Zablokowano ${cel.email}. Działa od razu.` : `Odblokowano ${cel.email}.`,
  };
}
