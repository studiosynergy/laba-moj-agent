import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Lekcja 6: nazwy modeli w jednym miejscu.
// - OPENROUTER_MODEL — model rozmowy (czyta pytanie i pisze odpowiedź).
// - OPENROUTER_EMBEDDING_MODEL — model embeddingów (zamienia tekst na 1536 liczb opisujących znaczenie).
//   Ten sam model służy do zapisu dokumentów i do pytań — inaczej liczb nie da się porównać.
//   Sprawdzone 19.11.2026 (lekcja 6, W1 standard): model openai/text-embedding-3-small
//   zwraca embedding o długości 1536 — tyle samo co kolumna chunks.embedding vector(1536)
//   i parametr funkcji match_chunks w Supabase. Zmiana modelu = zmiana tej liczby w bazie.
export const DLUGOSC_EMBEDDINGU = 1536;

export function nazwaModeluRozmowy() {
  return process.env.OPENROUTER_MODEL;
}

export function modelEmbeddingow() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const nazwa = process.env.OPENROUTER_EMBEDDING_MODEL;
  if (!apiKey || !nazwa) {
    const brak = [!apiKey && "OPENROUTER_API_KEY", !nazwa && "OPENROUTER_EMBEDDING_MODEL"].filter(Boolean).join(" i ");
    throw new Error(`Brak konfiguracji: uzupełnij ${brak} w pliku .env.local i uruchom serwer ponownie.`);
  }
  return createOpenRouter({ apiKey }).textEmbeddingModel(nazwa);
}

// Lekcja 9: model porannego briefingu. Briefing powstaje codziennie, więc wystarczy tańszy model.
// Brak OPENROUTER_BRIEFING_MODEL = model czatu (OPENROUTER_MODEL).
export function nazwaModeluBriefingu() {
  return process.env.OPENROUTER_BRIEFING_MODEL || process.env.OPENROUTER_MODEL;
}
