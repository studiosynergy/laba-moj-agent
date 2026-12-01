// Lekcja 9, W1: ręczne wywołanie porannego briefingu — tak, jak zrobi to Vercel Cron.
// Uruchamiasz w drugim oknie Terminala (serwer `npm run dev` musi działać):
//   npm run briefing:test
// W2: to samo na opublikowanej aplikacji (adres z APP_URL w .env.local, CRON_SECRET jak na Vercel):
//   npm run briefing:prod
// Sekret CRON_SECRET wczytuje Node z .env.local (--env-file). Skrypt go nie wypisuje.

const PROD = process.argv.includes("--prod");
if (PROD && !process.env.APP_URL) {
  console.error("Brak APP_URL w .env.local. Dopisz linię APP_URL=https://laba-moj-agent.vercel.app i uruchom ponownie.");
  process.exit(1);
}
const BAZA = (PROD ? process.env.APP_URL! : (process.env.BAZA_URL ?? "http://localhost:3000")).replace(/\/+$/, "");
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
      : PROD
        ? `Aplikacja nie odpowiada pod ${BAZA}. Sprawdź adres APP_URL i czy publikacja na Vercel jest Ready.`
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
  | { ok: true; podsumowanie: string; id: number; status: string; utworzono: string; tresc: string; braki: string[]; powtorka?: boolean }
  | { ok: false; podsumowanie?: string; blad: string; id?: number | null }
  | null;

if (!dane) {
  console.error("Odpowiedź nie jest JSON-em — zajrzyj do okna z npm run dev.");
  process.exit(1);
}
if (!dane.ok) {
  console.error(`Błąd: ${dane.blad}`);
  if (dane.id) console.error(`Ślad zapisany w bazie: wiersz nr ${dane.id}, status „błąd”.`);
  process.exit(1);
}

console.log(`${dane.podsumowanie}\n`);
if (dane.powtorka) process.exit(0); // drugi cron tego samego dnia — treść już jest w bazie
console.log(dane.tresc);
