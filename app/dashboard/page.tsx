import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { zalogowanyUzytkownik } from "@/lib/auth";

// Lekcja 4, W3: /dashboard tylko po zalogowaniu — bez sesji przejście na /login.
export default async function DashboardPage() {
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) redirect("/login");
  return <Dashboard email={uzytkownik.email} imieKonta={uzytkownik.imie} avatar={uzytkownik.avatar} />;
}
