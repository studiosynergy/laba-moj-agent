import { NextResponse } from "next/server";
import { supabaseUzytkownika } from "@/lib/auth";
import { bezpiecznyPowrot } from "@/lib/powrot";

// Lekcja 7, W3: tu Google (przez Supabase) odsyła po logowaniu z jednorazowym kodem.
// Serwer wymienia kod na sesję (ciasteczka) i przenosi do aplikacji.
// - Adres budujemy z adresu, pod którym aplikacja właśnie działa (localhost albo Vercel), nie na sztywno.
// - Powrót tylko na ścieżkę wewnątrz aplikacji (lib/powrot.ts).
// - Anulowanie albo błąd na ekranie Google → /login z komunikatem po polsku.
export async function GET(request: Request) {
  const adres = new URL(request.url);
  const tutaj = adres.origin;
  const powrot = bezpiecznyPowrot(adres.searchParams.get("next"));
  const kod = adres.searchParams.get("code");

  const naLogowanie = (powod: "anulowano" | "blad") => {
    const cel = new URL("/login", tutaj);
    cel.searchParams.set("blad", powod);
    if (powrot !== "/") cel.searchParams.set("next", powrot);
    return NextResponse.redirect(cel);
  };

  // Google zwraca error=access_denied, gdy ktoś kliknie „Anuluj”.
  if (adres.searchParams.get("error")) {
    return naLogowanie(adres.searchParams.get("error") === "access_denied" ? "anulowano" : "blad");
  }
  if (!kod) return naLogowanie("blad");

  const supabase = await supabaseUzytkownika();
  const { error } = await supabase.auth.exchangeCodeForSession(kod);
  if (error) {
    console.error("Błąd wymiany kodu Google na sesję:", error.message);
    return naLogowanie("blad");
  }
  return NextResponse.redirect(new URL(powrot, tutaj));
}
