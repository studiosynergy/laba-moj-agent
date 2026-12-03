import { brakSesji, zalogowanyUzytkownik } from "@/lib/auth";
import { sprawdzLimit } from "@/lib/limity";
import { DOZWOLONE_TYPY, MAX_OPIS_OBRAZU, MAX_ROZMIAR_B, MODEL_OBRAZOW, generujObraz, rozmiarDataUrl } from "@/lib/obrazy";

export const maxDuration = 60;

// Generowanie obrazu: przyjmuje opis, zwraca obraz i nazwę modelu, który go zrobił.
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) return brakSesji(true);
  // Lekcja 10, W2: wspólny limit wywołań — zaraz po logowaniu, przed walidacją i przed modelem.
  const limit = await sprawdzLimit(uzytkownik, "obraz", MODEL_OBRAZOW);
  if (!limit.ok) return Response.json({ error: limit.komunikat }, { status: limit.status });

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY w pliku .env.local." },
      { status: 500 },
    );
  }

  const body = await req.json().catch(() => null);
  const opis = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!opis) {
    return Response.json({ error: "Wpisz opis obrazu." }, { status: 400 });
  }
  if (opis.length > MAX_OPIS_OBRAZU) {
    return Response.json(
      { error: `Opis obrazu może mieć najwyżej ${MAX_OPIS_OBRAZU} znaków.` },
      { status: 400 },
    );
  }

  // Opcjonalne zdjęcie wzorcowe (data URL). Serwer sprawdza format i rozmiar.
  let wzor: Buffer | undefined;
  if (body?.image !== undefined) {
    const url = typeof body.image === "string" ? body.image : "";
    const typ = url.match(/^data:([^;]+);base64,/)?.[1] ?? "";
    if (!DOZWOLONE_TYPY.includes(typ) || rozmiarDataUrl(url) > MAX_ROZMIAR_B) {
      return Response.json(
        { error: "Zdjęcie wzorcowe musi być w formacie JPG, PNG lub WEBP i mieć najwyżej 4 MB." },
        { status: 400 },
      );
    }
    wzor = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  }

  const wynik = await generujObraz(apiKey, opis, wzor);
  if (!wynik.ok) return Response.json({ error: wynik.blad }, { status: 502 });
  return Response.json({ image: wynik.image, model: wynik.model, zWzorem: Boolean(wzor) });
}
