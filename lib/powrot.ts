// Lekcja 7, W1 standard: adres, na który wracamy po zalogowaniu.
// Przyjmujemy tylko ścieżki wewnątrz aplikacji („/history”, „/?rozmowa=5”).
// Wszystko inne („https://…”, „//obca.pl”, „/\obca.pl”, „javascript:…”) → strona główna.
// Bez tego ktoś mógłby wysłać link „zaloguj się”, który po logowaniu odsyła na jego stronę.

export const DOMYSLNY_POWROT = "/";

export function bezpiecznyPowrot(adres: unknown): string {
  if (typeof adres !== "string") return DOMYSLNY_POWROT;
  const a = adres.trim();
  if (a.length === 0 || a.length > 512) return DOMYSLNY_POWROT;
  if (!a.startsWith("/")) return DOMYSLNY_POWROT; // tylko ścieżki od „/”
  if (a.startsWith("//")) return DOMYSLNY_POWROT; // „//obca.pl” to adres innej strony
  if (a.includes("\\")) return DOMYSLNY_POWROT; // „/\obca.pl” przeglądarki czytają jak „//”
  if (/[\u0000-\u001f\u007f]/.test(a)) return DOMYSLNY_POWROT; // znaki sterujące
  if (a === "/login" || a.startsWith("/login?") || a.startsWith("/login/")) return DOMYSLNY_POWROT; // bez pętli
  // Ostateczna kontrola: po złożeniu z dowolnym adresem bazowym zostajemy na tym samym hoście.
  try {
    const baza = "http://aplikacja.local";
    const cel = new URL(a, baza);
    if (cel.origin !== baza) return DOMYSLNY_POWROT;
    return cel.pathname + cel.search + cel.hash;
  } catch {
    return DOMYSLNY_POWROT;
  }
}
