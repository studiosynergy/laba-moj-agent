import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { analizujWiadomosc } from "@/lib/analiza";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";

export const maxDuration = 30;

// Przeglądarka może przysłać tylko treść wiadomości. Każde inne pole oznacza odrzucenie.
const zapytanieSchema = z.strictObject({
  wiadomosc: z.string().trim().min(1).max(4000),
});

function bladJson(komunikat: string, status: number) {
  return Response.json({ ok: false, komunikat }, { status });
}

export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return bladJson("Brak sesji. Odśwież stronę i wpisz hasło.", 401);
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  if (!apiKey || !model) {
    return bladJson("Brak konfiguracji modelu na serwerze.", 500);
  }

  const zapytanie = zapytanieSchema.safeParse(await req.json().catch(() => null));
  if (!zapytanie.success) {
    return bladJson("Wpisz wiadomość do analizy (maksymalnie 4000 znaków).", 400);
  }

  const openrouter = createOpenRouter({ apiKey });
  const rezultat = await analizujWiadomosc(openrouter.chat(model), zapytanie.data.wiadomosc);

  // Nieudana analiza nie może wyglądać jak sukces, dlatego nie zwraca kodu 200.
  return Response.json(rezultat, { status: rezultat.ok ? 200 : 502 });
}
