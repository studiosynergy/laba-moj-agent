import { cookies } from "next/headers";
import type { UIMessage } from "ai";
import Chat from "@/components/Chat";
import Login from "@/components/Login";
import { poprawnyNumer, wczytajRozmowe } from "@/lib/rozmowy";
import { wczytajProfil } from "@/lib/profil";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

// Adres mówi, którą rozmowę pokazać:
//   /?rozmowa=5  → rozmowa nr 5 (kliknięta w /history),
//   /?nowa=…     → pusta, nowa rozmowa,
//   /            → najnowsza rozmowa (lekcja 5, W2: po F5).
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Bez sesji nie czytamy bazy — tylko ekran logowania.
  if (!isValidSession(token)) return <Login />;

  const parametry = await searchParams;
  const nowa = typeof parametry.nowa === "string";
  const wybrana = poprawnyNumer(parametry.rozmowa);

  let rozmowa: { id: number; messages: UIMessage[] } | null = null;
  let bladBazy: string | undefined;
  if (!nowa) {
    try {
      rozmowa = await wczytajRozmowe(wybrana);
      if (wybrana && !rozmowa) bladBazy = "Nie ma takiej rozmowy. Zaczynasz nową.";
    } catch (error) {
      console.error("Błąd odczytu rozmowy:", error);
      bladBazy = "Nie udało się wczytać zapisanej rozmowy z bazy.";
    }
  }

  // Lekcja 5, W3: imię do powitania. Brak bazy = zwykłe powitanie, czat działa dalej.
  const imie = await wczytajProfil()
    .then((p) => p?.name ?? null)
    .catch(() => null);

  return (
    <Chat
      imie={imie}
      // Inny klucz = czat budowany od zera (np. każde „+ Nowa rozmowa” ma własny znacznik w adresie).
      key={rozmowa ? `rozmowa-${rozmowa.id}` : `nowa-${parametry.nowa ?? ""}`}
      poczatkowaRozmowa={rozmowa?.id ?? null}
      poczatkoweWiadomosci={rozmowa?.messages ?? []}
      bladBazy={bladBazy}
    />
  );
}
