import { z } from "zod";
import { brakSesji, zalogowanyUzytkownik } from "@/lib/auth";
import { sprawdzLimit, zapiszZuzycie } from "@/lib/limity";
import { zapiszZdarzenie } from "@/lib/zdarzenia";
import { noweZuzycie } from "@/lib/zuzycie";
import { czyAdmin } from "@/lib/ochrona";
import { MAX_TRESC, MAX_TYTUL, dodajDokument } from "@/lib/wiedza";

// Lekcja 6, W2: import dokumentu do bazy wiedzy ze strony /upload.
const zadanie = z.object({
  tytul: z.string().max(MAX_TYTUL),
  tresc: z.string().max(MAX_TRESC),
});

export const maxDuration = 30;

export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy bazy ani modelu.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) return brakSesji(true);
  // Lekcja 10, W2: dokumenty dodaje tylko administrator (ADMIN_EMAILS), sprawdzane tu, na serwerze.
  if (!czyAdmin(uzytkownik.email)) {
    await zapiszZdarzenie(uzytkownik, "brak dostępu", "POST /api/upload bez uprawnień administratora");
    return Response.json({ ok: false, blad: "Brak dostępu. Dokumenty do bazy wiedzy może dodawać tylko administrator." }, { status: 403 });
  }
  // Wspólny limit wywołań (embeddingi to płatna usługa) — przed walidacją treści.
  const limit = await sprawdzLimit(uzytkownik, "dokument", process.env.OPENROUTER_EMBEDDING_MODEL);
  if (!limit.ok) return Response.json({ ok: false, blad: limit.komunikat }, { status: limit.status });
  const dane = zadanie.safeParse(await req.json().catch(() => null));
  if (!dane.success) {
    return Response.json({ ok: false, blad: `Tytuł do ${MAX_TYTUL} znaków, treść do ${MAX_TRESC} znaków.` }, { status: 400 });
  }

  try {
    const zuzycie = noweZuzycie();
    const wynik = await dodajDokument(dane.data.tytul, dane.data.tresc, zuzycie);
    await zapiszZuzycie(limit.id, zuzycie);
    // Lekcja 10, W3: odrzucony dokument trafia do rejestru — sam powód, bez treści dokumentu.
    if (!wynik.ok && wynik.odrzucony) await zapiszZdarzenie(uzytkownik, "odrzucony dokument", wynik.powod ?? "walidacja dokumentu");
    const odpowiedz = wynik.ok ? wynik : { ok: false, blad: wynik.blad };
    return Response.json(odpowiedz, { status: wynik.ok ? 200 : 400 });
  } catch (error) {
    console.error("Błąd importu:", error);
    return Response.json({ ok: false, blad: "Import się nie udał. Spróbuj ponownie za chwilę." }, { status: 503 });
  }
}
