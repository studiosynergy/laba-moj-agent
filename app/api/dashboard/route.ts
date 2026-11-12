import { z } from "zod";
import { zbierzDashboard } from "@/lib/dashboard";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";

export const maxDuration = 30;

const zapytanie = z.object({
  miasto: z.string().trim().min(2).max(80),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  id: z.number().int().positive().max(99_999_999).optional(), // miejsce wybrane z listy podpowiedzi
});

// Lekcja 4, W3: dane do pięciu kart. Bez modelu — tylko funkcje źródeł.
export async function POST(req: Request) {
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return new Response("Brak sesji. Odśwież stronę i wpisz hasło.", { status: 401 });
  }
  const dane = zapytanie.safeParse(await req.json().catch(() => null));
  if (!dane.success) {
    return Response.json({ ok: false, blad: "Podaj miasto (2–80 znaków) i datę w formacie RRRR-MM-DD." }, { status: 400 });
  }
  const wynik = await zbierzDashboard(dane.data.miasto, dane.data.data, dane.data.id);
  return Response.json(wynik, { status: wynik.ok ? 200 : 404 });
}
