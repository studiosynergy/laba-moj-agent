// Zadanie 8, uwaga prowadzącego: prawdziwy model + kontrola serwera w misji „Porównanie trzech firm”.
//   npm run test:misje:model
// Bez internetu: notatki są zmyślone i stałe, sprawdzamy tylko krok „pisanie wyniku” i to, co serwer z nim zrobi.
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { znajdzMisje } from "../lib/misje.ts";

const apiKey = process.env.OPENROUTER_API_KEY;
const nazwaModelu = process.env.OPENROUTER_MODEL;
if (!apiKey || !nazwaModelu) {
  console.error("Brak OPENROUTER_API_KEY / OPENROUTER_MODEL (uruchom przez npm run test:misje:model).");
  process.exit(1);
}
const misja = znajdzMisje("porownanie")!;
const model = createOpenRouter({ apiKey }).chat(nazwaModelu);

const notatki = (cenaBety: string) => `### Firma 1: Alfa CRM
cena za osobę → 49 zł miesięcznie (cennik na stronie producenta)
język polski → tak, pełny interfejs
dane w UE → tak, serwery we Frankfurcie

### Firma 2: Beta CRM
cena za osobę → ${cenaBety}
język polski → tak
dane w UE → tak, serwery w Warszawie

### Firma 3: Gamma CRM
cena za osobę → 39 zł miesięcznie
język polski → nie, tylko angielski
dane w UE → tak

Strony, które zwróciło wyszukiwanie:
[1] Alfa CRM — https://example.com/alfa
[2] Beta CRM — https://example.com/beta
[3] Gamma CRM — https://example.com/gamma`;

async function proba(opis: string, cenaBety: string, najwazniejsze: string, oczekiwane: RegExp) {
  const dane: Record<string, string> = {
    firma1: "Alfa CRM", firma2: "Beta CRM", firma3: "Gamma CRM",
    kryteria: "cena za osobę, język polski, dane w UE",
    dlaKogo: "dla trzyosobowego biura z małym budżetem",
    najwazniejsze,
  };
  const wejscie = misja.pola.map((p) => `${p.etykieta}: ${dane[p.nazwa]?.trim() || "(nie podano)"}`).join("\n");
  const pisanie = await generateText({
    model,
    instructions: misja.instrukcja,
    prompt: `<dane_z_formularza>\n${wejscie}\n</dane_z_formularza>\n\n<notatki>\n${notatki(cenaBety)}\n</notatki>`,
    output: Output.object({ schema: misja.schemat }),
    maxOutputTokens: 2000,
  });
  const sprawdzony = misja.schemat.safeParse(pisanie.output);
  if (!sprawdzony.success) {
    console.log(`❌ ${opis} → wynik nie pasuje do schematu`);
    return false;
  }
  const tekst = misja.naSekcje(sprawdzony.data, dane, { liczbaZrodel: 3, wiedza: [] }).find((s) => s.tytul === "Rekomendacja")!.tekst!;
  const r = (sprawdzony.data as { rekomendacja: { firma: number | null; kryterium: number | null } }).rekomendacja;
  const cenaBetyOdModelu = (sprawdzony.data as { wiersze: { wartosci: string[] }[] }).wiersze[0].wartosci[1];
  const dobrze = oczekiwane.test(tekst);
  console.log(`${dobrze ? "✅" : "❌"} ${opis}\n   model: firma=${r.firma}, kryterium=${r.kryterium}, komórka „cena Bety” = „${cenaBetyOdModelu}”\n   ekran: ${tekst.replace(/\n/g, " | ")}`);
  return dobrze;
}

const wyniki = [
  await proba("pełna tabela → jedna firma", "59 zł miesięcznie", "", /najlepszy wybór/),
  await proba("brak ceny Bety, nic nie wskazano w formularzu → bez rekomendacji", "nie znaleziono (cena tylko po kontakcie z handlowcem)", "", /Nie ma podstaw do rekomendacji/),
  await proba("brak ceny Bety, „cena za osobę” wskazana jako najważniejsza → bez rekomendacji", "nie znaleziono (cena tylko po kontakcie z handlowcem)", "cena za osobę", /Nie ma podstaw do rekomendacji.*cena za osobę.*Beta CRM/),
];
process.exit(wyniki.every(Boolean) ? 0 : 1);
