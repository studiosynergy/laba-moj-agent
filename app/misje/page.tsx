import { redirect } from "next/navigation";
import Link from "next/link";
import Misje from "@/components/Misje";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { MISJE, opisPubliczny } from "@/lib/misje";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 8, W2: lista misji. Tylko dla zalogowanych — bez sesji przejście na /login.
// Do przeglądarki idzie tylko część publiczna misji (bez instrukcji dla modelu).
export default async function MisjePage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login");

  return (
    <main className="chat misje">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Misje</span>
          <h1>Misje agenta</h1>
          <p className="podtytul">Wybierz misję, podaj dane, dostaniesz gotowy wynik. Agent niczego nie zapisuje i nie wysyła.</p>
        </div>
        <div className="akcje">
          <PrzelacznikTrybu />
          <Link href="/email-triage" className="link">
            Triage
          </Link>
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>
      <Misje misje={MISJE.map(opisPubliczny)} />
    </main>
  );
}
