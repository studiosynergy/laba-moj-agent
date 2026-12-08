import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { DOMYSLNY_POWROT, bezpiecznyPowrot } from "@/lib/powrot";

// Lekcja 7, W1: proxy (w Next.js 16 tak nazywa się dawne middleware) działa przed każdą stroną.
// 1. Odświeża sesję Supabase i zapisuje nowe ciasteczka (dla serwera i dla przeglądarki).
// 2. Niezalogowanego przenosi ze stron na /login.
// Endpointy w app/api nie są tu przekierowywane — każdy sam sprawdza sesję i zwraca 401.
// To tylko pierwsza bramka: strony i endpointy i tak sprawdzają użytkownika same.

// Lekcja 11, W3: ikona, obraz podglądu linku i manifest muszą być dostępne bez logowania.
const PUBLICZNE = ["/login", "/auth", "/icon", "/apple-icon", "/opengraph-image", "/manifest.webmanifest"];

export async function proxy(request: NextRequest) {
  let odpowiedz = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const klucz = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !klucz) return odpowiedz; // strony same pokażą błąd/odmowę

  const supabase = createServerClient(url, klucz, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(doUstawienia, naglowki) {
        for (const { name, value } of doUstawienia) request.cookies.set(name, value);
        odpowiedz = NextResponse.next({ request });
        for (const { name, value, options } of doUstawienia) odpowiedz.cookies.set(name, value, options);
        for (const [klucz, wartosc] of Object.entries(naglowki ?? {})) odpowiedz.headers.set(klucz, wartosc);
      },
    },
  });

  // getClaims() sprawdza podpis sesji i w razie potrzeby ją odświeża. Nic nie wstawiać między createServerClient a tę linię.
  const { data } = await supabase.auth.getClaims();
  const zalogowany = Boolean(data?.claims?.sub);

  const sciezka = request.nextUrl.pathname;
  // Lekcja 11: „/” bez logowania pokazuje stronę powitalną (tylko dokładnie „/”, nie jego podstrony).
  const publiczna = sciezka === "/" || PUBLICZNE.some((p) => sciezka === p || sciezka.startsWith(`${p}/`));
  const api = sciezka.startsWith("/api/");

  if (!zalogowany && !publiczna && !api) {
    const cel = request.nextUrl.clone();
    cel.pathname = "/login";
    cel.search = "";
    // W1 standard: zapamiętujemy, dokąd ktoś chciał wejść (tylko ścieżka wewnątrz aplikacji).
    const powrot = bezpiecznyPowrot(sciezka + request.nextUrl.search);
    if (powrot !== DOMYSLNY_POWROT) cel.searchParams.set("next", powrot);
    const przekierowanie = NextResponse.redirect(cel);
    // Ciasteczka odświeżone wyżej idą też z przekierowaniem.
    for (const c of odpowiedz.cookies.getAll()) przekierowanie.cookies.set(c);
    return przekierowanie;
  }

  // W1 standard: strony z danymi nie trafiają do pamięci przeglądarki —
  // po wylogowaniu przycisk „Wstecz” musi zapytać serwer, a ten odeśle na /login.
  if (!api) odpowiedz.headers.set("Cache-Control", "private, no-store");

  return odpowiedz;
}

export const config = {
  // Wszystko poza plikami statycznymi i obrazkami.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)"],
};
