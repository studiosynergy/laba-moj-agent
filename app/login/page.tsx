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
  const powrot = bezpiecznyPowrot((await searchParams).next);
  if (await zalogowanyUzytkownik()) redirect(powrot);
  return <Login powrot={powrot} />;
}
