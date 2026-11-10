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
