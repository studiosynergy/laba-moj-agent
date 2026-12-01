import { redirect } from "next/navigation";
import Link from "next/link";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { czasBriefingu } from "@/lib/briefing";
import { supabase } from "@/lib/supabase";

// Lekcja 9, W3: historia tego, co agent zrobił sam (cron, webhook, wywołania ręczne).
// Briefingi są wspólne dla wszystkich zalogowanych. Kolejność ma znaczenie:
// 1) sprawdzamy zalogowaną osobę (bez sesji → /login, baza nietknięta),
// 2) dopiero potem serwer czyta tabelę briefings kluczem secret (świadomy wyjątek, zob. AGENTS.md).
export const dynamic = "force-dynamic";

type Wpis = { id: number; created_at: string; content: string; status: string; trigger_type: string };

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
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>

      {blad && <p className="error">{blad}</p>}
      {!blad && wpisy.length === 0 && <p className="empty">Nie ma jeszcze żadnych briefingów.</p>}

      <ul className="lista-briefingow">
        {wpisy.map((w) => (
          <li key={w.id}>
            <div className="naglowek-briefingu">
              <strong>{czasBriefingu(w.created_at)}</strong>
              <small>
                {w.trigger_type} · {w.status} · nr {w.id}
              </small>
            </div>
            <p className="tresc-briefingu">{w.content}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
