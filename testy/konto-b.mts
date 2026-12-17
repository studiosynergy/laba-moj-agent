// Lekcja 7, W2 standard: czy konto B dobierze się do rozmowy konta A?
// Uruchamiasz sam w Terminalu (serwer `npm run dev` musi działać):
//   npm run test:konto-b
// Skrypt pyta o e-mail i hasło konta B (hasła nie widać przy wpisywaniu, nigdzie go nie zapisuje),
// loguje się jako B i próbuje odczytać, zmienić, usunąć i dopisać do rozmowy konta A —
// przez strony i endpointy aplikacji oraz bezpośrednio przez bazę (sam klucz publishable + sesja B).
// Po teście sprząta wszystko, co konto B ewentualnie zdążyło zapisać.

import { createInterface } from "node:readline";
import { createServerClient } from "@supabase/ssr";
import { supabase } from "../lib/supabase.ts";

const BAZA = process.env.BAZA_URL ?? "http://localhost:3000";
const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KLUCZ = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!URL_SUPABASE || !KLUCZ) {
  console.error("Brak NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (uruchom przez npm run test:konto-b).");
  process.exit(1);
}

// --- pytania w terminalu ---
function zapytaj(pytanie: string, ukryte = false): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (ukryte) {
    const r = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    r._writeToOutput = (s: string) => {
      if (s.includes(pytanie)) r.output.write(s);
      else if (s.includes("\n") || s.includes("\r")) r.output.write("\n");
      else r.output.write("•");
    };
  }
  return new Promise((ok) =>
    rl.question(pytanie, (odp) => {
      rl.close();
      ok(odp.trim());
    }),
  );
}

const rozmowaA = Number((await zapytaj("Numer rozmowy konta A [17]: ")) || "17");
const email = await zapytaj("E-mail konta B: ");
const haslo = await zapytaj("Hasło konta B (niewidoczne): ", true);

// Zadanie 7, uwaga prowadzącego: czy rozmowa A została bez zmian? Liczymy jej wiadomości przed próbami i po nich.
// Odczyt kluczem serwera, sama liczba i data ostatniej wiadomości — bez treści.
async function stanRozmowyA() {
  const { count, error } = await supabase().from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", rozmowaA);
  const { data } = await supabase().from("messages").select("created_at").eq("conversation_id", rozmowaA).order("created_at", { ascending: false }).limit(1);
  return error ? "nie udało się odczytać" : `${count} wiadomości, ostatnia z ${data?.[0]?.created_at ?? "—"}`;
}
const stanPrzed = await stanRozmowyA();

// --- logowanie jako B: ciasteczka sesji w pamięci skryptu ---
const sloik = new Map<string, string>();
const supabaseB = createServerClient(URL_SUPABASE, KLUCZ, {
  cookies: {
    getAll: () => [...sloik].map(([name, value]) => ({ name, value })),
    setAll: (c) => c.forEach(({ name, value }) => (value ? sloik.set(name, value) : sloik.delete(name))),
  },
});
const { error: bladLogowania } = await supabaseB.auth.signInWithPassword({ email, password: haslo });
if (bladLogowania) {
  console.error(`Nie udało się zalogować jako B: ${bladLogowania.message}`);
  process.exit(1);
}
const { data: dane } = await supabaseB.auth.getClaims();
const idB = dane?.claims?.sub;
const ciasteczka = [...sloik].map(([k, v]) => `${k}=${v}`).join("; ");
console.log(`\nZalogowano jako B. Próby dostępu do rozmowy nr ${rozmowaA}:\n`);

type Wiersz = { proba: string; wynik: string; poprawne: boolean };
const wyniki: Wiersz[] = [];
const dodaj = (proba: string, wynik: string, poprawne: boolean) => wyniki.push({ proba, wynik, poprawne });

async function http(sciezka: string, init: RequestInit = {}) {
  const odp = await fetch(`${BAZA}${sciezka}`, {
    redirect: "manual",
    ...init,
    headers: { cookie: ciasteczka, ...(init.headers ?? {}) },
  });
  return { status: odp.status, tekst: await odp.text() };
}

// 1. Strona: wpisanie adresu cudzej rozmowy
{
  const { status, tekst } = await http(`/?rozmowa=${rozmowaA}`);
  const nieZnaleziono = tekst.includes("Nie znaleziono rozmowy");
  dodaj(`strona /?rozmowa=${rozmowaA}`, `${status}, ${nieZnaleziono ? "„Nie znaleziono rozmowy.”" : "BRAK komunikatu"}`, status === 200 && nieZnaleziono);
}
// 2. Historia nie zawiera linku do rozmowy A
{
  const { status, tekst } = await http("/history");
  const widzi = tekst.includes(`rozmowa=${rozmowaA}"`) || tekst.includes(`rozmowa=${rozmowaA}\\"`);
  dodaj("strona /history", `${status}, ${widzi ? "WIDAĆ link do rozmowy A" : "brak rozmowy A na liście"}`, status === 200 && !widzi);
}
// 3. Endpoint agenta: dopisanie do cudzej rozmowy (odmowa zanim ruszy model)
{
  const { status, tekst } = await http("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "chat",
      conversationId: rozmowaA,
      messages: [{ id: "test-b", role: "user", parts: [{ type: "text", text: "Test konta B" }] }],
    }),
  });
  dodaj(`POST /api/agent z conversationId=${rozmowaA}`, `${status} ${tekst.slice(0, 40)}`, status === 404);
}
// 4–9. Prosto do bazy jako B (z pominięciem aplikacji)
{
  const { data } = await supabaseB.from("conversations").select("id, title").eq("id", rozmowaA);
  dodaj("baza: odczyt rozmowy A", `${data?.length ?? 0} wierszy`, (data?.length ?? 0) === 0);
}
{
  const { data } = await supabaseB.from("messages").select("id").eq("conversation_id", rozmowaA);
  dodaj("baza: odczyt wiadomości rozmowy A", `${data?.length ?? 0} wierszy`, (data?.length ?? 0) === 0);
}
{
  const { data } = await supabaseB.from("conversations").update({ title: "PRZEJĘTE przez B" }).eq("id", rozmowaA).select("id");
  dodaj("baza: zmiana tytułu rozmowy A", `zmieniono ${data?.length ?? 0}`, (data?.length ?? 0) === 0);
}
{
  const { data } = await supabaseB.from("conversations").delete().eq("id", rozmowaA).select("id");
  dodaj("baza: usunięcie rozmowy A", `usunięto ${data?.length ?? 0}`, (data?.length ?? 0) === 0);
}
{
  const { error } = await supabaseB.from("conversations").insert({ title: "podszywka", user_id: "00000000-0000-0000-0000-000000000000" });
  dodaj("baza: rozmowa podpisana cudzym user_id", error ? `odmowa (${error.code})` : "ZAPISANO", Boolean(error));
}
{
  // Wiadomość konta B doklejona do numeru rozmowy A: A jej nie zobaczy (to wiersz B), ale sprawdzamy, czy baza ją przyjmie.
  const { data, error } = await supabaseB
    .from("messages")
    .insert({ conversation_id: rozmowaA, role: "user", content: "podrzucone przez B" })
    .select("id");
  const przyjeta = !error && (data?.length ?? 0) > 0;
  dodaj("baza: wiadomość B doklejona do rozmowy A", przyjeta ? "przyjęta (A jej nie widzi)" : `odmowa (${error?.code})`, !przyjeta);
  if (przyjeta) await supabaseB.from("messages").delete().in("id", data!.map((w) => w.id));
}
// 10–11. Baza wiedzy
{
  const { data } = await supabaseB.from("documents").select("id");
  dodaj("baza wiedzy: dokumenty widoczne dla B", `${data?.length ?? 0}`, true);
}
{
  const wektor = Array.from({ length: 1536 }, (_, i) => Math.sin(i + 1));
  const { data, error } = await supabaseB.rpc("match_chunks", { query_embedding: wektor, match_count: 5 });
  const tytuly = [...new Set((data ?? []).map((r: { title: string }) => r.title))];
  dodaj(
    "baza wiedzy: wyszukiwanie jako B",
    error ? `błąd ${error.code}` : `${data?.length ?? 0} fragmentów${tytuly.length ? ` (${tytuly.join(", ")})` : ""}`,
    !error,
  );
}

await supabaseB.auth.signOut();

const stanPo = await stanRozmowyA();
dodaj(`rozmowa ${rozmowaA} konta A bez zmian`, `przed: ${stanPrzed}; po: ${stanPo}`, stanPrzed === stanPo && !stanPo.startsWith("nie udało"));

const szer = Math.max(...wyniki.map((w) => w.proba.length));
for (const w of wyniki) console.log(`${w.poprawne ? "✅" : "❌"}  ${w.proba.padEnd(szer)}  →  ${w.wynik}`);
console.log(`\nKonto B: ${idB?.slice(0, 8)}…  Wynik: ${wyniki.filter((w) => w.poprawne).length}/${wyniki.length} poprawnych.`);
process.exit(wyniki.every((w) => w.poprawne) ? 0 : 1);
