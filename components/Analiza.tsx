"use client";

import { useState } from "react";
import type { WynikAnalizy } from "@/lib/analiza";

const KATEGORIE: Record<WynikAnalizy["category"], string> = {
  sales: "Oferta i cena (sales)",
  support: "Problem techniczny (support)",
  billing: "Płatność lub zwrot (billing)",
  unknown: "Nierozpoznana sprawa (unknown)",
};

export default function Analiza() {
  const [wiadomosc, setWiadomosc] = useState("");
  const [wynik, setWynik] = useState<WynikAnalizy | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [czekam, setCzekam] = useState(false);

  const mozna = wiadomosc.trim().length > 0 && !czekam;

  async function analizuj(e: React.FormEvent) {
    e.preventDefault();
    if (!mozna) return;

    setCzekam(true);
    setWynik(null);
    setBlad(null);

    try {
      const odpowiedz = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "analyze", wiadomosc: wiadomosc.trim() }),
      });
      const dane = await odpowiedz.json();

      if (odpowiedz.ok && dane.ok) setWynik(dane.wynik);
      else setBlad(dane.komunikat ?? "Analiza się nie udała.");
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setCzekam(false);
    }
  }

  return (
    <>
      <section className="messages" aria-label="Wynik analizy">
        {!wynik && !blad && !czekam && (
          <p className="empty">Wklej wiadomość klienta. Tu pojawi się wynik analizy.</p>
        )}
        {czekam && <p className="waiting">Analizuję…</p>}
        {blad && <p className="error">{blad}</p>}

        {wynik && (
          <dl className="analiza">
            <dt>Kategoria</dt>
            <dd>{KATEGORIE[wynik.category]}</dd>

            <dt>Priorytet</dt>
            <dd className={wynik.priority === "high" ? "pilne" : undefined}>
              {wynik.priority === "high" ? "Wysoki (high)" : "Normalny (normal)"}
            </dd>

            <dt>Szkic odpowiedzi</dt>
            <dd className="szkic">{wynik.draft}</dd>

            <dt>Status sprawdzenia</dt>
            <dd>
              {wynik.needs_review
                ? "Wymaga sprawdzenia przez pracownika"
                : "Bez uwag modelu, ale to nadal szkic"}
            </dd>
          </dl>
        )}
      </section>

      <form className="composer analiza-form" onSubmit={analizuj}>
        <textarea
          value={wiadomosc}
          onChange={(e) => setWiadomosc(e.target.value)}
          placeholder="Wklej wiadomość klienta…"
          aria-label="Wiadomość klienta"
          rows={4}
          maxLength={4000}
        />
        <button type="submit" disabled={!mozna}>
          {czekam ? "Czekam…" : "Analizuj"}
        </button>
      </form>
    </>
  );
}
