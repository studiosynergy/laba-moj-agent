// Lekcja 9, W3: wysyła testowe zdarzenie na webhook — tak, jak zrobiłby to inny system (sklep, formularz, CRM).
// Uruchamiasz w drugim oknie Terminala (serwer `npm run dev` musi działać):
//   npm run webhook:test
// W3 standard — dwie odmowy (oczekiwane: 401 i 400, bez wpisu w bazie i bez wywołania modelu):
//   npm run webhook:test:bad-secret   (zły sekret)
//   npm run webhook:test:bad-data     (zdarzenie bez pola type)
// Zadanie 9 — powtórka (to samo zdarzenie dwa razy; oczekiwane: jeden wpis, druga odpowiedź „powtórka”):
//   npm run webhook:test:powtorka
// Sekret WEBHOOK_SECRET wczytuje Node z .env.local (--env-file). Skrypt go nie wypisuje.

const ZLY_SEKRET = process.argv.includes("--bad-secret");
const ZLE_DANE = process.argv.includes("--bad-data");
const POWTORKA = process.argv.includes("--powtorka");

const BAZA = (process.env.BAZA_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const ADRES = `${BAZA}/api/webhook`;
const sekret = process.env.WEBHOOK_SECRET;

if (!sekret) {
  console.error("Brak WEBHOOK_SECRET w .env.local. Dopisz go i uruchom ponownie.");
  process.exit(1);
}

// Fikcyjna opinia klienta z materiału kursu.
const zdarzenie: { event_id: string; type?: string; data: Record<string, unknown> } = {
  // Każde uruchomienie to nowe zdarzenie — inaczej webhook uznałby je za powtórkę.
  event_id: `evt-test-${new Date().toISOString().slice(0, 19).replace(/\D/g, "")}`,
  type: "nowa_opinia",
  data: {
    klient: "Irena Sowa",
    ocena: 2,
    tresc: "Kurs był ciekawy, ale kubek pękł po tygodniu i nikt nie odpisał na moją reklamację.",
  },
};
if (ZLE_DANE) delete zdarzenie.type; // zły kształt: brak pola type
const naglowekSekretu = ZLY_SEKRET ? "Bearer zly-sekret-do-testu" : `Bearer ${sekret}`;

const opis = ZLY_SEKRET ? "ze ZŁYM sekretem (oczekiwane 401)" : ZLE_DANE ? "BEZ pola type (oczekiwane 400)" : `(${zdarzenie.type})`;
console.log(`Wysyłam zdarzenie ${zdarzenie.event_id} ${opis} na ${ADRES} …\n`);

const wyslij = () =>
  fetch(ADRES, {
    method: "POST",
    headers: { Authorization: naglowekSekretu, "Content-Type": "application/json" },
    body: JSON.stringify(zdarzenie),
    redirect: "manual",
    signal: AbortSignal.timeout(90_000),
  });

let res: Response;
try {
  res = await wyslij();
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
  | { ok: true; podsumowanie: string; reakcja: string; id: number }
  | { ok: false; blad: string }
  | null;

if (!dane) {
  console.error("Odpowiedź nie jest JSON-em — zajrzyj do okna z npm run dev.");
  process.exit(1);
}

// Testy odmowy: sukces = webhook odmówił z oczekiwanym kodem.
if (ZLY_SEKRET || ZLE_DANE) {
  const oczekiwany = ZLY_SEKRET ? 401 : 400;
  if (!dane.ok) console.log(`Komunikat: ${dane.blad}`);
  if (res.status === oczekiwany) {
    console.log(`✓ Odmowa zgodnie z oczekiwaniem (${oczekiwany}). Wpis nie powstał, model nie był wywołany.`);
    process.exit(0);
  }
  console.error(`✗ Oczekiwałem ${oczekiwany}, a przyszło ${res.status}. Webhook przepuścił coś, czego nie powinien.`);
  process.exit(1);
}

if (!dane.ok) {
  console.error(`Błąd: ${dane.blad}`);
  process.exit(1);
}

console.log(`${dane.podsumowanie}\n`);
console.log(dane.reakcja);

// Zadanie 9: drugi raz to samo zdarzenie. Sukces = odpowiedź „powtórka” z numerem pierwszego wpisu.
if (POWTORKA) {
  console.log("\nWysyłam to samo zdarzenie drugi raz …\n");
  const start = Date.now();
  const drugi = (await (await wyslij()).json().catch(() => null)) as { ok: boolean; powtorka?: boolean; id?: number; podsumowanie?: string } | null;
  console.log(drugi?.podsumowanie ?? "(brak odpowiedzi)");
  if (drugi?.ok && drugi.powtorka && drugi.id === dane.id) {
    console.log(`✓ Powtórka rozpoznana w ${Date.now() - start} ms: ten sam wiersz ${dane.id}, bez drugiego wpisu i bez modelu.`);
    process.exit(0);
  }
  console.error("✗ Webhook nie rozpoznał powtórki.");
  process.exit(1);
}
