"use client";

import { useState } from "react";
import type { KartaTriage } from "@/lib/triage";

// Lekcja 8, W1: wklejone maile → karty. Żadnego „Wyślij”: szkic tylko się kopiuje.
export default function EmailTriage() {
  const [tekst, setTekst] = useState("");
  const [karty, setKarty] = useState<KartaTriage[] | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [czekam, setCzekam] = useState(false);
  const [skopiowany, setSkopiowany] = useState<number | null>(null);

  async function posortuj(e: React.FormEvent) {
    e.preventDefault();
    if (!tekst.trim() || czekam) return;
    setCzekam(true);
    setBlad(null);
    setKarty(null);
    try {
      const odp = await fetch("/api/email-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tekst }),
      });
      if (odp.status === 401) {
        setBlad("Sesja wygasła. Zaloguj się ponownie.");
        return;
      }
      const dane = await odp.json().catch(() => null);
      if (!odp.ok || !dane?.ok) setBlad(dane?.komunikat ?? "Sortowanie się nie udało. Spróbuj ponownie.");
      else setKarty(dane.karty);
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setCzekam(false);
    }
  }

  async function kopiuj(i: number, szkic: string) {
    try {
      await navigator.clipboard.writeText(szkic);
      setSkopiowany(i);
      setTimeout(() => setSkopiowany((s) => (s === i ? null : s)), 2000);
    } catch {
      setBlad("Nie udało się skopiować. Zaznacz tekst szkicu ręcznie.");
    }
  }

  return (
    <>
      <form className="triage-form" onSubmit={posortuj}>
        <textarea
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          placeholder={"Wklej maile. Oddziel je linią z samymi trzema myślnikami:\n---"}
          aria-label="Maile do posortowania"
          rows={12}
        />
        <button type="submit" disabled={czekam || !tekst.trim()}>
          {czekam ? "Agent sortuje…" : "Posortuj"}
        </button>
      </form>

      <section className="triage-wyniki" aria-label="Wyniki triage">
        {czekam && <p className="waiting">Agent sortuje…</p>}
        {blad && <p className="error">{blad}</p>}
        {karty?.map((k, i) =>
          k.ok ? (
            <article key={i} className={`karta triage-karta priorytet-${k.wynik.priorytet}`}>
              <p className="karta-tytul">
                {i + 1}. {k.wynik.nadawca}
              </p>
              <p className="triage-temat">{k.wynik.temat || "(bez tematu)"}</p>
              <p className="etykiety">
                <span className="etykieta">{k.wynik.kategoria}</span>
                <span className={`status ${k.wynik.priorytet === "wysoki" ? "status-brak" : k.wynik.priorytet === "średni" ? "status-laduje" : "status-ok"}`}>
                  priorytet: {k.wynik.priorytet}
                </span>
              </p>
              <p className="karta-szczegol">{k.wynik.uzasadnienie}</p>
              <p className="szkic triage-szkic">{k.wynik.szkic}</p>
              <button type="button" onClick={() => kopiuj(i, k.wynik.szkic)}>
                {skopiowany === i ? "Skopiowano ✓" : "Kopiuj szkic"}
              </button>
            </article>
          ) : (
            <article key={i} className="karta karta-brak triage-karta">
              <p className="karta-tytul">{i + 1}. Nie udało się posortować</p>
              <p className="karta-szczegol">„{k.poczatek}…”</p>
              <p className="karta-brak-tekst">{k.komunikat}</p>
            </article>
          ),
        )}
      </section>
    </>
  );
}
