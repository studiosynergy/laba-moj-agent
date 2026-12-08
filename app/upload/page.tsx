import { redirect } from "next/navigation";
import Link from "next/link";
import UploadForm from "@/components/UploadForm";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { czyAdmin } from "@/lib/ochrona";
import { zapiszZdarzenie } from "@/lib/zdarzenia";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 6, W2: baza wiedzy — wklejanie dokumentów. Bez sesji przejście na /login.
export default async function UploadPage() {
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) redirect("/login");
  // Lekcja 10, W2: dokumenty dodaje tylko administrator (ADMIN_EMAILS). Ten sam warunek sprawdza endpoint /api/upload.
  const admin = czyAdmin(uzytkownik.email);
  if (!admin) await zapiszZdarzenie(uzytkownik, "brak dostępu", "strona /upload bez uprawnień administratora");

  return (
    <main className="chat profil">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Baza wiedzy</h1>
          <p className="podtytul">Wklej dokument (cennik, FAQ, regulamin). Agent będzie odpowiadał na jego podstawie.</p>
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
      {admin ? <UploadForm /> : <p className="error">Brak dostępu. Dokumenty do bazy wiedzy może dodawać tylko administrator.</p>}
    </main>
  );
}
