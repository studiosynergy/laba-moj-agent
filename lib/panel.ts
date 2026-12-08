import { redirect } from "next/navigation";
import { zalogowanyUzytkownik, type Uzytkownik } from "./auth";
import { szacunekKosztu } from "./ceny";
import { poczatekDniaWPolsce } from "./limity";
import { czyAdmin } from "./ochrona";
import { supabase } from "./supabase.ts";
import { zapiszZdarzenie } from "./zdarzenia";

// Lekcja 11, W2: dane panelu administratora (/admin/dashboard, /admin/users).
// Świadomy wyjątek 5 (AGENTS.md): panel czyta kluczem secret TYLKO liczniki — daty i user_id z conversations,
// tokeny z api_usage, rodzaje z security_events i listę kont z Supabase Auth. Nigdy treści rozmów.
// Każda funkcja tutaj jest wołana dopiero PO adminLubOdmowa() / wymagajAdmina().

const STRONA = 1000;

/** Strona panelu: bez sesji → /login, bez ADMIN_EMAILS → null (strona pokazuje „Brak dostępu”). */
export async function adminLubOdmowa(sciezka: string): Promise<Uzytkownik | null> {
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) redirect(`/login?next=${encodeURIComponent(sciezka)}`);
  if (!czyAdmin(uzytkownik.email)) {
    await zapiszZdarzenie(uzytkownik, "brak dostępu", `strona ${sciezka} bez uprawnień administratora`);
    return null;
  }
  return uzytkownik;
}

/** Dzień w kalendarzu polskim, np. „2026-12-08”. */
export function dzienPL(data: Date | string): string {
  return new Date(data).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
}

/** Wszystkie wiersze zapytania, stronami po 1000 (limit Supabase). */
async function wszystkie<T>(
  zapytanie: (od: number, do_: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[]> {
  const wynik: T[] = [];
  for (let start = 0; ; start += STRONA) {
    const { data, error } = await zapytanie(start, start + STRONA - 1);
    if (error) throw error;
    wynik.push(...((data ?? []) as T[]));
    if (!data || data.length < STRONA) return wynik;
  }
}

type WierszUzycia = { user_id: string; created_at: string; model: string | null; input_tokens: number; output_tokens: number };
type WierszRozmowy = { user_id: string; created_at: string };

export type Dzien = {
  dzien: string;
  uzytkownicy: number;
  rozmowy: number;
  wejscie: number;
  wyjscie: number;
  koszt: number;
};

export type Dashboard = {
  dni: Dzien[];
  od: Date;
  uzytkownicy: number;
  kontWszystkich: number;
  rozmowy: number;
  wejscie: number;
  wyjscie: number;
  koszt: number | null; // null = nie znamy ceny żadnego wywołania
  bezCeny: number; // wywołania, dla których nie znamy ceny modelu
  wywolania: number;
};

/** Cztery metryki i wykresy dzień po dniu za ostatnie `ileDni` dni (licząc dziś), w czasie polskim. */
export async function daneDashboardu(ileDni: 7 | 30): Promise<Dashboard> {
  const db = supabase();
  const od = poczatekDniaWPolsce(new Date(Date.now() - (ileDni - 1) * 24 * 60 * 60 * 1000));

  const [uzycie, rozmowy, konta] = await Promise.all([
    wszystkie<WierszUzycia>((a, b) =>
      db
        .from("api_usage")
        .select("user_id, created_at, model, input_tokens, output_tokens")
        .gte("created_at", od.toISOString())
        .order("id", { ascending: true })
        .range(a, b),
    ),
    wszystkie<WierszRozmowy>((a, b) =>
      db
        .from("conversations")
        .select("user_id, created_at")
        .gte("created_at", od.toISOString())
        .order("id", { ascending: true })
        .range(a, b),
    ),
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (konta.error) throw konta.error;

  // Każdy dzień okresu, także bez danych (pokazujemy go jako zero).
  const mapa = new Map<string, Dzien & { aktywni: Set<string> }>();
  for (let i = 0; i < ileDni; i++) {
    const d = dzienPL(new Date(od.getTime() + i * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000));
    mapa.set(d, { dzien: d, uzytkownicy: 0, rozmowy: 0, wejscie: 0, wyjscie: 0, koszt: 0, aktywni: new Set() });
  }

  const aktywniOkres = new Set<string>();
  let koszt = 0;
  let bezCeny = 0;
  let wejscie = 0;
  let wyjscie = 0;
  for (const w of uzycie) {
    const d = mapa.get(dzienPL(w.created_at));
    aktywniOkres.add(w.user_id);
    wejscie += w.input_tokens ?? 0;
    wyjscie += w.output_tokens ?? 0;
    const k = szacunekKosztu(w.model, w.input_tokens ?? 0, w.output_tokens ?? 0);
    if (k === null) bezCeny += 1;
    else koszt += k;
    if (!d) continue;
    d.aktywni.add(w.user_id);
    d.wejscie += w.input_tokens ?? 0;
    d.wyjscie += w.output_tokens ?? 0;
    d.koszt += k ?? 0;
  }
  for (const r of rozmowy) {
    aktywniOkres.add(r.user_id);
    const d = mapa.get(dzienPL(r.created_at));
    if (!d) continue;
    d.aktywni.add(r.user_id);
    d.rozmowy += 1;
  }

  const dni = [...mapa.values()].map(({ aktywni, ...d }) => ({ ...d, uzytkownicy: aktywni.size }));
  return {
    dni,
    od,
    uzytkownicy: aktywniOkres.size,
    kontWszystkich: konta.data.users.length,
    rozmowy: rozmowy.length,
    wejscie,
    wyjscie,
    koszt: uzycie.length > 0 && bezCeny === uzycie.length ? null : koszt,
    bezCeny,
    wywolania: uzycie.length,
  };
}

export type Konto = {
  id: string;
  email: string;
  zalozone: string;
  ostatnieLogowanie: string | null;
  rozmowy: number;
  tokeny7: number;
  tokenyDzis: number;
  zablokowaneProby: number;
  zablokowane: boolean;
  admin: boolean;
};

const RODZAJE_BLOKAD = ["odrzucone wejście", "odrzucony dokument", "zatrzymana odpowiedź", "limit godzinowy", "limit dzienny"];

/** Lista kont z licznikami. Nie czyta treści rozmów — tylko daty i user_id. */
export async function listaKont(): Promise<Konto[]> {
  const db = supabase();
  const od7 = poczatekDniaWPolsce(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
  const dzis = poczatekDniaWPolsce();

  const [konta, rozmowy, uzycie, zdarzenia] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    wszystkie<{ user_id: string }>((a, b) => db.from("conversations").select("user_id").order("id").range(a, b)),
    wszystkie<WierszUzycia>((a, b) =>
      db
        .from("api_usage")
        .select("user_id, created_at, model, input_tokens, output_tokens")
        .gte("created_at", od7.toISOString())
        .order("id")
        .range(a, b),
    ),
    wszystkie<{ user_id: string | null }>((a, b) =>
      db.from("security_events").select("user_id").in("kind", RODZAJE_BLOKAD).order("id").range(a, b),
    ),
  ]);
  if (konta.error) throw konta.error;

  const ile = <T extends { user_id: string | null }>(lista: T[]) => {
    const m = new Map<string, number>();
    for (const w of lista) if (w.user_id) m.set(w.user_id, (m.get(w.user_id) ?? 0) + 1);
    return m;
  };
  const rozmowyNa = ile(rozmowy);
  const proby = ile(zdarzenia);
  const t7 = new Map<string, number>();
  const tDzis = new Map<string, number>();
  for (const w of uzycie) {
    const suma = (w.input_tokens ?? 0) + (w.output_tokens ?? 0);
    t7.set(w.user_id, (t7.get(w.user_id) ?? 0) + suma);
    if (new Date(w.created_at) >= dzis) tDzis.set(w.user_id, (tDzis.get(w.user_id) ?? 0) + suma);
  }

  return konta.data.users.map((u) => ({
    id: u.id,
    email: u.email ?? "(brak e-maila)",
    zalozone: u.created_at,
    ostatnieLogowanie: u.last_sign_in_at ?? null,
    rozmowy: rozmowyNa.get(u.id) ?? 0,
    tokeny7: t7.get(u.id) ?? 0,
    tokenyDzis: tDzis.get(u.id) ?? 0,
    zablokowaneProby: proby.get(u.id) ?? 0,
    zablokowane: u.banned_until ? new Date(u.banned_until).getTime() > Date.now() : false,
    admin: czyAdmin(u.email),
  }));
}
