"use client";

import { useState } from "react";
import type { OpisPubliczny } from "@/lib/misje";
import type { WynikMisji } from "@/lib/misje-wykonanie";

type Sukces = Extract<WynikMisji, { ok: true }>;

function dataWykonania(iso: string) {
  return new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "long", timeStyle: "short" });
}

// W2 dla szybkich: wynik jako zwykły tekst do wklejenia w mail albo notatkę.
function jakoTekst(nazwa: string, w: Sukces, internet: boolean) {
  const linie: string[] = [nazwa.toUpperCase(), ""];
  for (const s of w.sekcje) {
    linie.push(s.tytul);
    if (s.tekst) linie.push(s.tekst);
    if (s.punkty) linie.push(...s.punkty.map((p) => `- ${p}`));
    if (s.tabela) {
      linie.push(`Kryterium | ${s.tabela.kolumny.join(" | ")}`);
      linie.push(...s.tabela.wiersze.map((r) => `${r.naglowek} | ${r.komorki.join(" | ")}`));
    }
    linie.push("");
  }
  if (internet) {
    linie.push("Źródła");
    linie.push(...(w.zrodla.length ? w.zrodla.map((z, i) => `[${i + 1}] ${z.tytul} — ${z.url}`) : ["Wyszukiwanie nie zwróciło żadnych stron."]));
    linie.push("");
  }
  linie.push(`Misja wykonana: ${dataWykonania(w.wykonano)}`);
  return linie.join("\n");
}

// Lekcja 8, W2: wybór misji z listy, formularz z jej pól, wynik w sekcjach + prawdziwe źródła.
export default function Misje({ misje }: { misje: OpisPubliczny[] }) {
  const [wybrana, setWybrana] = useState(misje[0]?.id ?? "");
  const [dane, setDane] = useState<Record<string, string>>({});
  const [wynik, setWynik] = useState<WynikMisji | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [czekam, setCzekam] = useState(false);

  const misja = misje.find((m) => m.id === wybrana);
  const kompletne = misja?.pola.every((p) => p.opcjonalne || (dane[p.nazwa] ?? "").trim()) ?? false;
  const [skopiowano, setSkopiowano] = useState(false);

  async function kopiuj() {
    if (!misja || !wynik?.ok) return;
    try {
      await navigator.clipboard.writeText(jakoTekst(misja.nazwa, wynik, misja.internet));
      setSkopiowano(true);
      setTimeout(() => setSkopiowano(false), 2000);
    } catch {
      setBlad("Nie udało się skopiować. Zaznacz wynik ręcznie.");
    }
  }

  function wybierz(id: string) {
    if (czekam) return;
    setWybrana(id);
    setDane({});
    setWynik(null);
    setBlad(null);
  }

  async function uruchom(e: React.FormEvent) {
    e.preventDefault();
    if (!misja || !kompletne || czekam) return;
    setCzekam(true);
    setBlad(null);
    setWynik(null);
    try {
      const odp = await fetch("/api/misje", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          misja: misja.id,
          dane: Object.fromEntries(misja.pola.map((p) => [p.nazwa, dane[p.nazwa] ?? ""])),
        }),
      });
      if (odp.status === 401) {
        setBlad("Sesja wygasła. Zaloguj się ponownie.");
        return;
      }
      const json = await odp.json().catch(() => null);
      if (json?.ok) setWynik(json);
      else setBlad(json?.komunikat ?? "Misja się nie udała. Spróbuj ponownie.");
    } catch {
      setBlad("Brak połączenia z serwerem albo misja trwała za długo. Spróbuj ponownie.");
    } finally {
      setCzekam(false);
    }
  }

  return (
    <>
      <nav className="misje-lista" aria-label="Lista misji">
        {misje.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`misja-wybor ${m.id === wybrana ? "aktywna" : ""}`}
            onClick={() => wybierz(m.id)}
            disabled={czekam}
          >
            <strong>{m.nazwa}</strong>
            <span>{m.opis}</span>
          </button>
        ))}
      </nav>

      {misja?.kontrakt && (
        <details className="misja-kontrakt">
          <summary>Kontrakt misji „{misja.nazwa}” — rozwiń</summary>
          <dl>
            <dt>Cel</dt>
            <dd>{misja.kontrakt.cel}</dd>
            <dt>Narzędzia</dt>
            <dd>{misja.kontrakt.narzedzia}</dd>
            <dt>Wynik</dt>
            <dd>{misja.kontrakt.wynik}</dd>
            <dt>Sprawdź przed użyciem</dt>
            <dd>{misja.kontrakt.kontrola}</dd>
          </dl>
        </details>
      )}

      {misja && (
        <form className="triage-form misja-form" onSubmit={uruchom}>
          {misja.pola.map((p) => (
            <label key={p.nazwa} className="pole">
              {p.etykieta} (do {p.max} znaków)
              {p.wielolinijkowe ? (
                <textarea
                  value={dane[p.nazwa] ?? ""}
                  onChange={(e) => setDane({ ...dane, [p.nazwa]: e.target.value })}
                  maxLength={p.max}
                  placeholder={p.podpowiedz}
                  rows={8}
                />
              ) : (
                <input
                  value={dane[p.nazwa] ?? ""}
                  onChange={(e) => setDane({ ...dane, [p.nazwa]: e.target.value })}
                  maxLength={p.max}
                  placeholder={p.podpowiedz}
                />
              )}
            </label>
          ))}
          <button type="submit" disabled={czekam || !kompletne}>
            {czekam ? "Agent pracuje…" : "Uruchom misję"}
          </button>
        </form>
      )}

      <section className="triage-wyniki" aria-label="Wynik misji">
        {czekam && (
          <p className="waiting">Agent pracuje… {misja?.internet ? "Szuka w internecie i pisze — to może potrwać do minuty." : ""}</p>
        )}
        {blad && <p className="error">{blad}</p>}
        {wynik?.ok && (
          <article className="karta misja-wynik">
            {wynik.sekcje.map((s) => (
              <section key={s.tytul}>
                <h2>{s.tytul}</h2>
                {s.tekst && <p>{s.tekst}</p>}
                {s.tabela && (
                  <div className="misja-tabela-ramka">
                    <table className="misja-tabela">
                      <thead>
                        <tr>
                          <th>Kryterium</th>
                          {s.tabela.kolumny.map((k) => (
                            <th key={k}>{k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.tabela.wiersze.map((w) => (
                          <tr key={w.naglowek}>
                            <th>{w.naglowek}</th>
                            {w.komorki.map((c, i) => (
                              <td key={i} className={c === "brak danych" ? "brak-danych" : undefined}>
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {s.punkty && (
                  <ul>
                    {s.punkty.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            {misja?.internet && (
              <section>
                <h2>Źródła</h2>
                {wynik.zrodla.length > 0 ? (
                  <ol>
                    {wynik.zrodla.map((z) => (
                      <li key={z.url}>
                        <a href={z.url} target="_blank" rel="noopener noreferrer">
                          {z.tytul}
                        </a>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>Wyszukiwanie nie zwróciło żadnych stron.</p>
                )}
              </section>
            )}
            <p className="model">Misja wykonana: {dataWykonania(wynik.wykonano)}</p>
            <button type="button" className="misja-kopiuj" onClick={kopiuj}>
              {skopiowano ? "Skopiowano ✓" : "Kopiuj jako tekst"}
            </button>
          </article>
        )}
      </section>
    </>
  );
}
