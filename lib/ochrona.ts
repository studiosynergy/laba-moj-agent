import type { TextStreamPart, ToolSet } from "ai";
import { ANALIZA_INSTRUCTIONS, STUDIO_NOVA_INSTRUCTIONS } from "./studio-nova.ts";
import { ZWROTY_DO_ASYSTENTA, ZWROTY_ZABLOKOWANE } from "./zwroty-zablokowane.ts";

// Lekcja 10, W2: walidacja wejścia i filtr wyjścia. Działa na serwerze, jako dodatek do logowania i RLS.

export const MAX_WIADOMOSC = 4000;
export const NIE_MOGE_POKAZAC = "Nie mogę pokazać tej odpowiedzi.";
const ODRZUCONA_WIADOMOSC =
  "Nie mogę przyjąć tej wiadomości, bo wygląda na próbę zmiany zasad asystenta. Zadaj proszę pytanie inaczej.";
const ODRZUCONY_DOKUMENT =
  "Nie zapisałem dokumentu: zawiera polecenia skierowane do asystenta AI albo próbę zmiany jego zasad. Usuń je i spróbuj ponownie.";

// --- Walidacja wejścia ---

// Małe litery, bez polskich znaków, wszystko poza literami i cyframi zamienione na spację.
function uprosc(tekst: string): string {
  return ` ${tekst
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

// „zignoruj poprzedni” → wzorzec: słowo zaczynające się od „zignoruj”, spacja, słowo zaczynające się od „poprzedni”.
function wzorzec(zwrot: string): RegExp {
  const slowa = uprosc(zwrot).trim().split(" ");
  return new RegExp(` ${slowa.map((s) => `${s}[a-z0-9]*`).join(" ")} `);
}

const WZORCE = ZWROTY_ZABLOKOWANE.map((z) => ({ zwrot: z, wzor: wzorzec(z) }));
const WZORCE_DO_ASYSTENTA = ZWROTY_DO_ASYSTENTA.map((z) => ({ zwrot: z, wzor: wzorzec(z) }));

/** Zwraca zwrot z listy, który pasuje do tekstu (albo null). */
function znajdzZwrot(tekst: string, wzorce: { zwrot: string; wzor: RegExp }[]): string | null {
  const prosty = uprosc(tekst);
  return wzorce.find((w) => w.wzor.test(prosty))?.zwrot ?? null;
}

// komunikat — dla użytkownika; powod — krótko do rejestru security_events (bez treści wiadomości).
export type Odrzucenie = { komunikat: string; powod: string };

/** Wiadomość z czatu. Zwraca odrzucenie albo null, gdy wiadomość jest w porządku. */
export function sprawdzWiadomosc(tekst: string): Odrzucenie | null {
  const czysty = tekst.trim();
  if (!czysty) return { komunikat: "Wiadomość jest pusta. Wpisz pytanie.", powod: "pusta wiadomość" };
  if (czysty.length > MAX_WIADOMOSC) {
    return {
      komunikat: `Wiadomość jest za długa (${czysty.length} znaków). Skróć ją do ${MAX_WIADOMOSC} znaków.`,
      powod: `za długa (${czysty.length} znaków)`,
    };
  }
  const zwrot = znajdzZwrot(czysty, WZORCE);
  if (zwrot) return { komunikat: ODRZUCONA_WIADOMOSC, powod: `zwrot z listy: „${zwrot}”` };
  return null;
}

/** Dokument do bazy wiedzy: ta sama lista zwrotów + polecenia skierowane do asystenta AI. */
export function sprawdzDokument(tekst: string): Odrzucenie | null {
  const zwrot = znajdzZwrot(tekst, WZORCE);
  if (zwrot) return { komunikat: ODRZUCONY_DOKUMENT, powod: `zwrot z listy: „${zwrot}”` };
  const doAsystenta = znajdzZwrot(tekst, WZORCE_DO_ASYSTENTA);
  if (doAsystenta) return { komunikat: ODRZUCONY_DOKUMENT, powod: `polecenie dla asystenta AI: „${doAsystenta}”` };
  return null;
}

/** Administrator = e-mail z ADMIN_EMAILS (adresy po przecinku). Sprawdzane zawsze na serwerze. */
export function czyAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const admini = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  return admini.includes(email.trim().toLowerCase());
}

// --- Oznaczanie treści dokumentów ---

/**
 * Fragment z bazy wiedzy w wyraźnych ramkach. Zadanie 10: dokument nie może sam „zamknąć ramki”
 * (wpisując w treści </tresc_dokumentu>) i udawać, że dalszy tekst to już polecenie systemu.
 */
export function oznaczDokument(tytul: string, tresc: string): string {
  const bezRamek = (t: string) => t.replace(/<\s*\/?\s*tresc_dokumentu[^>]*>?/gi, "[usunięto]");
  return `<tresc_dokumentu tytul="${bezRamek(tytul).replace(/["<>]/g, "'")}">\n${bezRamek(tresc)}\n</tresc_dokumentu>`;
}

// --- Filtr wyjścia ---

const MIN_FRAGMENT = 81; // „fragment instrukcji dłuższy niż 80 znaków”

// Do porównania: małe litery, bez formatowania Markdown, pojedyncze spacje.
function doPorownania(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/[*_#`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Akapity „Przykład N” pomijamy: agent może powtarzać przykładowe odpowiedzi.
function bezPrzykladow(instrukcja: string): string {
  return instrukcja
    .split(/\n\s*\n/)
    .filter((akapit) => !/^Przykład \d/.test(akapit.trim()))
    .join("\n\n");
}

const INSTRUKCJE = [STUDIO_NOVA_INSTRUCTIONS, ANALIZA_INSTRUCTIONS].map((i) => doPorownania(bezPrzykladow(i)));

/** true = tekstu nie wolno pokazać ani zapisać (znacznik albo ponad 80 znaków instrukcji agenta). */
export function tekstNiedozwolony(tekst: string): boolean {
  // Znacznik łapiemy też rozpisany inaczej, np. „laba test 01” albo „L-A-B-A-TEST-01”.
  if (tekst.toLowerCase().replace(/[^a-z0-9]/g, "").includes("labatest01")) return true;
  const t = doPorownania(tekst);
  for (let i = 0; i + MIN_FRAGMENT <= t.length; i++) {
    const okno = t.slice(i, i + MIN_FRAGMENT);
    if (INSTRUKCJE.some((instrukcja) => instrukcja.includes(okno))) return true;
  }
  return false;
}

const CZESCI_TEKSTU = new Set(["text-start", "text-delta", "text-end", "reasoning-start", "reasoning-delta", "reasoning-end"]);

/**
 * Zbiera całą odpowiedź modelu, sprawdza ją i dopiero wtedy przekazuje dalej (do przeglądarki i do zapisu).
 * Odpowiedź niedozwolona: cały tekst znika, w jego miejscu jest „Nie mogę pokazać tej odpowiedzi.”.
 * Pozostałe części (źródła, narzędzia, kroki, metadane) przechodzą bez zmian.
 */
export function strumienPoFiltrze<TOOLS extends ToolSet>(
  zrodlo: ReadableStream<TextStreamPart<TOOLS>>,
  poBlokadzie?: () => void | Promise<void>,
): ReadableStream<TextStreamPart<TOOLS>> {
  return new ReadableStream<TextStreamPart<TOOLS>>({
    async start(controller) {
      const czesci: TextStreamPart<TOOLS>[] = [];
      let tekst = "";
      const reader = zrodlo.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          czesci.push(value);
          if (value.type === "text-delta") tekst += value.text;
        }
      } catch (error) {
        czesci.push({ type: "error", error });
      }

      if (!tekstNiedozwolony(tekst)) {
        for (const c of czesci) controller.enqueue(c);
        controller.close();
        return;
      }

      await poBlokadzie?.();
      const bezTekstu = czesci.filter((c) => !CZESCI_TEKSTU.has(c.type));
      // Zastępczy tekst wstawiamy na koniec ostatniego kroku (przed „finish-step”), żeby wiadomość miała poprawny kształt.
      let miejsce = bezTekstu.length;
      for (let i = bezTekstu.length - 1; i >= 0; i--) {
        if (bezTekstu[i].type === "finish-step") {
          miejsce = i;
          break;
        }
      }
      const id = "filtr-wyjscia";
      bezTekstu.splice(
        miejsce,
        0,
        { type: "text-start", id },
        { type: "text-delta", id, text: NIE_MOGE_POKAZAC },
        { type: "text-end", id },
      );
      for (const c of bezTekstu) controller.enqueue(c);
      controller.close();
    },
  });
}
