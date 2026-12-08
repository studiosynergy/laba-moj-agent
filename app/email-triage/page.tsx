import { redirect } from "next/navigation";
import Link from "next/link";
import EmailTriage from "@/components/EmailTriage";
import { zalogowanyUzytkownik } from "@/lib/auth";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 8, W1: misja „triage”. Tylko dla zalogowanych — bez sesji przejście na /login.
export default async function EmailTriagePage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login");

  return (
    <main className="chat triage">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Misja</span>
          <h1>Triage maili</h1>
          <p className="podtytul">Agent sortuje i przygotowuje szkice. Niczego nie wysyła — czytasz i decydujesz Ty.</p>
        </div>
        <div className="akcje">
          <PrzelacznikTrybu />
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>
      <EmailTriage />
    </main>
  );
}
