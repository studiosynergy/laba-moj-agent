import { cookies } from "next/headers";
import Link from "next/link";
import Login from "@/components/Login";
import { listaRozmow, type WpisHistorii } from "@/lib/rozmowy";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

// Lekcja 5, W2 (standard): lista zapisanych rozmów, jak pasek boczny w ChatGPT.
// Bez sesji nie czytamy bazy — pokazujemy logowanie.
export default async function HistoryPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) return <Login />;

  let rozmowy: WpisHistorii[] = [];
  let blad: string | undefined;
  try {
    rozmowy = await listaRozmow();
  } catch (error) {
    console.error("Błąd odczytu historii:", error);
    blad = "Nie udało się wczytać historii z bazy.";
  }

  const data = (iso: string) =>
    new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });
  const odmiana = (n: number) => (n === 1 ? "wiadomość" : "wiadomości");

  return (
    <main className="chat historia">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Historia rozmów</h1>
          <p className="podtytul">Kliknij rozmowę, żeby do niej wrócić i pisać dalej.</p>
        </div>
        <div className="akcje">
          <Link href="/?nowa=historia" className="link">
            + Nowa rozmowa
          </Link>
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>

      {blad && <p className="error">{blad}</p>}
      {!blad && rozmowy.length === 0 && <p className="empty">Nie ma jeszcze zapisanych rozmów.</p>}

      <ul className="lista-rozmow">
        {rozmowy.map((r) => (
          <li key={r.id}>
            <Link href={`/?rozmowa=${r.id}`}>
              <span className="tytul">{r.tytul}</span>
              <small>
                {data(r.utworzono)} · {r.wiadomosci} {odmiana(r.wiadomosci)}
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
