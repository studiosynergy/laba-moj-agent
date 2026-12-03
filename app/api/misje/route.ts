import { brakSesji, zalogowanyUzytkownik } from "@/lib/auth";
import { sprawdzLimit, zapiszZuzycie } from "@/lib/limity";
import { noweZuzycie } from "@/lib/zuzycie";
import { schematDanych, znajdzMisje } from "@/lib/misje";
import { wykonajMisje } from "@/lib/misje-wykonanie";

// Misja trwa do 55 s (lib/misje-wykonanie.ts); Vercel czeka dłużej, żeby oddać czytelny błąd zamiast ucięcia.
export const maxDuration = 75;

// Lekcja 8, W2: jeden endpoint dla wszystkich misji z katalogu lib/misje.ts.
// Niczego nie zapisuje w bazie i niczego nie wysyła — zwraca wynik do przeczytania.
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) return brakSesji(true);
  // Lekcja 10, W2: wspólny limit wywołań — zaraz po logowaniu, przed walidacją i przed modelem.
  const limit = await sprawdzLimit(uzytkownik, "misje", process.env.OPENROUTER_MODEL);
  if (!limit.ok) return Response.json({ ok: false, komunikat: limit.komunikat }, { status: limit.status });

  const body = await req.json().catch(() => null);
  const misja = znajdzMisje(typeof body?.misja === "string" ? body.misja : "");
  if (!misja) return Response.json({ ok: false, komunikat: "Nie ma takiej misji." }, { status: 400 });

  const zapytanie = schematDanych(misja).safeParse(body);
  if (!zapytanie.success) {
    const limity = misja.pola.map((p) => `${p.etykieta}: do ${p.max} znaków`).join(", ");
    return Response.json({ ok: false, komunikat: `Uzupełnij wszystkie pola (${limity}).` }, { status: 400 });
  }

  const problem = misja.sprawdzDane?.(zapytanie.data.dane);
  if (problem) return Response.json({ ok: false, komunikat: problem }, { status: 400 });

  // Lekcja 10, W3: tokeny ze wszystkich zapytań misji (wyszukiwanie + pisanie) do wiersza api_usage.
  const zuzycie = noweZuzycie();
  const wynik = await wykonajMisje(misja, zapytanie.data.dane, zuzycie);
  await zapiszZuzycie(limit.id, zuzycie);
  // Za mało danych to nie awaria — 422 (dane do poprawy), a nie 502 (błąd dostawcy).
  const status = wynik.ok ? 200 : wynik.kod === "za_malo_danych" ? 422 : 502;
  return Response.json(wynik, { status });
}
