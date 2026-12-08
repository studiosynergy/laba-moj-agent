import { redirect } from "next/navigation";
import Link from "next/link";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { czasBriefingu } from "@/lib/briefing";
import { supabase } from "@/lib/supabase";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 9, W3: historia tego, co agent zrobił sam (cron, webhook, wywołania ręczne).
// Briefingi są wspólne dla wszystkich zalogowanych. Kolejność ma znaczenie:
// 1) sprawdzamy zalogowaną osobę (bez sesji → /login, baza nietknięta),
// 2) dopiero potem serwer czyta tabelę briefings kluczem secret (świadomy wyjątek, zob. AGENTS.md).
export const dynamic = "force-dynamic";

type Wpis = { id: number; created_at: string; content: string; status: string; trigger_type: string };

const ETYKIETY_WYZWALACZA: Record<string, string> = { cron: "⏰ cron", ręcznie: "✋ ręcznie", webhook: "🔔 webhook" };
const KLASY_STATUSU: Record<string, string> = { ok: "status-ok", częściowy: "status-laduje", błąd: "status-brak" };

/** Pierwsza linia treści po nagłówku z godziną — żeby zwinięty wpis mówił, czego dotyczy. */
function zajawka(tresc: string) {
  const linie = tresc.split("\n").map((l) => l.trim()).filter(Boolean);
  const pierwsza = linie.find((l) => !l.startsWith("Poranny briefing —") && !l.startsWith("Reakcja na zdarzenie")) ?? linie[0] ?? "";
  return pierwsza.length > 160 ? `${pierwsza.slice(0, 160)}…` : pierwsza;
}

export default async function BriefingsPage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login?next=/briefings");

  let wpisy: Wpis[] = [];
  let blad: string | undefined;
  const { data, error } = await supabase()
    .from("briefings")
    .select("id, created_at, content, status, trigger_type")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    console.error("Błąd odczytu briefingów:", error.message);
    blad = "Nie udało się wczytać briefingów z bazy.";
  } else {
    wpisy = (data ?? []) as Wpis[];
  }

  return (
    <main className="chat historia briefingi">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Briefingi</h1>
          <p className="podtytul">Co agent zrobił sam: poranne briefingi i reakcje na zdarzenia. 20 ostatnich.</p>
        </div>
        <div className="akcje">
          <PrzelacznikTrybu />
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>

      {blad && <p className="error">{blad}</p>}
      {!blad && wpisy.length === 0 && <p className="empty">Nie ma jeszcze żadnych briefingów.</p>}

      {/* W3 standard: każdy wpis zwinięty — data, etykieta wyzwalacza, status i pierwsza linia treści.
          Kliknięcie rozwija pełną treść (<details> działa bez JavaScriptu). */}
      <ul className="lista-briefingow">
        {wpisy.map((w) => (
          <li key={w.id}>
            <details>
              <summary>
                <span className="naglowek-briefingu">
                  <strong>{czasBriefingu(w.created_at)}</strong>
                  <span className="etykiety">
                    <span className={`status wyzwalacz-${ETYKIETY_WYZWALACZA[w.trigger_type] ? w.trigger_type : "inny"}`}>
                      {ETYKIETY_WYZWALACZA[w.trigger_type] ?? w.trigger_type}
                    </span>
                    <span className={`status ${KLASY_STATUSU[w.status] ?? "status-laduje"}`}>{w.status}</span>
                    <small>nr {w.id}</small>
                  </span>
                </span>
                <span className="zajawka">{zajawka(w.content)}</span>
              </summary>
              <p className="tresc-briefingu">{w.content}</p>
            </details>
          </li>
        ))}
      </ul>
    </main>
  );
}
