import { cookies } from "next/headers";
import Chat from "@/components/Chat";
import Login from "@/components/Login";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

export default async function Home() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return isValidSession(token) ? <Chat /> : <Login />;
}
