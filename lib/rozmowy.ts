import { getToolName, isToolUIPart, type UIMessage } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseUzytkownika } from "@/lib/auth";

// Trwałe rozmowy (lekcja 5, W2). Tylko serwer.
// Tabele: conversations (id, created_at, title, user_id) i messages (id, created_at, conversation_id, role, content, user_id).
// Lekcja 7, W2: baza czytana „jako zalogowana osoba” (klucz publishable + sesja z ciasteczek), nie kluczem secret.
// Dzięki temu pilnuje RLS: każdy widzi i zapisuje tylko swoje wiersze, a user_id wpisuje sama baza (auth.uid()).
// Identyfikatora użytkownika nigdy nie przyjmujemy z przeglądarki ani od modelu.

const DOPISEK_OBRAZU = "[obraz]";
const NARZEDZIA_Z_OBRAZEM = ["generujObraz", "pobierzObraz", "szukajObrazu"];
const MAX_TYTUL = 60;
const MAX_TRESC = 20_000;

// Z wiadomości zostaje sam tekst. Obrazy nie trafiają do bazy — zamiast nich dopisek „[obraz]”.
export function tekstWiadomosci(message: UIMessage): string {
  const kawalki: string[] = [];
  let maObraz = false;
  for (const part of message.parts) {
    if (part.type === "text" && part.text.trim()) kawalki.push(part.text.trim());
    if (part.type === "file" && part.mediaType.startsWith("image/")) maObraz = true;
    if (isToolUIPart(part) && NARZEDZIA_Z_OBRAZEM.includes(getToolName(part)) && part.state === "output-available") {
      maObraz = true;
    }
  }
  if (maObraz) kawalki.push(DOPISEK_OBRAZU);
  return kawalki.join("\n\n").slice(0, MAX_TRESC);
}

// Numer rozmowy z przeglądarki traktujemy jak niezaufany: dodatnia liczba całkowita albo nic.
export function poprawnyNumer(wartosc: unknown): number | null {
  const n = typeof wartosc === "string" ? Number(wartosc) : wartosc;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function istniejeRozmowa(id: number): Promise<boolean> {
  const { data, error } = await (await supabaseUzytkownika()).from("conversations").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error(`Nie udało się sprawdzić rozmowy: ${error.message}`);
  return data !== null;
}

export async function utworzRozmowe(pierwszaWiadomosc: string): Promise<number> {
  const tytul = pierwszaWiadomosc.replace(/\s+/g, " ").trim().slice(0, MAX_TYTUL) || "Nowa rozmowa";
  const { data, error } = await (await supabaseUzytkownika()).from("conversations").insert({ title: tytul }).select("id").single();
  if (error) throw new Error(`Nie udało się utworzyć rozmowy: ${error.message}`);
  return data.id as number;
}

// Wiadomość użytkownika i odpowiedź agenta zapisujemy razem, jednym poleceniem,
// po zakończeniu odpowiedzi — dzięki temu raz, w dobrej kolejności (rosnące id).
// klient: połączenie utworzone na początku zapytania — zapis dzieje się po wysłaniu odpowiedzi.
export async function zapiszWymiane(conversationId: number, uzytkownik: string, agent: string, klient?: SupabaseClient) {
  const wiersze = [
    { conversation_id: conversationId, role: "user", content: uzytkownik },
    ...(agent ? [{ conversation_id: conversationId, role: "assistant", content: agent }] : []),
  ];
  const { error } = await (klient ?? (await supabaseUzytkownika())).from("messages").insert(wiersze);
  if (error) throw new Error(`Nie udało się zapisać wiadomości: ${error.message}`);
}

// Rozmowa z wiadomościami w kolejności zapisu — do pokazania w czacie.
// Z numerem: ta konkretna rozmowa (np. kliknięta w /history). Bez numeru: najnowsza (po F5).
export async function wczytajRozmowe(id?: number | null): Promise<{ id: number; messages: UIMessage[] } | null> {
  const baza = (await supabaseUzytkownika());
  const zapytanie = baza.from("conversations").select("id");
  const { data: rozmowa, error } = await (id
    ? zapytanie.eq("id", id)
    : zapytanie.order("id", { ascending: false }).limit(1)
  ).maybeSingle();
  if (error) throw new Error(`Nie udało się wczytać rozmowy: ${error.message}`);
  if (!rozmowa) return null;

  const { data: wiersze, error: blad } = await baza
    .from("messages")
    .select("id, role, content")
    .eq("conversation_id", rozmowa.id)
    .order("id", { ascending: true });
  if (blad) throw new Error(`Nie udało się wczytać wiadomości: ${blad.message}`);

  const messages: UIMessage[] = (wiersze ?? [])
    .filter((w) => w.role === "user" || w.role === "assistant")
    .map((w) => ({
      id: `db-${w.id}`,
      role: w.role as "user" | "assistant",
      parts: [{ type: "text", text: w.content ?? "" }],
    }));
  return { id: rozmowa.id as number, messages };
}

export type WpisHistorii = { id: number; tytul: string; utworzono: string; wiadomosci: number };

// Lista rozmów do /history: tytuł, data i liczba wiadomości, najnowsze na górze.
export async function listaRozmow(limit = 100): Promise<WpisHistorii[]> {
  const { data, error } = await (await supabaseUzytkownika())
    .from("conversations")
    .select("id, title, created_at, messages(count)")
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Nie udało się wczytać historii: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id as number,
    tytul: (r.title as string | null) || "Rozmowa bez tytułu",
    utworzono: r.created_at as string,
    wiadomosci: (r.messages as { count: number }[] | null)?.[0]?.count ?? 0,
  }));
}
