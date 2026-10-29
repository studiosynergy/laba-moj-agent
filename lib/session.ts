import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "chat_session";
export const SESSION_MAX_AGE = 60 * 60 * 8; // 8 godzin

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  // Porównanie skrótów o stałej długości, żeby nie zdradzać czasu porównania.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

// Cookie zawiera tylko czas wygaśnięcia i podpis. Hasła w nim nie ma.
export function createSessionToken(secret: string) {
  const expires = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `v1.${expires}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function isValidSession(token: string | undefined) {
  const secret = process.env.SESSION_SECRET;
  // Brak sekretu blokuje dostęp, zamiast wyłączać ochronę.
  if (!secret || !token) return false;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;

  const [version, expires, signature] = parts;
  if (!safeEqual(signature, sign(`${version}.${expires}`, secret))) return false;

  return Number(expires) > Math.floor(Date.now() / 1000);
}

export function isCorrectPassword(input: string, password: string) {
  return safeEqual(input, password);
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}

export function readCookie(req: Request, name: string) {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}
