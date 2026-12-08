"use client";

import { useEffect, useState } from "react";

// Lekcja 11, W1: krótka rozmowa, która „pisze się” na stronie powitalnej.
// Zwykły tekst (bez modelu). Przy ograniczonych animacjach pokazujemy od razu całość.

export default function PiszacaRozmowa({ pytanie, odpowiedz }: { pytanie: string; odpowiedz: string }) {
  const [ile, setIle] = useState(0);
  const calosc = pytanie.length + odpowiedz.length;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIle(calosc);
      return;
    }
    let licznik = 0;
    let czasomierz: ReturnType<typeof setTimeout>;
    const krok = () => {
      licznik += 2;
      setIle(Math.min(licznik, calosc));
      if (licznik < calosc) {
        // Krótka pauza między pytaniem a odpowiedzią, jakby agent „myślał”.
        const pauza = licznik >= pytanie.length && licznik - 2 < pytanie.length ? 900 : 28;
        czasomierz = setTimeout(krok, pauza);
      }
    };
    czasomierz = setTimeout(krok, 600);
    return () => clearTimeout(czasomierz);
  }, [calosc, pytanie.length]);

  const widacPytanie = pytanie.slice(0, Math.min(ile, pytanie.length));
  const widacOdpowiedz = odpowiedz.slice(0, Math.max(0, ile - pytanie.length));
  const pisze = ile >= pytanie.length && ile < calosc;

  return (
    <figure className="lp-okno" aria-label="Przykład rozmowy z agentem">
      <figcaption className="lp-okno-pasek">
        <span aria-hidden="true" className="lp-swiatla">
          <i />
          <i />
          <i />
        </span>
        Przykład
      </figcaption>
      {/* Czytnik ekranu dostaje od razu pełny tekst, bez migania liter. */}
      <div className="sr-only">
        Klient: {pytanie} Agent: {odpowiedz}
      </div>
      <div aria-hidden="true" className="lp-okno-tresc">
        <p className="lp-dymek lp-dymek-ty">
          <b>Ty</b>
          {widacPytanie}
        </p>
        {ile >= pytanie.length && (
          <p className="lp-dymek lp-dymek-ai">
            <b>Agent · szkic do sprawdzenia</b>
            {widacOdpowiedz}
            {pisze && <span className="lp-kursor" />}
          </p>
        )}
      </div>
    </figure>
  );
}
