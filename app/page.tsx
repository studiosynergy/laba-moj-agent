import { cookies } from "next/headers";
import type { UIMessage } from "ai";
import Chat from "@/components/Chat";
import Login from "@/components/Login";
import { wczytajOstatniaRozmowe } from "@/lib/rozmowy";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

export default async function Home() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Bez sesji nie czytamy bazy — tylko ekran logowania.
  if (!isValidSession(token)) return <Login />;

  // Lekcja 5, W2: po odświeżeniu strony pokazujemy ostatnią rozmowę z bazy.
  let rozmowa: { id: number; messages: UIMessage[] } | null = null;
  let bladBazy: string | undefined;
  try {
    rozmowa = await wczytajOstatniaRozmowe();
  } catch (error) {
    console.error("Błąd odczytu rozmowy:", error);
    bladBazy = "Nie udało się wczytać zapisanej rozmowy z bazy.";
  }

  return (
    <Chat
      key={rozmowa?.id ?? "nowa"}
      poczatkowaRozmowa={rozmowa?.id ?? null}
      poczatkoweWiadomosci={rozmowa?.messages ?? []}
      bladBazy={bladBazy}
    />
  );
}
