import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateImage } from "ai";

// Wspólne zasady dla zdjęć (Vision) i generowania obrazów (lekcja 3, W2).
// Te same reguły sprawdza przeglądarka (szybki komunikat) i serwer (prawdziwa ochrona).
export const DOZWOLONE_TYPY = ["image/jpeg", "image/png", "image/webp"];
export const MAX_ROZMIAR_B = 4 * 1024 * 1024; // 4 MB
export const MAX_OPIS_OBRAZU = 500;
export const MODEL_OBRAZOW = "google/gemini-3.1-flash-image-preview"; // Nano Banana 2

// Przybliżony rozmiar pliku zapisanego jako data URL (base64).
export function rozmiarDataUrl(url: string) {
  const przecinek = url.indexOf(",");
  const base64 = przecinek >= 0 ? url.slice(przecinek + 1) : url;
  return Math.floor((base64.length * 3) / 4);
}

export type WynikObrazu =
  | { ok: true; image: string; model: string }
  | { ok: false; blad: string };

// Wspólne generowanie obrazu: używa go przycisk (/api/image) i narzędzie agenta.
export async function generujObraz(apiKey: string, opis: string, wzor?: Buffer): Promise<WynikObrazu> {
  const openrouter = createOpenRouter({ apiKey });
  try {
    const result = await generateImage({
      model: openrouter.imageModel(MODEL_OBRAZOW),
      // Ze zdjęciem: model przerabia wzór według opisu. Bez zdjęcia: tworzy obraz od zera.
      prompt: wzor ? { text: opis, images: [wzor] } : opis,
    });
    return {
      ok: true,
      image: `data:${result.image.mediaType};base64,${result.image.base64}`,
      // Nazwa modelu z metadanych odpowiedzi (provider OpenRouter wpisuje tu model z zapytania).
      model: result.calls[0]?.response.modelId ?? "nieznany",
    };
  } catch (error) {
    console.error("Błąd generowania obrazu:", error);
    const tekst = error instanceof Error ? error.message : String(error);
    if (/could not generate|no image|safety|blocked/i.test(tekst)) {
      return {
        ok: false,
        blad: "Model nie wygenerował obrazu dla tego opisu. Spróbuj prostszego opisu, bez prawdziwych osób i bez odwołań do zdjęć.",
      };
    }
    return {
      ok: false,
      blad: "Model obrazów jest teraz niedostępny albo klucz nie ma do niego dostępu. Spróbuj ponownie za chwilę.",
    };
  }
}
