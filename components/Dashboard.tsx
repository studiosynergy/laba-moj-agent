"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";
import type { Dashboard as DaneDashboardu, Karta } from "@/lib/dashboard";

// Lekcja 4, W3: asystent podróży — pięć kart z godziną pobrania i podsumowanie od agenta.
type Dane = Extract<DaneDashboardu, { ok: true }>;
type Podsumowanie = { stan: "laduje" } | { stan: "ok"; tekst: string; model?: string } | { stan: "blad"; blad: string };

const KARTY_SZKIELET: { klucz: Karta["klucz"]; tytul: string; ikona: string }[] = [
  { klucz: "pogoda", tytul: "Pogoda", ikona: "🌤️" },
  { klucz: "waluty", tytul: "Waluta", ikona: "💱" },
  { klucz: "swieta", tytul: "Dni wolne", ikona: "📅" },
  { klucz: "wikipedia", tytul: "O mieście", ikona: "📚" },
  { klucz: "czas", tytul: "Czas na miejscu", ikona: "🕒" },
];

function zaTydzien() {
  return new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
}

function KartaWidok({ ikona, tytul, karta, laduje }: { ikona: string; tytul: string; karta?: Karta; laduje: boolean }) {
  const stan = laduje ? "laduje" : karta?.stan === "ok" ? "ok" : karta ? "brak" : "pusta";
  return (
    <article className={`karta karta-${stan}`} aria-busy={laduje}>
      <header>
        <span className="karta-tytul">
          {ikona} {tytul}
        </span>
        {stan === "ok" && <span className="status status-ok">OK</span>}
        {stan === "laduje" && <span className="status status-laduje">Ładuję…</span>}
        {stan === "brak" && <span className="status status-brak">Brak danych</span>}
      </header>
      {stan === "ok" && karta && (
        <>
          <p className="karta-wartosc">{karta.wartosc}</p>
          {karta.szczegoly?.map((s) => (
            <p key={s} className="karta-szczegol">
              {s}
            </p>
          ))}
          {karta.link && (
            <a href={karta.link} target="_blank" rel="noopener noreferrer">
              Czytaj w Wikipedii
            </a>
          )}
        </>
      )}
      {stan === "brak" && karta && (
        <>
          <p className="karta-wartosc karta-brak-tekst">Brak danych — spróbuj odświeżyć</p>
          <p className="karta-szczegol">Powód: {karta.blad}</p>
        </>
      )}
      {stan === "pusta" && <p className="karta-szczegol">Wpisz miasto i datę.</p>}
      {karta && !laduje && (
        <footer>
          {karta.zrodlo} · pobrano {karta.pobrano}
        </footer>
      )}
    </article>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [miasto, setMiasto] = useState("");
  const [data, setData] = useState(zaTydzien());
  const [dane, setDane] = useState<Dane | null>(null);
  const [blad, setBlad] = useState("");
  const [laduje, setLaduje] = useState(false);
  const [podsumowanie, setPodsumowanie] = useState<Podsumowanie | null>(null);

  async function podsumuj(d: Dane) {
    setPodsumowanie({ stan: "laduje" });
    try {
      const res = await fetch("/api/dashboard/podsumowanie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          miasto: d.miasto,
          data: d.data,
          karty: d.karty.map(({ tytul, stan, wartosc, szczegoly, zrodlo, blad }) => ({
            tytul, stan, wartosc, szczegoly, zrodlo, blad,
          })),
        }),
      });
      const j = await res.json().catch(() => ({}));
      setPodsumowanie(res.ok && j.ok ? { stan: "ok", tekst: j.tekst, model: j.model } : { stan: "blad", blad: j.blad ?? "Brak podsumowania." });
    } catch {
      setPodsumowanie({ stan: "blad", blad: "Brak połączenia z serwerem." });
    }
  }

  async function sprawdz(cel = miasto, dzien = data) {
    if (!cel.trim() || laduje) return;
    setLaduje(true);
    setBlad("");
    setPodsumowanie(null);
    try {
      const res = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ miasto: cel.trim(), data: dzien || undefined }),
      });
      if (res.status === 401) return router.refresh();
      const j = (await res.json().catch(() => ({ ok: false, blad: "Nieczytelna odpowiedź serwera." }))) as DaneDashboardu;
      if (!j.ok) {
        setDane(null);
        setBlad(j.blad);
        return;
      }
      setDane(j);
      void podsumuj(j);
    } catch {
      setBlad("Brak połączenia z serwerem.");
    } finally {
      setLaduje(false);
    }
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main className="chat dashboard">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>Asystent podróży</h1>
          <p className="podtytul">Pięć źródeł na jednym ekranie — każde z godziną pobrania</p>
        </div>
        <div className="akcje">
          <Link href="/" className="link">
            ← Czat
          </Link>
          <PrzelacznikTrybu />
          <button type="button" className="link" onClick={logout}>
            Wyjdź
          </button>
        </div>
      </header>

      <form
        className="composer dashboard-form"
        onSubmit={(e) => {
          e.preventDefault();
          void sprawdz();
        }}
      >
        <label className="pole">
          <span>Dokąd jedziesz?</span>
          <input value={miasto} onChange={(e) => setMiasto(e.target.value)} placeholder="np. Lizbona" maxLength={80} />
        </label>
        <label className="pole">
          <span>Kiedy?</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <button type="submit" disabled={!miasto.trim() || laduje}>
          {laduje ? "Sprawdzam…" : "Sprawdź"}
        </button>
        {dane && (
          <button type="button" className="drugi" disabled={laduje} onClick={() => void sprawdz(dane.miasto, dane.data)}>
            Odśwież
          </button>
        )}
      </form>

      {blad && <p className="error">{blad}</p>}

      {dane && !laduje && (
        <p className="cel">
          {dane.miasto}, {dane.kraj} · {dane.data}
        </p>
      )}

      <section className="karty" aria-label="Dane podróży">
        {KARTY_SZKIELET.map((s) => (
          <KartaWidok
            key={s.klucz}
            ikona={s.ikona}
            tytul={s.tytul}
            laduje={laduje}
            karta={dane?.karty.find((k) => k.klucz === s.klucz)}
          />
        ))}
      </section>

      {podsumowanie && (
        <section className="podsumowanie" aria-label="Podsumowanie od agenta">
          <strong>Podsumowanie od agenta</strong>
          {podsumowanie.stan === "laduje" && <p className="waiting">Agent czyta karty…</p>}
          {podsumowanie.stan === "ok" && (
            <>
              <p>{podsumowanie.tekst}</p>
              {podsumowanie.model && <small className="model">model: {podsumowanie.model}</small>}
            </>
          )}
          {podsumowanie.stan === "blad" && <p className="error">{podsumowanie.blad}</p>}
        </section>
      )}
    </main>
  );
}
