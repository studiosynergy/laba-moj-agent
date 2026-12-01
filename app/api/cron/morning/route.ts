import { czasBriefingu, utworzBriefing } from "@/lib/briefing";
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

  // W2 standard: jedna krótka linia — wyzwalacz, status, godzina. Widać ją w odpowiedzi i w logach Vercel (View Logs).
  const godzina = czasBriefingu();
  if (!wynik.ok) {
    // Status „błąd” (żadne źródło nie odpowiedziało) jest zapisany w bazie — podajemy numer wiersza.
    const podsumowanie = `briefing · ${wyzwalacz} · błąd · ${godzina}${wynik.id ? ` · wiersz ${wynik.id}` : ""}`;
    console.error(`${podsumowanie} · ${wynik.blad}`);
    return Response.json({ ok: false, podsumowanie, wyzwalacz, status: "błąd", godzina, blad: wynik.blad, id: wynik.id ?? null }, { status: wynik.status });
  }
  const podsumowanie = wynik.powtorka
    ? `briefing · ${wyzwalacz} · już jest na dziś (wiersz ${wynik.id} z ${wynik.utworzono}) — nie tworzę drugiego`
    : `briefing · ${wyzwalacz} · ${wynik.status} · ${wynik.utworzono} · wiersz ${wynik.id}`;
  console.log(podsumowanie);
  return Response.json({ podsumowanie, wyzwalacz, godzina, ...wynik });
}
