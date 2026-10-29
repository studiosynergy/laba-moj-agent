import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  isCorrectPassword,
  sessionCookieOptions,
} from "@/lib/session";

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const FAIL_DELAY_MS = 1000;

// Licznik żyje w pamięci jednego procesu serwera. Lokalnie to wystarcza,
// ale na Vercelu działa wiele instancji naraz i licznik się nie sumuje.
// To tylko spowalniacz, nie globalna ochrona. Globalny limit wymagałby
// zewnętrznego magazynu (np. reguły zapory Vercel), czego tu nie dodajemy.
const fails = new Map<string, { count: number; since: number }>();

function clientId(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

export async function POST(req: Request) {
  const password = process.env.CHAT_PASSWORD;
  const secret = process.env.SESSION_SECRET;

  if (!password || !secret) {
    return new Response(
      "Logowanie jest wyłączone: brakuje CHAT_PASSWORD lub SESSION_SECRET w konfiguracji serwera.",
      { status: 503 },
    );
  }

  const id = clientId(req);
  const now = Date.now();
  const entry = fails.get(id);
  if (entry && now - entry.since > WINDOW_MS) fails.delete(id);

  const current = fails.get(id);
  if (current && current.count >= MAX_FAILS) {
    return new Response("Za dużo nieudanych prób. Spróbuj ponownie za 15 minut.", {
      status: 429,
    });
  }

  const body = await req.json().catch(() => ({}));
  const input = typeof body.password === "string" ? body.password : "";

  if (!isCorrectPassword(input, password)) {
    fails.set(id, { count: (current?.count ?? 0) + 1, since: current?.since ?? now });
    // Opóźnienie działa na każdej instancji i spowalnia zgadywanie.
    await new Promise((r) => setTimeout(r, FAIL_DELAY_MS));
    return new Response("Nieprawidłowe hasło.", { status: 401 });
  }

  fails.delete(id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(secret), sessionCookieOptions());
  return res;
}
