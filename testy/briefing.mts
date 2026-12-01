// Lekcja 9, W1: ręczne wywołanie porannego briefingu — tak, jak zrobi to Vercel Cron.
// Uruchamiasz w drugim oknie Terminala (serwer `npm run dev` musi działać):
//   npm run briefing:test
// Sekret CRON_SECRET wczytuje Node z .env.local (--env-file). Skrypt go nie wypisuje.

const BAZA = process.env.BAZA_URL ?? "http://localhost:3000";
const ADRES = `${BAZA}/api/cron/morning`;
const sekret = process.env.CRON_SECRET;

if (!sekret) {
  console.error("Brak CRON_SECRET w .env.local. Dopisz go i uruchom ponownie (wartość tylko litery i cyfry).");
  process.exit(1);
}

console.log(`Wywołuję ${ADRES} … (briefing powstaje kilkanaście sekund)\n`);

let res: Response;
try {
  res = await fetch(ADRES, {
    headers: { Authorization: `Bearer ${sekret}` },
    redirect: "manual", // przekierowanie na /login = błąd w proxy, chcemy je zobaczyć
    signal: AbortSignal.timeout(90_000),
  });
} catch (e) {
  const czas = e instanceof Error && e.name === "TimeoutError";
  console.error(
    czas
      ? "Serwer nie odpowiedział w 90 sekund. Sprawdź okno z npm run dev — tam będzie błąd."
      : `Serwer nie odpowiada pod ${BAZA}. Uruchom w drugim oknie: npm run dev`,
  );
  process.exit(1);
}

console.log(`Status odpowiedzi: ${res.status}`);
if (res.status >= 300 && res.status < 400) {
  console.error("Dostałem przekierowanie zamiast briefingu — proxy przenosi /api/ na stronę logowania.");
  process.exit(1);
}

const dane = (await res.json().catch(() => null)) as
  | { ok: true; id: number; utworzono: string; tresc: string; braki: string[] }
  | { ok: false; blad: string }
  | null;

if (!dane) {
  console.error("Odpowiedź nie jest JSON-em — zajrzyj do okna z npm run dev.");
  process.exit(1);
}
if (!dane.ok) {
  console.error(`Błąd: ${dane.blad}`);
  process.exit(1);
}

console.log(`Briefing nr ${dane.id}, zapisany ${dane.utworzono}\n`);
console.log(dane.tresc);
