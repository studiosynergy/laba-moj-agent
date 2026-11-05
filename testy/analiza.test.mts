// Testy walidacji i obsługi błędów. Działają lokalnie, bez wywoływania prawdziwego modelu.
// Uruchomienie: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";
import { analizujWiadomosc, wynikAnalizySchema } from "../lib/analiza.ts";

const dane = (plik: string) =>
  JSON.parse(readFileSync(new URL(`./dane/${plik}`, import.meta.url), "utf8"));

const POPRAWNY = {
  category: "sales",
  priority: "normal",
  draft: "Konsultacja online trwa 45 minut i kosztuje 150 zł brutto.",
  needs_review: false,
};

// Kontrolowana odpowiedź modelu: tekst i powód zakończenia ustawiamy sami.
function model(tekst: string, powod: "stop" | "length" | "content-filter" = "stop") {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: tekst ? [{ type: "text" as const, text: tekst }] : [],
      finishReason: { unified: powod, raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

function bladDostawcy(statusCode: number, responseBody: string) {
  return new MockLanguageModelV4({
    doGenerate: async () => {
      throw new APICallError({
        message: "błąd testowy",
        url: "https://example.test",
        requestBodyValues: {},
        statusCode,
        responseBody,
        isRetryable: false,
      });
    },
  });
}

test("schemat w kodzie jest taki sam jak schemat z materiałów", () => {
  const { $schema, ...zKodu } = z.toJSONSchema(wynikAnalizySchema);
  assert.ok($schema);
  assert.deepEqual(zKodu, dane("schemat_wyniku.json"));
});

test("cztery niepoprawne wyniki z materiałów są odrzucane przez schemat", () => {
  const przyklady = dane("niepoprawne_wyniki.json");
  assert.equal(przyklady.length, 4);
  for (const przyklad of przyklady) {
    assert.equal(wynikAnalizySchema.safeParse(przyklad).success, false, JSON.stringify(przyklad));
  }
});

test("każdy niepoprawny wynik od modelu kończy się błędem, nie wynikiem", async () => {
  for (const przyklad of dane("niepoprawne_wyniki.json")) {
    const rezultat = await analizujWiadomosc(model(JSON.stringify(przyklad)), "test");
    assert.deepEqual(
      { ok: rezultat.ok, kod: !rezultat.ok && rezultat.kod },
      { ok: false, kod: "format" },
      JSON.stringify(przyklad),
    );
  }
});

test("poprawny wynik przechodzi bez zmian", async () => {
  const rezultat = await analizujWiadomosc(model(JSON.stringify(POPRAWNY)), "Ile to kosztuje?");
  assert.deepEqual(rezultat, { ok: true, wynik: POPRAWNY });
});

test("tekst zamiast JSON daje błąd formatu", async () => {
  const rezultat = await analizujWiadomosc(model("Konsultacja kosztuje 150 zł."), "test");
  assert.equal(rezultat.ok === false && rezultat.kod, "format");
});

test("ucięta odpowiedź daje błąd przerwania, także gdy JSON się urywa", async () => {
  for (const tekst of [JSON.stringify(POPRAWNY).slice(0, 30), JSON.stringify(POPRAWNY)]) {
    const rezultat = await analizujWiadomosc(model(tekst, "length"), "test");
    assert.equal(rezultat.ok === false && rezultat.kod, "przerwana", tekst);
  }
});

test("blokada treści i pusta odpowiedź dają błąd odmowy", async () => {
  const filtr = await analizujWiadomosc(model("", "content-filter"), "test");
  assert.equal(filtr.ok === false && filtr.kod, "odmowa");

  const pusta = await analizujWiadomosc(model(""), "test");
  assert.equal(pusta.ok === false && pusta.kod, "odmowa");
});

test("błąd dostawcy i brak obsługi trybu mają osobne komunikaty", async () => {
  const klucz = await analizujWiadomosc(bladDostawcy(401, "User not found"), "test");
  assert.equal(klucz.ok === false && klucz.kod, "dostawca");

  const tryb = await analizujWiadomosc(
    bladDostawcy(400, "This model does not support response_format json_schema"),
    "test",
  );
  assert.equal(tryb.ok === false && tryb.kod, "brak_obslugi");
});
