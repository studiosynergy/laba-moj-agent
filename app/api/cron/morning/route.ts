import { utworzBriefing } from "@/lib/briefing";
import { odmowaAutomatu, sekretPoprawny } from "@/lib/sekret";

// Lekcja 9, W1: poranny briefing. Wywołuje go automat (Vercel Cron) albo skrypt npm run briefing:test.
// Endpoint dla automatu: najpierw sekret z nagłówka Authorization, potem dopiero praca.
export const maxDuration = 75; // jak inne endpointy, które wywołują model
// Route Handlers w Next 16 nie są cache'owane domyślnie (dokumentacja: getting-started/route-handlers → Caching).
// Ustawiamy to jawnie, żeby briefing zawsze powstawał od nowa.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!sekretPoprawny(req, "CRON_SECRET")) return odmowaAutomatu();

  // Lekcja 9, W2: Vercel Cron dodaje nagłówek x-vercel-cron-schedule (np. „0 5 * * *”).
  // Sam nagłówek niczego nie otwiera — wejście i tak wymaga sekretu sprawdzonego wyżej.
  const wyzwalacz = req.headers.has("x-vercel-cron-schedule") ? "cron" : "ręcznie";
  const wynik = await utworzBriefing(wyzwalacz, req.signal);
  // Status „błąd” (żadne źródło nie odpowiedziało) jest zapisany w bazie — w odpowiedzi podajemy numer wiersza.
  if (!wynik.ok) return Response.json({ ok: false, blad: wynik.blad, id: wynik.id ?? null }, { status: wynik.status });
  return Response.json(wynik);
}
