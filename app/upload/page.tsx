import { cookies } from "next/headers";
import Link from "next/link";
import Login from "@/components/Login";
import UploadForm from "@/components/UploadForm";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

// Lekcja 6, W2: baza wiedzy — wklejanie dokumentów. Bez sesji pokazujemy logowanie.
export default async function UploadPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) return <Login />;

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
