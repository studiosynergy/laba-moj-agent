import { redirect } from "next/navigation";
import type { UIMessage } from "ai";
import Chat from "@/components/Chat";
import Landing from "@/components/Landing";
import "./landing.css";
import { poprawnyNumer, wczytajRozmowe } from "@/lib/rozmowy";
import { imieDoPowitania } from "@/lib/profil";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { czyAdmin } from "@/lib/ochrona";

// Adres mówi, którą rozmowę pokazać:
//   /?rozmowa=5  → rozmowa nr 5 (kliknięta w /history),
//   /?nowa=…     → pusta, nowa rozmowa,
//   /            → najnowsza rozmowa (lekcja 5, W2: po F5).
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Lekcja 11: bez zweryfikowanej sesji — strona powitalna (bez bazy i bez modelu).
  // Adres z parametrami rozmowy bez sesji nadal prowadzi na logowanie.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) {
    const p = await searchParams;
    if (p.rozmowa !== undefined || p.nowa !== undefined) redirect("/login");
    return <Landing />;
  }

  const parametry = await searchParams;
  const nowa = typeof parametry.nowa === "string";
  const wybrana = poprawnyNumer(parametry.rozmowa);

  let rozmowa: { id: number; messages: UIMessage[] } | null = null;
  let bladBazy: string | undefined;
  if (!nowa) {
    try {
      rozmowa = await wczytajRozmowe(wybrana);
      // Cudza albo nieistniejąca rozmowa wygląda tak samo (RLS): komunikat bez żadnych danych.
      if (wybrana && !rozmowa) bladBazy = "Nie znaleziono rozmowy.";
    } catch (error) {
      console.error("Błąd odczytu rozmowy:", error);
      bladBazy = "Nie udało się wczytać zapisanej rozmowy z bazy.";
    }
  }

  // Lekcja 5, W3: imię do powitania. Brak bazy = zwykłe powitanie, czat działa dalej.
  // Lekcja 7, W3 standard: pusty profil + konto Google → imię z Google trafia do profilu.
  const imie = await imieDoPowitania(uzytkownik.imie).catch(() => null);

  return (
    <Chat
      imie={imie}
      email={uzytkownik.email}
      imieKonta={uzytkownik.imie}
      avatar={uzytkownik.avatar}
      admin={czyAdmin(uzytkownik.email)}
      // Inny klucz = czat budowany od zera (np. każde „+ Nowa rozmowa” ma własny znacznik w adresie).
      key={rozmowa ? `rozmowa-${rozmowa.id}` : `nowa-${parametry.nowa ?? ""}`}
      poczatkowaRozmowa={rozmowa?.id ?? null}
      poczatkoweWiadomosci={rozmowa?.messages ?? []}
      bladBazy={bladBazy}
    />
  );
}
