import Link from "next/link";
import MenuPanelu, { BrakDostepu } from "@/components/MenuPanelu";
import WykresyPanelu from "@/components/WykresyPanelu";
import { adminLubOdmowa, daneDashboardu, dzienPL, type Dashboard } from "@/lib/panel";

// Lekcja 11, W2: panel użycia. Kolejność: sesja → ADMIN_EMAILS → dopiero potem odczyt danych (klucz secret).
export const dynamic = "force-dynamic";

const liczba = (n: number) => n.toLocaleString("pl-PL");
const usd = (n: number) => n.toLocaleString("pl-PL", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ okres?: string }> }) {
  const admin = await adminLubOdmowa("/admin/dashboard");
  if (!admin) return <BrakDostepu tytul="Panel" />;

  const ileDni = (await searchParams).okres === "30" ? 30 : 7;
  let dane: Dashboard | null = null;
  try {
    dane = await daneDashboardu(ileDni);
  } catch (error) {
    console.error("Błąd danych panelu:", error);
  }
  const okres = dane ? `${dzienPL(dane.od)} – dziś, czas polski` : "";

  return (
    <main className="chat historia panel">
      <MenuPanelu aktywna="/admin/dashboard" tytul="Użycie" podtytul={`Ostatnie ${ileDni} dni, ${okres}`} />

      <nav className="tryby" aria-label="Okres">
        <Link href="/admin/dashboard" className={ileDni === 7 ? "aktywny" : undefined} aria-current={ileDni === 7 ? "page" : undefined}>
          7 dni
        </Link>
        <Link href="/admin/dashboard?okres=30" className={ileDni === 30 ? "aktywny" : undefined} aria-current={ileDni === 30 ? "page" : undefined}>
          30 dni
        </Link>
      </nav>

      {!dane ? (
        <p className="error">Nie udało się wczytać danych panelu.</p>
      ) : (
        <>
          <section className="kafelki" aria-label="Metryki">
            <div className="kafelek">
              <span>Użytkownicy</span>
              <strong>{liczba(dane.uzytkownicy)}</strong>
              <small>
                aktywni: konta z wpisem w api_usage lub nową rozmową w conversations. Wszystkich kont: {dane.kontWszystkich} (Supabase Auth)
              </small>
            </div>
            <div className="kafelek">
              <span>Rozmowy</span>
              <strong>{liczba(dane.rozmowy)}</strong>
              <small>nowe wiersze w conversations (created_at)</small>
            </div>
            <div className="kafelek">
              <span>Tokeny</span>
              <strong>{liczba(dane.wejscie + dane.wyjscie)}</strong>
              <small>
                api_usage: wejściowe {liczba(dane.wejscie)}, wyjściowe {liczba(dane.wyjscie)}, wywołań {liczba(dane.wywolania)}
              </small>
            </div>
            <div className="kafelek">
              <span>Koszt (szacunek)</span>
              <strong>{dane.koszt === null ? "brak danych" : usd(dane.koszt)}</strong>
              <small>
                tokeny z api_usage × cena modelu z lib/ceny.ts (OpenRouter).
                {dane.bezCeny > 0 && ` Bez ceny: ${dane.bezCeny} wywołań — nie wliczone.`}
              </small>
            </div>
          </section>
          <WykresyPanelu dni={dane.dni} />
        </>
      )}
    </main>
  );
}
