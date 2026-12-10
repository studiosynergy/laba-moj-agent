// Zadanie 10: czy limity naprawdę odmawiają? Sprawdza prawdziwą funkcję z lib/limity.ts na koncie administratora.
//   npm run test:limity
// Progi obniżamy tylko na czas tego skryptu. Próba w granicach limitu zostawia jeden wiersz w api_usage (0 tokenów),
// a odmowy trafiają do security_events — tak jak w aplikacji, więc widać je w panelu /admin/security.

import { limitDzienny, limitGodzinowy, poczatekDniaWPolsce, sprawdzLimit, tokenyOd } from "../lib/limity.ts";
import { supabase } from "../lib/supabase.ts";

const email = (process.env.ADMIN_EMAILS ?? "").split(",")[0].trim().toLowerCase();
const { data, error } = await supabase().auth.admin.listUsers();
const konto = data?.users.find((u) => u.email?.toLowerCase() === email);
if (error || !konto) {
  console.error("Nie znalazłem konta administratora (ADMIN_EMAILS).");
  process.exit(1);
}
const uzytkownik = { id: konto.id, email: konto.email ?? null, imie: null, avatar: null };
const dzisiaj = await tokenyOd(supabase(), konto.id, poczatekDniaWPolsce());

async function proba(opis: string, godzinowy: string | undefined, dzienny: string | undefined, oczekiwany: number | "ok") {
  for (const [nazwa, wartosc] of [["RATE_LIMIT_PER_HOUR", godzinowy], ["DAILY_TOKEN_LIMIT", dzienny]] as const) {
    if (wartosc === undefined) delete process.env[nazwa];
    else process.env[nazwa] = wartosc;
  }
  const w = await sprawdzLimit(uzytkownik, "czat");
  const dobrze = oczekiwany === "ok" ? w.ok : !w.ok && w.status === oczekiwany;
  console.log(`${dobrze ? "✅" : "❌"} ${opis} (${limitGodzinowy()}/h, ${limitDzienny()} tokenów/dzień) → ${w.ok ? "przyjęte" : `${w.status}: ${w.komunikat}`}`);
  return dobrze;
}

console.log(`Tokeny zużyte dziś: ${dzisiaj}\n`);
const wyniki = [
  await proba("w granicach obu limitów", "1000", "100000000", "ok"),
  await proba("limit godzinowy przekroczony", "1", "100000000", 429),
  dzisiaj >= 10_000
    ? await proba("limit dzienny 10 000 (domyślny z kodu) przekroczony", "1000", undefined, 429)
    : await proba("limit dzienny przekroczony (dziś za mało tokenów na 10 000, próg 1)", "1000", "1", dzisiaj >= 1 ? 429 : "ok"),
];
process.exit(wyniki.every(Boolean) ? 0 : 1);
