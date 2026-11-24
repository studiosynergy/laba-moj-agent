import { redirect } from "next/navigation";
import Login from "@/components/Login";
import { zalogowanyUzytkownik } from "@/lib/auth";

// Lekcja 7, W1: jedyna strona dostępna bez konta. Zalogowany od razu wraca do czatu.
export default async function LoginPage() {
  if (await zalogowanyUzytkownik()) redirect("/");
  return <Login />;
}
