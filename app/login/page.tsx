import { redirect } from "next/navigation";
import Login from "@/components/Login";
import { zalogowanyUzytkownik } from "@/lib/auth";
import { bezpiecznyPowrot } from "@/lib/powrot";

// Lekcja 7, W1: jedyna strona dostępna bez konta. Zalogowany od razu wraca tam, dokąd chciał wejść.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const parametry = await searchParams;
  const powrot = bezpiecznyPowrot(parametry.next);
  if (await zalogowanyUzytkownik()) redirect(powrot);
  // W3: powrót z Google z błędem albo po anulowaniu — tylko znany kod, nigdy tekst z adresu.
  const bladGoogle = parametry.blad === "anulowano" || parametry.blad === "blad" ? parametry.blad : undefined;
  // Lekcja 11: przycisk „Zacznij za darmo” otwiera od razu zakładkę zakładania konta.
  const start = parametry.tryb === "rejestracja" ? "rejestracja" : "logowanie";
  return <Login powrot={powrot} bladGoogle={bladGoogle} zakladkaStart={start} />;
}
