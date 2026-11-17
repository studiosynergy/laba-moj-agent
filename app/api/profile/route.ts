import { z } from "zod";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";
import { ustawFakt, usunFakt, wyczyscProfil, zmienImie } from "@/lib/profil";

// Lekcja 5, W3 (standard): zmiany profilu ze strony /profile.
// Jedna z czterech akcji z listy — nic poza nią. Granice danych pilnuje lib/profil.ts.
const zadanie = z.discriminatedUnion("akcja", [
  z.object({ akcja: z.literal("imie"), imie: z.string().max(60) }),
  z.object({ akcja: z.literal("ustaw"), nazwa: z.string().min(1).max(40), wartosc: z.string().min(1).max(200) }),
  z.object({ akcja: z.literal("usun"), nazwa: z.string().min(1).max(40) }),
  z.object({ akcja: z.literal("wyczysc") }),
]);

export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy bazy.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return Response.json({ ok: false, blad: "Brak sesji. Odśwież stronę i wpisz hasło." }, { status: 401 });
  }
  const dane = zadanie.safeParse(await req.json().catch(() => null));
  if (!dane.success) return Response.json({ ok: false, blad: "Niepoprawne dane." }, { status: 400 });

  try {
    const z = dane.data;
    const wynik =
      z.akcja === "imie"
        ? await zmienImie(z.imie)
        : z.akcja === "ustaw"
          ? await ustawFakt(z.nazwa, z.wartosc)
          : z.akcja === "usun"
            ? await usunFakt(z.nazwa)
            : await wyczyscProfil();
    return Response.json(wynik, { status: wynik.ok ? 200 : 400 });
  } catch (error) {
    console.error("Błąd profilu:", error);
    return Response.json({ ok: false, blad: "Baza danych nie odpowiada." }, { status: 503 });
  }
}
