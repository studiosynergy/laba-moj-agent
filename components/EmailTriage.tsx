"use client";

import { useState } from "react";
import type { KartaTriage } from "@/lib/triage";

// Kopia listy z lib/triage.ts — import wartości wciągnąłby kod serwera (model, baza) do przeglądarki.
const PRIORYTETY = ["wysoki", "średni", "niski"] as const;

type Pozycja = { nr: number; karta: KartaTriage };

// W1 standard: od najwyższego priorytetu; przy tym samym priorytecie kolejność maili. Błędy na końcu.
function uloz(karty: KartaTriage[]): Pozycja[] {
  const waga = (k: KartaTriage) => (k.ok ? PRIORYTETY.indexOf(k.wynik.priorytet) : PRIORYTETY.length);
  return karty.map((karta, i) => ({ nr: i + 1, karta })).sort((a, b) => waga(a.karta) - waga(b.karta) || a.nr - b.nr);
}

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

  async function kopiuj(nr: number, szkic: string) {
    try {
      await navigator.clipboard.writeText(szkic);
      setSkopiowany(nr);
      setTimeout(() => setSkopiowany((s) => (s === nr ? null : s)), 2000);
    } catch {
      setBlad("Nie udało się skopiować. Zaznacz tekst szkicu ręcznie.");
    }
  }

  const licz = (p: (typeof PRIORYTETY)[number]) => karty?.filter((k) => k.ok && k.wynik.priorytet === p).length ?? 0;
  const bledy = karty?.filter((k) => !k.ok).length ?? 0;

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
        {karty && (
          <p className="triage-podsumowanie">
            <span className="status status-brak">wysoki: {licz("wysoki")}</span>
            <span className="status status-laduje">średni: {licz("średni")}</span>
            <span className="status status-ok">niski: {licz("niski")}</span>
            {bledy > 0 && <span className="status">bez wyniku: {bledy}</span>}
          </p>
        )}
        {karty &&
          uloz(karty).map(({ nr, karta: k }) =>
            k.ok ? (
              <article key={nr} className={`karta triage-karta priorytet-${k.wynik.priorytet}`}>
                <p className="karta-tytul">
                  Mail {nr}. {k.wynik.nadawca}
                </p>
                <p className="triage-temat">{k.wynik.temat || "(bez tematu)"}</p>
                <p className="etykiety">
                  <span className="etykieta">{k.wynik.kategoria}</span>
                  <span
                    className={`status ${k.wynik.priorytet === "wysoki" ? "status-brak" : k.wynik.priorytet === "średni" ? "status-laduje" : "status-ok"}`}
                  >
                    priorytet: {k.wynik.priorytet}
                  </span>
                </p>
                <p className="karta-szczegol">{k.wynik.uzasadnienie}</p>
                <p className="szkic triage-szkic">
                  {k.wynik.szkic.split(/(\[DO UZUPEŁNIENIA:[^\]]*\])/).map((czesc, i) =>
                    czesc.startsWith("[DO UZUPEŁNIENIA") ? (
                      <mark key={i} className="triage-znacznik">
                        {czesc}
                      </mark>
                    ) : (
                      czesc
                    ),
                  )}
                </p>
                {k.wynik.zrodla.length > 0 && (
                  <p className="karta-szczegol">📎 Źródło: {k.wynik.zrodla.join(", ")}</p>
                )}
                {k.uwaga && <p className="error">{k.uwaga}</p>}
                <button type="button" onClick={() => kopiuj(nr, k.wynik.szkic)}>
                  {skopiowany === nr ? "Skopiowano ✓" : "Kopiuj szkic"}
                </button>
              </article>
            ) : (
              <article key={nr} className="karta karta-brak triage-karta">
                <p className="karta-tytul">Mail {nr}. Nie udało się posortować</p>
                <p className="karta-szczegol">„{k.poczatek}…”</p>
                <p className="karta-brak-tekst">{k.komunikat}</p>
              </article>
            ),
          )}
      </section>
    </>
  );
}
