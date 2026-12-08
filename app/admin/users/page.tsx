import MenuPanelu, { BrakDostepu } from "@/components/MenuPanelu";
import PrzyciskBlokady from "@/components/PrzyciskBlokady";
import { adminLubOdmowa, listaKont, type Konto } from "@/lib/panel";

// Lekcja 11, W2: zarządzanie użytkownikami. Bez usuwania kont i bez podglądu cudzych rozmów.
export const dynamic = "force-dynamic";

const liczba = (n: number) => n.toLocaleString("pl-PL");
const data = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" }) : "—";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string }> }) {
  const admin = await adminLubOdmowa("/admin/users");
  if (!admin) return <BrakDostepu tytul="Użytkownicy" />;

  const { q = "", sort = "7dni" } = await searchParams;
  let konta: Konto[] | null = null;
  try {
    konta = await listaKont();
  } catch (error) {
    console.error("Błąd listy kont:", error);
  }
  const szukane = q.trim().toLowerCase().slice(0, 100);
  const widoczne = (konta ?? [])
    .filter((k) => !szukane || k.email.toLowerCase().includes(szukane))
    .sort((a, b) => (sort === "dzis" ? b.tokenyDzis - a.tokenyDzis : b.tokeny7 - a.tokeny7));

  return (
    <main className="chat historia panel">
      <MenuPanelu aktywna="/admin/users" tytul="Użytkownicy" podtytul="Blokada działa od razu i trafia do rejestru zdarzeń." />

      <form className="panel-filtry" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Szukaj po e-mailu" aria-label="Szukaj po e-mailu" />
        <select name="sort" defaultValue={sort} aria-label="Sortowanie">
          <option value="7dni">Najwięcej tokenów: 7 dni</option>
          <option value="dzis">Najwięcej tokenów: dziś</option>
        </select>
        <button type="submit">Pokaż</button>
      </form>

      {!konta ? (
        <p className="error">Nie udało się wczytać listy kont.</p>
      ) : (
        <div className="tabela-przewijana">
          <table>
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Założone</th>
                <th>Ostatnie logowanie</th>
                <th>Rozmowy</th>
                <th>Tokeny 7 dni</th>
                <th>Tokeny dziś</th>
                <th>Zablokowane próby</th>
                <th>Stan</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {widoczne.map((k) => (
                <tr key={k.id}>
                  <td>
                    {k.email}
                    {k.admin && <span className="znaczek">admin</span>}
                  </td>
                  <td>{data(k.zalozone)}</td>
                  <td>{data(k.ostatnieLogowanie)}</td>
                  <td>{liczba(k.rozmowy)}</td>
                  <td>{liczba(k.tokeny7)}</td>
                  <td>{liczba(k.tokenyDzis)}</td>
                  <td>{liczba(k.zablokowaneProby)}</td>
                  <td>{k.zablokowane ? <span className="stan-zablokowane">zablokowane</span> : "aktywne"}</td>
                  <td>{k.admin || k.id === admin.id ? "—" : <PrzyciskBlokady id={k.id} email={k.email} zablokowane={k.zablokowane} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {widoczne.length === 0 && <p className="empty">Brak kont pasujących do wyszukiwania.</p>}
        </div>
      )}
    </main>
  );
}
