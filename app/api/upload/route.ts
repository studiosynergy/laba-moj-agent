import { z } from "zod";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";
import { MAX_TRESC, MAX_TYTUL, dodajDokument } from "@/lib/wiedza";

// Lekcja 6, W2: import dokumentu do bazy wiedzy ze strony /upload.
const zadanie = z.object({
  tytul: z.string().max(MAX_TYTUL),
  tresc: z.string().max(MAX_TRESC),
});

export const maxDuration = 30;

export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy bazy ani modelu.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return Response.json({ ok: false, blad: "Brak sesji. Odśwież stronę i wpisz hasło." }, { status: 401 });
  }
  const dane = zadanie.safeParse(await req.json().catch(() => null));
  if (!dane.success) {
    return Response.json({ ok: false, blad: `Tytuł do ${MAX_TYTUL} znaków, treść do ${MAX_TRESC} znaków.` }, { status: 400 });
  }

  try {
    const wynik = await dodajDokument(dane.data.tytul, dane.data.tresc);
    return Response.json(wynik, { status: wynik.ok ? 200 : 400 });
  } catch (error) {
    console.error("Błąd importu:", error);
    return Response.json({ ok: false, blad: "Import się nie udał. Spróbuj ponownie za chwilę." }, { status: 503 });
  }
}
