import Link from "next/link";
import { NAZWA_PRODUKTU } from "@/lib/produkt";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 11, W2: wspólne menu panelu administratora.
const POZYCJE = [
  { href: "/admin/dashboard", nazwa: "Użycie" },
  { href: "/admin/users", nazwa: "Użytkownicy" },
  { href: "/admin/security", nazwa: "Bezpieczeństwo" },
] as const;

export default function MenuPanelu({ aktywna, tytul, podtytul }: { aktywna?: string; tytul: string; podtytul?: string }) {
  return (
    <header className="topbar panel-naglowek">
      <div className="marka">
        <span className="plakietka-asystent">Panel · {NAZWA_PRODUKTU}</span>
        <h1>{tytul}</h1>
        {podtytul && <p className="podtytul">{podtytul}</p>}
      </div>
      <nav className="akcje" aria-label="Panel administratora">
        <PrzelacznikTrybu />
        {POZYCJE.map((p) => (
          <Link key={p.href} href={p.href} className={`link${aktywna === p.href ? " aktywna" : ""}`} aria-current={aktywna === p.href ? "page" : undefined}>
            {p.nazwa}
          </Link>
        ))}
        <Link href="/" className="link">
          ← Czat
        </Link>
      </nav>
    </header>
  );
}

export function BrakDostepu({ tytul }: { tytul: string }) {
  return (
    <main className="chat historia">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>{tytul}</h1>
        </div>
        <div className="akcje">
          <PrzelacznikTrybu />
          <Link href="/" className="link">
            ← Czat
          </Link>
        </div>
      </header>
      <p className="error">Brak dostępu. Ten panel widzi tylko administrator.</p>
    </main>
  );
}
