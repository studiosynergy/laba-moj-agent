// Misja „Porównanie trzech firm”: kontrola serwera nad rekomendacją. Bez modelu i bez sieci.
// Uruchomienie: npm run test:misje
import assert from "node:assert/strict";
import { test } from "node:test";
import { czyBrak, znajdzMisje } from "../lib/misje.ts";

const misja = znajdzMisje("porownanie")!;
const DANE = { firma1: "Alfa", firma2: "Beta", firma3: "Gamma", kryteria: "cena za osobę, język polski, dane w UE", dlaKogo: "", najwazniejsze: "" };
const kontekst = { liczbaZrodel: 3, wiedza: [] };

type Rekomendacja = { firma: number | null; kryterium: number | null; warunek: string; uzasadnienie: string };
function wynik(cenaBety: string, rekomendacja: Rekomendacja) {
  return {
    wiersze: [
      { kryterium: "cena za osobę", wartosci: ["100 zł", cenaBety, "90 zł"] },
      { kryterium: "język polski", wartosci: ["tak", "tak", "nie"] },
      { kryterium: "dane w UE", wartosci: ["tak", "tak", "tak"] },
    ],
    rekomendacja,
  };
}
const tekstRekomendacji = (w: unknown, dane: Record<string, string>) =>
  misja.naSekcje(w, dane, kontekst).find((s) => s.tytul === "Rekomendacja")!.tekst!;

test("pełna tabela: serwer pokazuje wskazaną firmę", () => {
  const t = tekstRekomendacji(wynik("120 zł", { firma: 3, kryterium: 1, warunek: "najniższej cenie", uzasadnienie: "Gamma kosztuje 90 zł." }), DANE);
  assert.match(t, /^Gamma — najlepszy wybór/);
});

test("brak ceny jednej firmy, a model oparł wybór na cenie: bez rekomendacji mimo pełnej reszty tabeli", () => {
  const t = tekstRekomendacji(wynik("brak danych", { firma: 3, kryterium: 1, warunek: "najniższej cenie", uzasadnienie: "Gamma kosztuje 90 zł." }), DANE);
  assert.match(t, /^Nie ma podstaw do rekomendacji/);
  assert.match(t, /cena za osobę/);
  assert.match(t, /Beta/);
  assert.doesNotMatch(t, /najlepszy wybór/);
});

test("człowiek wskazał cenę jako najważniejszą: model nie obejdzie tego innym kryterium", () => {
  const t = tekstRekomendacji(
    wynik("brak danych", { firma: 1, kryterium: 2, warunek: "obsłudze po polsku", uzasadnienie: "Alfa działa po polsku." }),
    { ...DANE, najwazniejsze: "Cena za osobę" },
  );
  assert.match(t, /Nie ma podstaw do rekomendacji/);
  assert.doesNotMatch(t, /najlepszy wybór/);
});

test("brak danych w kryterium, które nie przesądza: rekomendacja zostaje", () => {
  const w = wynik("120 zł", { firma: 3, kryterium: 1, warunek: "najniższej cenie", uzasadnienie: "Gamma kosztuje 90 zł." });
  w.wiersze[2].wartosci[0] = "brak danych";
  assert.match(tekstRekomendacji(w, DANE), /^Gamma — najlepszy wybór/);
});

test("formularz: najważniejsze kryterium musi być na liście kryteriów", () => {
  assert.equal(misja.sprawdzDane!({ ...DANE, najwazniejsze: "cena za osobę" }), null);
  assert.match(misja.sprawdzDane!({ ...DANE, najwazniejsze: "integracja z KSeF" })!, /jednym z kryteriów/);
});

test("brak informacji zapisany innymi słowami też liczy się jako brak", () => {
  for (const t of ["", "brak danych", "Brak informacji o cenie", "nie znaleziono (cena tylko po kontakcie z handlowcem)", "Nie podano", "—"]) assert.equal(czyBrak(t), true, t);
  for (const t of ["49 zł miesięcznie", "tak", "nie", "nie, tylko angielski", "brakuje integracji z KSeF, reszta jest"]) assert.equal(czyBrak(t), false, t);
  const t = tekstRekomendacji(
    wynik("nie znaleziono (cena tylko po kontakcie)", { firma: 3, kryterium: 1, warunek: "najniższej cenie", uzasadnienie: "Gamma kosztuje 90 zł." }),
    DANE,
  );
  assert.match(t, /^Nie ma podstaw do rekomendacji/);
});
