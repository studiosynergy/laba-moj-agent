import { createHash, timingSafeEqual } from "node:crypto";

// Lekcja 9: wejście dla automatu (cron, webhook). Automat nie ma konta ani ciasteczek,
// więc zamiast zalogowanej osoby sprawdzamy sekret w nagłówku: Authorization: Bearer <sekret>.
// Brak zmiennej albo zły nagłówek = 401, zanim uruchomimy model czy dotkniemy bazy.
// Sekret tylko w nagłówku — nigdy w adresie URL (adresy trafiają do logów).

type ZmiennaSekretu = "CRON_SECRET" | "WEBHOOK_SECRET";

export function sekretPoprawny(req: Request, zmienna: ZmiennaSekretu) {
  const sekret = process.env[zmienna];
  if (!sekret) return false;
  const naglowek = req.headers.get("authorization") ?? "";
  // Porównanie skrótów stałej długości w stałym czasie — długość i treść sekretu nie wyciekają przez czas odpowiedzi.
  const skrot = (tekst: string) => createHash("sha256").update(tekst).digest();
  return timingSafeEqual(skrot(naglowek), skrot(`Bearer ${sekret}`));
}

export function odmowaAutomatu() {
  return Response.json({ ok: false, blad: "Brak dostępu: nieprawidłowy albo brakujący sekret." }, { status: 401 });
}
