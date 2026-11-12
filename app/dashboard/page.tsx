import { cookies } from "next/headers";
import Dashboard from "@/components/Dashboard";
import Login from "@/components/Login";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

// Lekcja 4, W3: /dashboard tylko po zalogowaniu hasłem — bez sesji pokazujemy logowanie.
export default async function DashboardPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return isValidSession(token) ? <Dashboard /> : <Login />;
}
