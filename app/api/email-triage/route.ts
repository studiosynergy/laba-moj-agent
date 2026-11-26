import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { brakSesji, zalogowanyUzytkownik } from "@/lib/auth";
import { MAX_MAILI, podzielNaMaile, posortujMail, zapytanieTriageSchema } from "@/lib/triage";

// Maile sortujemy równolegle; każdy ma własny limit 45 s, więc całość mieści się w 60 s.
export const maxDuration = 60;

// Lekcja 8, W1: misja „triage”. Agent niczego nie wysyła — zwraca tylko karty do przeczytania.
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  if (!(await zalogowanyUzytkownik())) return brakSesji(true);

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return Response.json(
      { ok: false, komunikat: "Brak konfiguracji modelu na serwerze (OPENROUTER_API_KEY / OPENROUTER_MODEL)." },
      { status: 500 },
    );
  }

  const zapytanie = zapytanieTriageSchema.safeParse(await req.json().catch(() => null));
  if (!zapytanie.success) {
    return Response.json({ ok: false, komunikat: "Wklej maile jako zwykły tekst (za dużo znaków albo zły format)." }, { status: 400 });
  }

  const maile = podzielNaMaile(zapytanie.data.tekst);
  if (maile.length === 0) {
    return Response.json({ ok: false, komunikat: "Wklej co najmniej jeden mail." }, { status: 400 });
  }
  if (maile.length > MAX_MAILI) {
    return Response.json(
      { ok: false, komunikat: `Najwyżej ${MAX_MAILI} maili naraz. Wklejono ${maile.length}.` },
      { status: 400 },
    );
  }

  const llm = createOpenRouter({ apiKey }).chat(model);
  // Promise.all zachowuje kolejność, a posortujMail nigdy nie rzuca błędu — zły mail daje kartę z komunikatem.
  const karty = await Promise.all(maile.map((mail) => posortujMail(llm, mail)));
  return Response.json({ ok: true, karty });
}
