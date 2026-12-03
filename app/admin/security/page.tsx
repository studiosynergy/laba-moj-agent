import { redirect } from "next/navigation";
import Link from "next/link";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { limitDzienny, limitGodzinowy, poczatekDniaWPolsce } from "@/lib/limity";
import { czyAdmin } from "@/lib/ochrona";
import { supabase } from "@/lib/supabase";
import { zapiszZdarzenie } from "@/lib/zdarzenia";

// Lekcja 10, W3: panel bezpieczeństwa — logi, alerty i top użytkowników według tokenów.
// Kolejność ma znaczenie:
// 1) zalogowana osoba (bez sesji → /login, baza nietknięta),
// 2) e-mail z ADMIN_EMAILS (inaczej „Brak dostępu” i wpis w rejestrze, danych nie czytamy),
// 3) dopiero potem serwer czyta security_events i api_usage kluczem secret (wyjątek z AGENTS.md).
export const dynamic = "force-dynamic";

type Zdarzenie = { id: number; created_at: string; user_email: string | null; kind: string; reason: string };
type Uzycie = { user_id: string; user_email: string | null; input_tokens: number; output_tokens: number };

const STRONA = 1000;

function czasPolski(iso: string) {
  return new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "medium" });
}

const liczba = (n: number) => n.toLocaleString("pl-PL");

export default async function SecurityPage() {
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) redirect("/login?next=/admin/security");

  if (!czyAdmin(uzytkownik.email)) {
    await zapiszZdarzenie(uzytkownik, "brak dostępu", "strona /admin/security bez uprawnień administratora");
    return (
      <main className="chat historia">
        <header className="topbar">
          <div className="marka">
            <span className="plakietka-asystent">Agent AI</span>
            <h1>Bezpieczeństwo</h1>
          </div>
          <div className="akcje">
            <Link href="/" className="link">
              ← Czat
            </Link>
          </div>
        </header>
        <p className="error">Brak dostępu. Ten panel widzi tylko administrator.</p>
      </main>
    );
  }

  const db = supabase();
  const odPolnocy = poczatekDniaWPolsce();
  const bledy: string[] = [];

  // 1. Logi: 50 ostatnich zdarzeń.
  const { data: logiDane, error: bladLogow } = await db
    .from("security_events")
    .select("id, created_at, user_email, kind, reason")
    .order("created_at", { ascending: false })
    .limit(50);
  if (bladLogow) bledy.push("Nie udało się wczytać zdarzeń.");
  const logi = (logiDane ?? []) as Zdarzenie[];

  // 2. Alerty: kto dziś przekroczył limit (wpisy limitów są najwyżej raz na 10 minut na osobę i rodzaj).
  const { data: alertyDane, error: bladAlertow } = await db
    .from("security_events")
    .select("id, created_at, user_email, kind, reason")
    .in("kind", ["limit godzinowy", "limit dzienny"])
    .gte("created_at", odPolnocy.toISOString())
    .order("created_at", { ascending: false })
    .limit(500);
  if (bladAlertow) bledy.push("Nie udało się wczytać alertów.");
  const alerty = new Map<string, { email: string; rodzaje: Set<string>; ile: number; ostatnio: string }>();
  for (const z of (alertyDane ?? []) as Zdarzenie[]) {
    const email = z.user_email ?? "(brak e-maila)";
    const wpis = alerty.get(email) ?? { email, rodzaje: new Set<string>(), ile: 0, ostatnio: z.created_at };
    wpis.rodzaje.add(z.kind);
    wpis.ile += 1;
    alerty.set(email, wpis);
  }

  // 3. Top użytkowników według tokenów zużytych dziś (od północy czasu polskiego).
  const top = new Map<string, { email: string; tokeny: number; wywolania: number }>();
  for (let start = 0; ; start += STRONA) {
    const { data, error } = await db
      .from("api_usage")
      .select("user_id, user_email, input_tokens, output_tokens")
      .gte("created_at", odPolnocy.toISOString())
      .order("id", { ascending: true })
      .range(start, start + STRONA - 1);
    if (error) {
      bledy.push("Nie udało się wczytać zużycia tokenów.");
      break;
    }
    for (const w of data as Uzycie[]) {
      const wpis = top.get(w.user_id) ?? { email: w.user_email ?? "(brak e-maila)", tokeny: 0, wywolania: 0 };
      wpis.tokeny += (w.input_tokens ?? 0) + (w.output_tokens ?? 0);
      wpis.wywolania += 1;
      top.set(w.user_id, wpis);
    }
    if (data.length < STRONA) break;
  }
  const ranking = [...top.values()].sort((a, b) => b.tokeny - a.tokeny).slice(0, 10);

  return (
    <main className="chat historia panel-bezpieczenstwa">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Bezpieczeństwo</h1>
          <p className="podtytul">
            Limity: {limitGodzinowy()} wywołań na godzinę i {liczba(limitDzienny())} tokenów dziennie na osobę. Dzień liczony od{" "}
            {czasPolski(odPolnocy.toISOString())} (północ czasu polskiego).
          </p>
        </div>
        <div className="akcje">
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>

      {bledy.map((b) => (
        <p key={b} className="error">
          {b}
        </p>
      ))}

      <section>
        <h2>Alerty: dziś przekroczony limit</h2>
        {alerty.size === 0 ? (
          <p className="empty">Dziś nikt nie przekroczył limitu.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Konto</th>
                <th>Limit</th>
                <th>Wpisów</th>
                <th>Ostatnio</th>
              </tr>
            </thead>
            <tbody>
              {[...alerty.values()].map((a) => (
                <tr key={a.email}>
                  <td>{a.email}</td>
                  <td>{[...a.rodzaje].join(", ")}</td>
                  <td>{a.ile}</td>
                  <td>{czasPolski(a.ostatnio)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Top użytkowników: tokeny dziś</h2>
        {ranking.length === 0 ? (
          <p className="empty">Dziś nikt jeszcze nie korzystał z modelu.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Konto</th>
                <th>Tokeny</th>
                <th>Wywołania</th>
                <th>Z limitu dziennego</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r) => (
                <tr key={r.email}>
                  <td>{r.email}</td>
                  <td>{liczba(r.tokeny)}</td>
                  <td>{r.wywolania}</td>
                  <td>{Math.round((r.tokeny / limitDzienny()) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Logi: 50 ostatnich zdarzeń</h2>
        {logi.length === 0 ? (
          <p className="empty">Nie ma jeszcze żadnych zdarzeń.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Czas</th>
                <th>Konto</th>
                <th>Rodzaj</th>
                <th>Powód</th>
              </tr>
            </thead>
            <tbody>
              {logi.map((z) => (
                <tr key={z.id}>
                  <td>{czasPolski(z.created_at)}</td>
                  <td>{z.user_email ?? "—"}</td>
                  <td>{z.kind}</td>
                  <td>{z.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
