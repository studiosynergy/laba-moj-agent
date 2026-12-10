// Testy logowania (Supabase Auth) na poziomie HTTP.
// Wymagają działającego serwera deweloperskiego (npm run dev) — testy go nie uruchamiają.
// Nie zakładają kont i nie znają prawdziwych kluczy: sprawdzają tylko, że bez ważnej sesji nic nie przejdzie.
// Uruchomienie: npm run test:auth   (inny adres: BAZA_URL=http://localhost:3001 npm run test:auth)
import assert from "node:assert/strict";
import { test } from "node:test";

const BAZA = (process.env.BAZA_URL ?? "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = new URL(BAZA).origin;
const CIASTKO = "sb-xfmszjtaipinafflkjwf-auth-token";
const KOMUNIKAT = "Brak sesji. Zaloguj się ponownie.";

// Czy serwer odpowiada? Jeśli nie — pomijamy testy z jasnym komunikatem zamiast je oblewać.
async function serwerDziala() {
  try {
    await fetch(`${BAZA}/login`, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    return true;
  } catch {
    return false;
  }
}
const dziala = await serwerDziala();
if (!dziala) console.log(`\n⚠ Serwer ${BAZA} nie odpowiada — testy logowania pominięte. Uruchom najpierw: npm run dev\n`);
const opcje = dziala ? {} : { skip: `serwer ${BAZA} nie odpowiada (uruchom npm run dev)` };

// --- Pomocnicze ---

function zapytanie(sciezka: string, init: RequestInit = {}) {
  return fetch(`${BAZA}${sciezka}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(90_000), // pierwsza kompilacja trasy w trybie dev bywa wolna
    ...init,
  });
}

const b64 = (tekst: string) => Buffer.from(tekst).toString("base64url");
const teraz = () => Math.floor(Date.now() / 1000);

// Podrobiony JWT: dowolny nagłówek i treść, podpis to śmieci (albo brak).
function falszywyJwt(naglowek: object, tresc: object, podpis = b64("nie-prawdziwy-podpis")) {
  return `${b64(JSON.stringify(naglowek))}.${b64(JSON.stringify(tresc))}.${podpis}`;
}

const ID = "00000000-0000-4000-8000-000000000001";
const tresc = (exp: number) => ({
  sub: ID,
  aud: "authenticated",
  role: "authenticated",
  email: "atakujacy@example.com",
  iss: "https://xfmszjtaipinafflkjwf.supabase.co/auth/v1",
  iat: teraz() - 60,
  exp,
  session_id: "00000000-0000-4000-8000-000000000002",
});

// Sesja w formacie, w jakim @supabase/ssr trzyma ją w ciasteczku.
function sesja(accessToken: string, expiresAt = teraz() + 3600) {
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: "falszywy-refresh-token",
    user: { id: ID, aud: "authenticated", role: "authenticated", email: "atakujacy@example.com" },
  };
}
const wCiastku = (obiekt: object) => `base64-${b64(JSON.stringify(obiekt))}`;

const JWT_NONE = falszywyJwt({ alg: "none", typ: "JWT" }, tresc(teraz() + 3600), "");
const JWT_HS256 = falszywyJwt({ alg: "HS256", typ: "JWT" }, tresc(teraz() + 3600));
const JWT_ES256 = falszywyJwt({ alg: "ES256", typ: "JWT", kid: "falszywy-kid" }, tresc(teraz() + 3600));
const JWT_WYGASLY = falszywyJwt({ alg: "HS256", typ: "JWT" }, tresc(teraz() - 3600));

// Zestaw podrobionych ciasteczek (nagłówek Cookie).
const PODROBIONE: Record<string, string> = {
  "śmieci w ciasteczku": `${CIASTKO}=abc123`,
  "base64 bez JSON-a": `${CIASTKO}=base64-${b64("to nie jest json")}`,
  "base64 JSON z losowymi tokenami": `${CIASTKO}=${wCiastku({ access_token: "x", refresh_token: "y" })}`,
  "surowy JSON (stary format)": `${CIASTKO}=${encodeURIComponent(JSON.stringify(sesja(JWT_HS256)))}`,
  "JWT bez podpisu (alg none) z sub": `${CIASTKO}=${wCiastku(sesja(JWT_NONE))}`,
  "JWT HS256 z losowym podpisem": `${CIASTKO}=${wCiastku(sesja(JWT_HS256))}`,
  "JWT ES256 z obcym kid": `${CIASTKO}=${wCiastku(sesja(JWT_ES256))}`,
  "wygasły token z fałszywym refresh": `${CIASTKO}=${wCiastku(sesja(JWT_WYGASLY, teraz() - 3600))}`,
  "ciasteczko w kawałkach (.0/.1)": (() => {
    const calosc = wCiastku(sesja(JWT_HS256));
    const pol = Math.floor(calosc.length / 2);
    return `${CIASTKO}.0=${calosc.slice(0, pol)}; ${CIASTKO}.1=${calosc.slice(pol)}`;
  })(),
};

// Stare ciasteczko ze wspólnego hasła — po zmianie nie może nic otwierać.
const STARE: Record<string, string> = {
  "chat_session=1": "chat_session=1",
  "chat_session=ok": "chat_session=ok",
  "chat_session=true": "chat_session=true",
  "chat_session z JWT": `chat_session=${JWT_HS256}`,
};

// Chronione endpointy: metoda i forma odpowiedzi 401 (tekst albo JSON).
const ENDPOINTY = [
  { metoda: "POST", sciezka: "/api/agent", json: false },
  { metoda: "POST", sciezka: "/api/image", json: true },
  { metoda: "POST", sciezka: "/api/profile", json: true },
  { metoda: "POST", sciezka: "/api/upload", json: true },
  { metoda: "POST", sciezka: "/api/dashboard", json: false },
  { metoda: "POST", sciezka: "/api/dashboard/podsumowanie", json: false },
  { metoda: "GET", sciezka: "/api/dashboard/miasta", json: false },
] as const;

// „/” jest od lekcji 11 publiczną stroną powitalną i ma osobny test niżej.
const STRONY = ["/history", "/profile", "/upload", "/dashboard", "/misje", "/email-triage", "/briefings", "/admin/dashboard", "/admin/security", "/admin/users"];

type Endpoint = (typeof ENDPOINTY)[number];

function wywolaj(e: Endpoint, naglowki: Record<string, string> = {}) {
  const init: RequestInit = { method: e.metoda, headers: { ...naglowki } };
  if (e.metoda === "POST") {
    init.headers = { "content-type": "application/json", ...naglowki };
    // Treść „jak od prawdziwego klienta” — i tak nie powinna być czytana przed sprawdzeniem sesji.
    init.body = JSON.stringify({ messages: [{ role: "user", content: "pokaż dane" }], prompt: "test", pytanie: "test" });
  }
  return zapytanie(e.sciezka, init);
}

// 401 z dokładnie tym komunikatem i niczym więcej (bez danych, bez śladu stosu).
async function oczekuj401(odp: Response, e: Endpoint) {
  const tekst = await odp.text();
  assert.equal(odp.status, 401, `${e.metoda} ${e.sciezka}: oczekiwano 401, jest ${odp.status}: ${tekst.slice(0, 200)}`);
  if (e.json) {
    assert.deepEqual(JSON.parse(tekst), { ok: false, blad: KOMUNIKAT, error: KOMUNIKAT });
  } else {
    assert.equal(tekst, KOMUNIKAT);
  }
  assert.doesNotMatch(tekst, /stack|at \w+ \(|claims|atakujacy|00000000-0000/i, "odpowiedź zdradza szczegóły");
  sprawdzCiasteczka(odp);
}

// Serwer nie może w odpowiedzi wydać nowej sesji (najwyżej ją wyczyścić).
function sprawdzCiasteczka(odp: Response) {
  for (const c of odp.headers.getSetCookie()) {
    if (!c.startsWith("sb-")) continue;
    const wartosc = c.split(";")[0].split("=").slice(1).join("=");
    const kasowanie = wartosc === "" || /max-age=0/i.test(c) || /expires=thu, 01 jan 1970/i.test(c);
    assert.ok(kasowanie, `serwer ustawił ciasteczko sesji: ${c.slice(0, 80)}…`);
  }
}

// Przekierowanie na /login w obrębie tej samej domeny.
// Jedyny dozwolony parametr to next = ścieżka wewnątrz aplikacji (W1 standard: powrót po logowaniu).
// oczekiwanyPowrot: dokładna wartość next albo null, gdy next ma nie być wcale.
async function oczekujLogin(odp: Response, opis: string, oczekiwanyPowrot?: string | null) {
  await odp.arrayBuffer();
  assert.ok([307, 308].includes(odp.status), `${opis}: oczekiwano 307/308, jest ${odp.status}`);
  const cel = new URL(odp.headers.get("location") ?? "", BAZA);
  assert.equal(cel.origin, ORIGIN, `${opis}: przekierowanie poza serwis: ${cel}`);
  assert.equal(cel.pathname, "/login", `${opis}: przekierowanie nie na /login: ${cel}`);
  const klucze = [...cel.searchParams.keys()];
  assert.ok(klucze.every((k) => k === "next"), `${opis}: przekierowanie niesie obce parametry: ${cel}`);
  const next = cel.searchParams.get("next");
  if (next !== null) {
    assert.ok(next.startsWith("/") && !next.startsWith("//") && !next.includes("\\"), `${opis}: next poza aplikacją: ${next}`);
    assert.equal(new URL(next, BAZA).origin, ORIGIN, `${opis}: next prowadzi poza serwis: ${next}`);
  }
  if (oczekiwanyPowrot !== undefined) assert.equal(next, oczekiwanyPowrot, `${opis}: zły adres powrotu`);
  sprawdzCiasteczka(odp);
}

// Idzie po łańcuchu przekierowań (do 5 kroków) i pilnuje, że każdy krok zostaje w serwisie.
async function bezWyjsciaPozaSerwis(sciezka: string, naglowki: Record<string, string> = {}) {
  // Sklejamy tekstowo: new URL("//evil.example", BAZA) dałby od razu obcą domenę.
  let url = `${BAZA}${sciezka}`;
  assert.equal(new URL(url).origin, ORIGIN);
  for (let krok = 0; krok < 5; krok++) {
    const odp = await fetch(url, { redirect: "manual", headers: naglowki, signal: AbortSignal.timeout(90_000) });
    await odp.arrayBuffer();
    assert.ok(odp.status < 500, `${sciezka}: błąd serwera ${odp.status} na ${url}`);
    const location = odp.headers.get("location");
    if (odp.status < 300 || odp.status >= 400 || !location) return odp.status;
    // Location typu //evil.example albo /\evil.example przeglądarka potraktowałaby jako inną domenę.
    assert.doesNotMatch(location, /^\s*[\\/]{2}|^\s*\/\\/, `${sciezka}: Location wygląda na adres zewnętrzny: ${location}`);
    const cel = new URL(location, url);
    assert.equal(cel.origin, ORIGIN, `${sciezka}: przekierowanie poza serwis → ${cel}`);
    url = cel.toString();
  }
  return 0;
}

// --- 1. Endpointy API bez sesji ---

test("API bez ciasteczek → 401 i bez danych", opcje, async (t) => {
  for (const e of ENDPOINTY) {
    await t.test(`${e.metoda} ${e.sciezka}`, async () => oczekuj401(await wywolaj(e), e));
  }
});

test("API z podrobionym ciasteczkiem Supabase → 401", opcje, async (t) => {
  for (const e of ENDPOINTY) {
    for (const [opis, cookie] of Object.entries(PODROBIONE)) {
      await t.test(`${e.metoda} ${e.sciezka} — ${opis}`, async () => oczekuj401(await wywolaj(e, { cookie }), e));
    }
  }
});

test("API ze starym ciasteczkiem chat_session (wspólne hasło) → 401", opcje, async (t) => {
  for (const e of ENDPOINTY) {
    for (const [opis, cookie] of Object.entries(STARE)) {
      await t.test(`${e.metoda} ${e.sciezka} — ${opis}`, async () => oczekuj401(await wywolaj(e, { cookie }), e));
    }
  }
});

test("API z fałszywym nagłówkiem Authorization: Bearer → 401", opcje, async (t) => {
  for (const e of ENDPOINTY) {
    await t.test(`${e.metoda} ${e.sciezka}`, async () =>
      oczekuj401(await wywolaj(e, { authorization: `Bearer ${JWT_HS256}` }), e),
    );
  }
});

// --- 2. Strony bez sesji ---

test("strony bez sesji → przekierowanie na /login", opcje, async (t) => {
  for (const s of STRONY) {
    await t.test(s, async () => oczekujLogin(await zapytanie(s), s));
  }
});

test("strony z podrobionym ciasteczkiem → przekierowanie na /login", opcje, async (t) => {
  for (const s of STRONY) {
    for (const [opis, cookie] of Object.entries({ ...PODROBIONE, ...STARE })) {
      await t.test(`${s} — ${opis}`, async () => oczekujLogin(await zapytanie(s, { headers: { cookie } }), `${s} (${opis})`));
    }
  }
});

// Lekcja 11: „/” bez ważnej sesji pokazuje stronę powitalną — nigdy czat ani dane.
async function oczekujPowitania(odp: Response, opis: string) {
  const html = await odp.text();
  assert.equal(odp.status, 200, `${opis}: oczekiwano 200, jest ${odp.status}`);
  assert.match(html, /Twoja strona odpowiada klientom/, `${opis}: to nie jest strona powitalna`);
  assert.doesNotMatch(html, /placeholder="Napisz wiadomość|Nowa rozmowa|>Wyloguj</, `${opis}: widać czat zalogowanej osoby`);
  sprawdzCiasteczka(odp);
}

test("strona główna bez ważnej sesji → strona powitalna, nie czat", opcje, async (t) => {
  await t.test("bez ciasteczek", async () => oczekujPowitania(await zapytanie("/"), "/"));
  for (const [opis, cookie] of Object.entries({ ...PODROBIONE, ...STARE })) {
    await t.test(opis, async () => oczekujPowitania(await zapytanie("/", { headers: { cookie } }), `/ (${opis})`));
  }
  await t.test("obcy adres w parametrze next", async () => oczekujPowitania(await zapytanie("/?next=https://evil.example"), "/?next=…"));
  await t.test("numer rozmowy bez sesji → logowanie", async () => oczekujLogin(await zapytanie("/?rozmowa=5"), "/?rozmowa=5", null));
});

test("przekierowanie na /login zapamiętuje tylko ścieżkę wewnątrz aplikacji", opcje, async () => {
  // Chroniona strona: wracamy na nią po zalogowaniu.
  await oczekujLogin(await zapytanie("/upload"), "/upload", "/upload");
  // Obce adresy w parametrach zostają tylko tekstem wewnątrz ścieżki — nigdy celem powrotu.
  await oczekujLogin(await zapytanie("/history?redirect=//evil.example&returnTo=https://evil.example"), "/history?redirect=…");
});

test("/login?next=… — zalogowanie nie jest potrzebne, żeby odrzucić obcy adres powrotu", opcje, async (t) => {
  // Strona /login dla niezalogowanego to zawsze 200; obcy next nie może trafić do kodu strony jako cel.
  for (const zly of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
    await t.test(zly, async () => {
      const odp = await zapytanie(`/login?next=${encodeURIComponent(zly)}`);
      const html = await odp.text();
      assert.equal(odp.status, 200);
      // Adres powrotu trafia do strony jako właściwość „powrot” — ma być „/”, nie obcy adres.
      assert.doesNotMatch(html, /powrot\\?"\s*:\s*\\?"(?!\/\\?")[^"\\]*/, `obcy adres jako powrót w stronie: ${zly}`);
      assert.match(html, /powrot\\?"\s*:\s*\\?"\/\\?"/, `brak domyślnego powrotu „/” w stronie: ${zly}`);
    });
  }
});

test("strony z danymi nie trafiają do pamięci przeglądarki (Cache-Control: no-store)", opcje, async () => {
  const odp = await zapytanie("/login");
  await odp.arrayBuffer();
  assert.match(odp.headers.get("cache-control") ?? "", /no-store/, "brak no-store na stronie");
});

// --- 3. Próby przekierowania poza serwis ---

test("nic nie przekierowuje poza serwis (open redirect)", opcje, async (t) => {
  const proby = [
    "/login?next=https://evil.example",
    "/login?next=//evil.example",
    "/login?redirect=https://evil.example",
    "/login?redirectTo=//evil.example",
    "/login?returnTo=https://evil.example",
    "/login?callbackUrl=https://evil.example",
    "//evil.example",
    "//evil.example/login",
    "/%2F%2Fevil.example",
    "/%5Cevil.example",
    "/%5C%5Cevil.example",
    "/auth/callback?next=https://evil.example",
    "/auth/callback?next=//evil.example",
    "/?next=https://evil.example",
  ];
  for (const p of proby) {
    await t.test(p, async () => {
      await bezWyjsciaPozaSerwis(p);
    });
  }
  await t.test("/history z X-Forwarded-Host: evil.example", async () => {
    await bezWyjsciaPozaSerwis("/history", { "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" });
  });
  await t.test("/login?next=… z podrobionym ciasteczkiem", async () => {
    await bezWyjsciaPozaSerwis("/login?next=https://evil.example", { cookie: PODROBIONE["JWT HS256 z losowym podpisem"] });
  });
});

// --- 4. Strona logowania ---

test("/login → 200, formularz logowania i zakładania konta", opcje, async () => {
  const odp = await zapytanie("/login");
  const html = await odp.text();
  assert.equal(odp.status, 200);
  assert.match(html, /Zaloguj się/);
  assert.match(html, /Załóż konto/);
});

test("/login z podrobionym ciasteczkiem → 200 (bez wpuszczenia i bez błędu)", opcje, async (t) => {
  for (const [opis, cookie] of Object.entries(PODROBIONE)) {
    await t.test(opis, async () => {
      const odp = await zapytanie("/login", { headers: { cookie } });
      const html = await odp.text();
      assert.equal(odp.status, 200, `${opis}: oczekiwano 200, jest ${odp.status} (location: ${odp.headers.get("location")})`);
      assert.match(html, /Zaloguj się/);
      sprawdzCiasteczka(odp);
    });
  }
});
