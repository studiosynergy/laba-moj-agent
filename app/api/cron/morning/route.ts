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

  const wynik = await utworzBriefing("ręcznie", req.signal);
  if (!wynik.ok) return Response.json({ ok: false, blad: wynik.blad }, { status: wynik.status });
  return Response.json(wynik);
}
