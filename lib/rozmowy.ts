import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { supabase } from "@/lib/supabase";

// Trwałe rozmowy (lekcja 5, W2). Tylko serwer — korzysta z lib/supabase.ts.
// Tabele: conversations (id, created_at, title) i messages (id, created_at, conversation_id, role, content).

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
  const { data, error } = await supabase().from("conversations").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error(`Nie udało się sprawdzić rozmowy: ${error.message}`);
  return data !== null;
}

export async function utworzRozmowe(pierwszaWiadomosc: string): Promise<number> {
  const tytul = pierwszaWiadomosc.replace(/\s+/g, " ").trim().slice(0, MAX_TYTUL) || "Nowa rozmowa";
  const { data, error } = await supabase().from("conversations").insert({ title: tytul }).select("id").single();
  if (error) throw new Error(`Nie udało się utworzyć rozmowy: ${error.message}`);
  return data.id as number;
}

// Wiadomość użytkownika i odpowiedź agenta zapisujemy razem, jednym poleceniem,
// po zakończeniu odpowiedzi — dzięki temu raz, w dobrej kolejności (rosnące id).
export async function zapiszWymiane(conversationId: number, uzytkownik: string, agent: string) {
  const wiersze = [
    { conversation_id: conversationId, role: "user", content: uzytkownik },
    ...(agent ? [{ conversation_id: conversationId, role: "assistant", content: agent }] : []),
  ];
  const { error } = await supabase().from("messages").insert(wiersze);
  if (error) throw new Error(`Nie udało się zapisać wiadomości: ${error.message}`);
}

// Ostatnia rozmowa (najnowsza) z wiadomościami w kolejności zapisu — do pokazania po F5.
export async function wczytajOstatniaRozmowe(): Promise<{ id: number; messages: UIMessage[] } | null> {
  const baza = supabase();
  const { data: rozmowa, error } = await baza
    .from("conversations")
    .select("id")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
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
