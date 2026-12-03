import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { brakSesji, zalogowanyUzytkownik } from "@/lib/auth";
import { sprawdzLimit, zapiszZuzycie } from "@/lib/limity";
import { noweZuzycie } from "@/lib/zuzycie";
import { MAX_MAILI, podzielNaMaile, posortujMail, zapytanieTriageSchema } from "@/lib/triage";

// Maile sortujemy równolegle; każdy ma własny limit 45 s, więc całość mieści się w 60 s.
export const maxDuration = 60;

// Lekcja 8, W1: misja „triage”. Agent niczego nie wysyła — zwraca tylko karty do przeczytania.
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) return brakSesji(true);
  // Lekcja 10, W2: wspólny limit wywołań — zaraz po logowaniu, przed walidacją i przed modelem.
  // Jedno sortowanie = jedno wywołanie licznika (maile w środku idą równolegle, najwyżej MAX_MAILI).
  const limit = await sprawdzLimit(uzytkownik, "triage", process.env.OPENROUTER_MODEL);
  if (!limit.ok) return Response.json({ ok: false, komunikat: limit.komunikat }, { status: limit.status });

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
  // Lekcja 10, W3: tokeny wszystkich maili z tego sortowania sumują się w jednym wierszu api_usage.
  const zuzycie = noweZuzycie();
  const karty = await Promise.all(maile.map((mail) => posortujMail(llm, mail, zuzycie)));
  await zapiszZuzycie(limit.id, zuzycie);
  return Response.json({ ok: true, karty });
}
