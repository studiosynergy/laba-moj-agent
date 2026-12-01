// Lekcja 9, W3: wysyła testowe zdarzenie na webhook — tak, jak zrobiłby to inny system (sklep, formularz, CRM).
// Uruchamiasz w drugim oknie Terminala (serwer `npm run dev` musi działać):
//   npm run webhook:test
// Sekret WEBHOOK_SECRET wczytuje Node z .env.local (--env-file). Skrypt go nie wypisuje.

const BAZA = (process.env.BAZA_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ADRES = `${BAZA}/api/webhook`;
const sekret = process.env.WEBHOOK_SECRET;

if (!sekret) {
  console.error("Brak WEBHOOK_SECRET w .env.local. Dopisz go i uruchom ponownie.");
  process.exit(1);
}

// Fikcyjna opinia klienta z materiału kursu.
const zdarzenie = {
  event_id: "evt-101",
  type: "nowa_opinia",
  data: {
    klient: "Irena Sowa",
    ocena: 2,
    tresc: "Kurs był ciekawy, ale kubek pękł po tygodniu i nikt nie odpisał na moją reklamację.",
  },
};

console.log(`Wysyłam zdarzenie ${zdarzenie.event_id} (${zdarzenie.type}) na ${ADRES} …\n`);

let res: Response;
try {
  res = await fetch(ADRES, {
    method: "POST",
    headers: { Authorization: `Bearer ${sekret}`, "Content-Type": "application/json" },
    body: JSON.stringify(zdarzenie),
    redirect: "manual",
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
  console.error("Dostałem przekierowanie zamiast odpowiedzi — proxy przenosi /api/ na stronę logowania.");
  process.exit(1);
}

const dane = (await res.json().catch(() => null)) as
  | { ok: true; podsumowanie: string; reakcja: string }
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

console.log(`${dane.podsumowanie}\n`);
console.log(dane.reakcja);
