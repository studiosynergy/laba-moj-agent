"use client";

import { useEffect, useState } from "react";

// Lekcja 11, W1 (wersja 2): makieta strony firmy z okienkiem czatu, w którym „pisze się” rozmowa.
// Zwykły tekst (bez modelu). Przy ograniczonych animacjach pokazujemy od razu całość.

export default function PiszacaRozmowa({ pytanie, odpowiedz }: { pytanie: string; odpowiedz: string }) {
  const [ile, setIle] = useState(0);
  const [otwarte, setOtwarte] = useState(false);
  const calosc = pytanie.length + odpowiedz.length;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOtwarte(true);
      setIle(calosc);
      return;
    }
    let licznik = 0;
    let czasomierz: ReturnType<typeof setTimeout>;
    const krok = () => {
      licznik += 2;
      setIle(Math.min(licznik, calosc));
      if (licznik < calosc) {
        // Pauza między pytaniem gościa a odpowiedzią agenta.
        const pauza = licznik >= pytanie.length && licznik - 2 < pytanie.length ? 1100 : 30;
        czasomierz = setTimeout(krok, pauza);
      }
    };
    const otworz = setTimeout(() => setOtwarte(true), 700);
    czasomierz = setTimeout(krok, 1400);
    return () => {
      clearTimeout(otworz);
      clearTimeout(czasomierz);
    };
  }, [calosc, pytanie.length]);

  const widacPytanie = pytanie.slice(0, Math.min(ile, pytanie.length));
  const widacOdpowiedz = odpowiedz.slice(0, Math.max(0, ile - pytanie.length));
  const mysli = ile >= pytanie.length && widacOdpowiedz.length === 0;
  const pisze = ile > pytanie.length && ile < calosc;

  return (
    <figure className="lp-www" aria-label="Przykład: agent odpowiada gościowi na stronie firmy">
      <figcaption className="lp-okno-pasek">
        <span aria-hidden="true" className="lp-swiatla">
          <i />
          <i />
          <i />
        </span>
        <span className="lp-adres">twojafirma.pl</span>
        <span className="lp-przyklad">Przykład</span>
      </figcaption>
      {/* Czytnik ekranu dostaje od razu pełny tekst, bez migania liter. */}
      <div className="sr-only">
        Gość strony: {pytanie} Agent: {odpowiedz}
      </div>
      <div aria-hidden="true" className="lp-www-tresc">
        <div className="lp-szkielet">
          <span className="lp-sz-logo" />
          <span className="lp-sz-menu" />
        </div>
        <span className="lp-sz-tytul" />
        <span className="lp-sz-linia" />
        <span className="lp-sz-linia lp-sz-krotka" />
        <div className="lp-sz-kafle">
          <span />
          <span />
        </div>

        <div className={`lp-widget${otwarte ? " otwarte" : ""}`}>
          <div className="lp-widget-gora">
            <span className="lp-online" />
            Asystent firmy
            <small>odpowiada od razu</small>
          </div>
          <div className="lp-widget-rozmowa">
            <p className="lp-dymek lp-dymek-gosc">{widacPytanie || " "}</p>
            {mysli && (
              <p className="lp-dymek lp-dymek-ai lp-kropki">
                <i />
                <i />
                <i />
              </p>
            )}
            {widacOdpowiedz && (
              <p className="lp-dymek lp-dymek-ai">
                {widacOdpowiedz}
                {pisze && <span className="lp-kursor" />}
              </p>
            )}
          </div>
          <div className="lp-widget-pole">Napisz wiadomość…</div>
        </div>
        <span className={`lp-babelek${otwarte ? " schowany" : ""}`} />
      </div>
    </figure>
  );
}
