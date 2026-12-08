import { redirect } from "next/navigation";
import Link from "next/link";
import ProfilEdytor from "@/components/ProfilEdytor";
import { wczytajProfil, type Profil } from "@/lib/profil";
import { zalogowanyUzytkownik } from "@/lib/auth";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 5, W3 (standard): co agent wie o użytkowniku — podgląd, poprawianie i usuwanie.
// Bez sesji nie czytamy bazy — przejście na /login.
export default async function ProfilePage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login");

  let profil: Profil | null = null;
  let blad: string | undefined;
  try {
    profil = await wczytajProfil();
  } catch (error) {
    console.error("Błąd odczytu profilu:", error);
    blad = "Nie udało się wczytać profilu z bazy.";
  }

  return (
    <main className="chat profil">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Profil</h1>
          <p className="podtytul">To agent wie o Tobie. Możesz to poprawić albo usunąć.</p>
        </div>
        <div className="akcje">
          <PrzelacznikTrybu />
          <Link href="/history" className="link">
            Historia
          </Link>
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>
      {blad ? <p className="error">{blad}</p> : <ProfilEdytor profil={profil} />}
    </main>
  );
}
