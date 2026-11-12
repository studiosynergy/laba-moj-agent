import { szukajMiast } from "@/lib/zrodla";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";

// Lekcja 4, W3: podpowiedzi miast do listy wyboru na dashboardzie.
// Granice: tylko po zalogowaniu, fraza 2–80 znaków, najwyżej 6 wyników, tylko potrzebne pola.
export async function GET(req: Request) {
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return new Response("Brak sesji.", { status: 401 });
  }
  const fraza = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (fraza.length < 2 || fraza.length > 80) return Response.json({ ok: true, miasta: [] });
  try {
    const miasta = (await szukajMiast(fraza)).map(({ id, nazwa, region, kraj, populacja }) => ({
      id, nazwa, region, kraj, populacja,
    }));
    return Response.json({ ok: true, miasta });
  } catch (e) {
    console.error("Podpowiedzi miast:", e);
    return Response.json({ ok: false, blad: "Wyszukiwarka miast nie odpowiada." }, { status: 502 });
  }
}
