import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Bezpieczne pobieranie obrazków z internetu (narzędzie pobierzObraz).
// Granice pilnuje kod, nie instrukcja dla modelu:
// - tylko https, bez adresów wewnętrznych (localhost, sieć domowa i firmowa),
// - tylko PNG, JPG, WEBP, SVG, najwyżej 2 MB, limit czasu 8 s na zapytanie,
// - najwyżej 3 przekierowania, każde sprawdzane od nowa,
// - najwyżej 3 obrazki z jednej strony.
const TYPY_OBRAZOW = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
const MAX_OBRAZ_B = 2 * 1024 * 1024;
const MAX_STRONA_B = 2 * 1024 * 1024;
const LIMIT_CZASU_MS = 8000;
const MAX_PRZEKIEROWAN = 3;
const MAX_OBRAZKOW = 3;

function adresPrywatny(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return adresPrywatny(v6.slice(7));
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

// Rzuca błąd z czytelnym komunikatem, gdy adres nie spełnia zasad.
async function sprawdzAdres(adres: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(adres);
  } catch {
    throw new Error("To nie jest poprawny adres strony.");
  }
  if (url.protocol !== "https:") throw new Error("Pobieram tylko z adresów https.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Nie pobieram z adresów wewnętrznych.");
  }
  const adresy = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (adresy.length === 0) throw new Error("Nie znalazłem takiej strony.");
  if (adresy.some((a) => adresPrywatny(a.address))) throw new Error("Nie pobieram z adresów wewnętrznych.");
  return url;
}

// Pobiera adres, ręcznie obsługując przekierowania (każde sprawdzane osobno).
async function pobierz(adres: string): Promise<{ res: Response; url: URL }> {
  let url = await sprawdzAdres(adres);
  for (let i = 0; i <= MAX_PRZEKIEROWAN; i++) {
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (laba-kurs-agent)" },
      signal: AbortSignal.timeout(LIMIT_CZASU_MS),
    });
    const dalej = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && dalej) {
      url = await sprawdzAdres(new URL(dalej, url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`Strona odpowiedziała błędem (kod ${res.status}).`);
    return { res, url };
  }
  throw new Error("Za dużo przekierowań.");
}

// Czyta treść z limitem rozmiaru (nie ufamy nagłówkowi Content-Length).
async function czytajZLimitem(res: Response, limit: number): Promise<Uint8Array> {
  const zadeklarowany = Number(res.headers.get("content-length") ?? 0);
  if (zadeklarowany > limit) throw new Error("Plik jest za duży (limit 2 MB).");
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const kawalki: Uint8Array[] = [];
  let razem = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    razem += value.length;
    if (razem > limit) {
      await reader.cancel();
      throw new Error("Plik jest za duży (limit 2 MB).");
    }
    kawalki.push(value);
  }
  const wynik = new Uint8Array(razem);
  let pozycja = 0;
  for (const k of kawalki) {
    wynik.set(k, pozycja);
    pozycja += k.length;
  }
  return wynik;
}

function typTresci(res: Response) {
  return (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
}

async function pobierzJedenObraz(adres: string) {
  const { res, url } = await pobierz(adres);
  const typ = typTresci(res);
  if (!TYPY_OBRAZOW.includes(typ)) throw new Error("To nie jest obsługiwany obrazek.");
  const dane = await czytajZLimitem(res, MAX_OBRAZ_B);
  return { dataUrl: `data:${typ};base64,${Buffer.from(dane).toString("base64")}`, zrodlo: url.toString() };
}

// Wyciąga z HTML kandydatów na obrazki: <img> i og:image.
function znajdzObrazki(html: string, baza: URL, szukaj?: string) {
  const kandydaci: { adres: string; opis: string; punkty: number }[] = [];
  const klucz = szukaj?.toLowerCase().trim();
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
  if (og) kandydaci.push({ adres: og, opis: "obraz strony (og:image)", punkty: 1 });
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    if (!src || src.startsWith("data:")) continue;
    const alt = tag.match(/\salt=["']([^"']*)["']/i)?.[1] ?? "";
    const tekst = `${src} ${alt} ${tag.match(/\sclass=["']([^"']*)["']/i)?.[1] ?? ""}`.toLowerCase();
    let punkty = 0;
    if (klucz && tekst.includes(klucz)) punkty += 3;
    if (tekst.includes("logo")) punkty += klucz === "logo" ? 3 : 1;
    if (/decorator|sprite|pixel|tracking|icon-/.test(tekst)) punkty -= 3;
    kandydaci.push({ adres: src, opis: alt || "obrazek ze strony", punkty });
  }
  const widziane = new Set<string>();
  return kandydaci
    .map((k) => ({ ...k, adres: new URL(k.adres, baza).toString() }))
    .filter((k) => !widziane.has(k.adres) && widziane.add(k.adres))
    .sort((a, b) => b.punkty - a.punkty);
}

export type PobraneObrazy =
  | { ok: true; strona: string; obrazy: { dataUrl: string; zrodlo: string; opis: string }[] }
  | { ok: false; blad: string };

export async function pobierzObrazy(adres: string, szukaj?: string): Promise<PobraneObrazy> {
  try {
    const { res, url } = await pobierz(adres);
    const typ = typTresci(res);

    // Adres prowadzi wprost do obrazka.
    if (TYPY_OBRAZOW.includes(typ)) {
      const dane = await czytajZLimitem(res, MAX_OBRAZ_B);
      return {
        ok: true,
        strona: url.toString(),
        obrazy: [{ dataUrl: `data:${typ};base64,${Buffer.from(dane).toString("base64")}`, zrodlo: url.toString(), opis: "obrazek" }],
      };
    }
    if (typ !== "text/html") return { ok: false, blad: "Pod tym adresem nie ma strony ani obrazka." };

    const html = new TextDecoder().decode(await czytajZLimitem(res, MAX_STRONA_B));
    const kandydaci = znajdzObrazki(html, url, szukaj);
    const obrazy: { dataUrl: string; zrodlo: string; opis: string }[] = [];
    for (const k of kandydaci) {
      if (obrazy.length >= MAX_OBRAZKOW) break;
      try {
        const obraz = await pobierzJedenObraz(k.adres);
        obrazy.push({ ...obraz, opis: k.opis });
      } catch {
        // Pomijamy obrazek, który nie spełnia zasad, i próbujemy kolejny.
      }
    }
    if (obrazy.length === 0) return { ok: false, blad: "Na tej stronie nie znalazłem obrazków, które mogę pobrać." };
    return { ok: true, strona: url.toString(), obrazy };
  } catch (error) {
    const tekst = error instanceof Error ? error.message : "";
    if (error instanceof Error && error.name === "TimeoutError") {
      return { ok: false, blad: "Strona nie odpowiedziała na czas." };
    }
    return { ok: false, blad: tekst || "Nie udało się pobrać obrazka." };
  }
}
