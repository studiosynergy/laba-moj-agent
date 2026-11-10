import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateImage } from "ai";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";
import { DOZWOLONE_TYPY, MAX_OPIS_OBRAZU, MAX_ROZMIAR_B, MODEL_OBRAZOW, rozmiarDataUrl } from "@/lib/obrazy";

export const maxDuration = 60;

// Generowanie obrazu: przyjmuje opis, zwraca obraz i nazwę modelu, który go zrobił.
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return Response.json({ error: "Brak sesji. Odśwież stronę i wpisz hasło." }, { status: 401 });
  }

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

  const openrouter = createOpenRouter({ apiKey });

  try {
    const result = await generateImage({
      model: openrouter.imageModel(MODEL_OBRAZOW),
      // Ze zdjęciem: model przerabia wzór według opisu. Bez zdjęcia: tworzy obraz od zera.
      prompt: wzor ? { text: opis, images: [wzor] } : opis,
    });
    return Response.json({
      image: `data:${result.image.mediaType};base64,${result.image.base64}`,
      // Nazwa modelu z metadanych odpowiedzi (provider OpenRouter wpisuje tu model z zapytania).
      model: result.calls[0]?.response.modelId ?? "nieznany",
      zWzorem: Boolean(wzor),
    });
  } catch (error) {
    console.error("Błąd generowania obrazu:", error);
    const tekst = error instanceof Error ? error.message : String(error);
    // Model działa, ale odmówił albo nie zwrócił obrazu dla tego opisu.
    if (/could not generate|no image|safety|blocked/i.test(tekst)) {
      return Response.json(
        {
          error:
            "Model nie wygenerował obrazu dla tego opisu. Spróbuj prostszego opisu, bez prawdziwych osób i bez odwołań do zdjęć.",
        },
        { status: 422 },
      );
    }
    return Response.json(
      {
        error:
          "Model obrazów jest teraz niedostępny albo klucz nie ma do niego dostępu. Spróbuj ponownie za chwilę.",
      },
      { status: 502 },
    );
  }
}
