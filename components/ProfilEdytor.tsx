"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
// Tylko typ — kod lib/profil.ts (z kluczem do bazy) nie trafia do przeglądarki.
import type { Profil } from "@/lib/profil";

// Ładna nazwa pola: „ulubione_jedzenie” → „ulubione jedzenie”.
const etykieta = (klucz: string) => klucz.replace(/_/g, " ");

export default function ProfilEdytor({ profil }: { profil: Profil | null }) {
  const router = useRouter();
  const [imie, setImie] = useState(profil?.name ?? "");
  // Tylko to, co osoba właśnie zmienia. Reszta pól pokazuje wartość z bazy, więc świeżo dodana preferencja nie jest pusta.
  const [edycje, setEdycje] = useState<Record<string, string>>({});
  const [nowaNazwa, setNowaNazwa] = useState("");
  const [nowaWartosc, setNowaWartosc] = useState("");
  const [komunikat, setKomunikat] = useState<{ blad: boolean; tekst: string } | null>(null);
  const [zajety, setZajety] = useState(false);

  const preferencje = Object.entries(profil?.preferences ?? {});
  const pusty = !profil?.name && preferencje.length === 0;

  async function wyslij(dane: object, sukces: string) {
    setZajety(true);
    setKomunikat(null);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dane),
      });
      const wynik = await res.json().catch(() => ({ ok: false, blad: "Błąd serwera." }));
      setKomunikat(wynik.ok ? { blad: false, tekst: sukces } : { blad: true, tekst: wynik.blad });
      if (wynik.ok) router.refresh();
    } catch {
      setKomunikat({ blad: true, tekst: "Brak połączenia z serwerem." });
    } finally {
      setZajety(false);
    }
  }

  return (
    <section className="profil-edytor">
      {komunikat && <p className={komunikat.blad ? "error" : "zalacznik"}>{komunikat.tekst}</p>}
      {pusty && <p className="empty">Profil jest pusty. Powiedz agentowi coś o sobie albo dodaj to tutaj.</p>}

      <form
        className="pole-profilu"
        onSubmit={(e) => {
          e.preventDefault();
          wyslij({ akcja: "imie", imie }, imie.trim() ? "Imię zapisane." : "Imię usunięte.");
        }}
      >
        <label htmlFor="imie">Imię</label>
        <input id="imie" value={imie} maxLength={60} onChange={(e) => setImie(e.target.value)} placeholder="np. Bartek" />
        <button type="submit" disabled={zajety}>Zapisz</button>
      </form>

      <h2>Preferencje</h2>
      {preferencje.length === 0 && <p className="podtytul">Brak zapisanych preferencji.</p>}
      {preferencje.map(([klucz, zapisana]) => (
        <form
          key={klucz}
          className="pole-profilu"
          onSubmit={(e) => {
            e.preventDefault();
            wyslij({ akcja: "ustaw", nazwa: klucz, wartosc: edycje[klucz] ?? zapisana }, `Zapisano: ${etykieta(klucz)}.`);
          }}
        >
          <label htmlFor={`p-${klucz}`}>{etykieta(klucz)}</label>
          <input
            id={`p-${klucz}`}
            value={edycje[klucz] ?? zapisana}
            maxLength={200}
            onChange={(e) => setEdycje((w) => ({ ...w, [klucz]: e.target.value }))}
          />
          <button type="submit" disabled={zajety}>Zapisz</button>
          <button
            type="button"
            className="drugi"
            disabled={zajety}
            onClick={() => {
              setEdycje(({ [klucz]: _usunieta, ...reszta }) => reszta);
              wyslij({ akcja: "usun", nazwa: klucz }, `Usunięto: ${etykieta(klucz)}.`);
            }}
          >
            Usuń
          </button>
        </form>
      ))}

      <form
        className="pole-profilu nowe"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nowaNazwa.trim() || !nowaWartosc.trim()) return;
          // Dodanie istniejącej nazwy zmienia jej wartość — pole ma wtedy pokazać nową, z bazy.
          setEdycje({});
          wyslij({ akcja: "ustaw", nazwa: nowaNazwa, wartosc: nowaWartosc }, "Dodano do profilu.");
          setNowaNazwa("");
          setNowaWartosc("");
        }}
      >
        <input value={nowaNazwa} maxLength={40} onChange={(e) => setNowaNazwa(e.target.value)} placeholder="nazwa, np. miasto" aria-label="Nazwa nowej preferencji" />
        <input value={nowaWartosc} maxLength={200} onChange={(e) => setNowaWartosc(e.target.value)} placeholder="wartość, np. Katowice" aria-label="Wartość nowej preferencji" />
        <button type="submit" disabled={zajety}>Dodaj</button>
      </form>

      <button
        type="button"
        className="drugi wyczysc"
        disabled={zajety || pusty}
        onClick={() => {
          if (confirm("Wyczyścić cały profil? Agent zapomni Twoje imię i wszystkie preferencje.")) {
            setImie("");
            setEdycje({});
            wyslij({ akcja: "wyczysc" }, "Profil wyczyszczony.");
          }
        }}
      >
        Wyczyść cały profil
      </button>
    </section>
  );
}
