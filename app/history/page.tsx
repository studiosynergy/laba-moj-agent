import { redirect } from "next/navigation";
import Link from "next/link";
import { listaRozmow, type WpisHistorii } from "@/lib/rozmowy";
import { zalogowanyUzytkownik } from "@/lib/auth";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 5, W2 (standard): lista zapisanych rozmów, jak pasek boczny w ChatGPT.
// Bez sesji nie czytamy bazy — przejście na /login.
export default async function HistoryPage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login");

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
          <PrzelacznikTrybu />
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
