import { redirect } from "next/navigation";
import Link from "next/link";
import UploadForm from "@/components/UploadForm";
import { zalogowanyUzytkownik } from "@/lib/auth";

// Lekcja 6, W2: baza wiedzy — wklejanie dokumentów. Bez sesji przejście na /login.
export default async function UploadPage() {
  if (!(await zalogowanyUzytkownik())) redirect("/login");

  return (
    <main className="chat profil">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Baza wiedzy</h1>
          <p className="podtytul">Wklej dokument (cennik, FAQ, regulamin). Agent będzie odpowiadał na jego podstawie.</p>
        </div>
        <div className="akcje">
          <Link href="/history" className="link">
            Historia
          </Link>
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>
      <UploadForm />
    </main>
  );
}
