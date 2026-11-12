"use client";

import { useEffect, useState } from "react";

// Tryb jasny / ciemny. Bez zapisanego wyboru obowiązuje ustawienie systemu (CSS @media).
// Kliknięcie zapisuje wybór w przeglądarce (localStorage) i ustawia data-theme na <html>.
// Skrypt w app/layout.tsx czyta zapisany wybór przed narysowaniem strony, żeby nie mrugała.
type Tryb = "light" | "dark";
const KLUCZ = "tryb";

function trybSystemu(): Tryb {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function PrzelacznikTrybu() {
  const [tryb, setTryb] = useState<Tryb | null>(null);

  useEffect(() => {
    const zapisany = document.documentElement.dataset.theme as Tryb | undefined;
    setTryb(zapisany ?? trybSystemu());

    // Bez zapisanego wyboru ikona nadąża za zmianą ustawienia systemu.
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const naZmiane = () => {
      if (!document.documentElement.dataset.theme) setTryb(trybSystemu());
    };
    media.addEventListener("change", naZmiane);
    return () => media.removeEventListener("change", naZmiane);
  }, []);

  function przelacz() {
    const nowy: Tryb = tryb === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nowy;
    try {
      localStorage.setItem(KLUCZ, nowy);
    } catch {
      // Prywatne okno albo zablokowana pamięć: tryb działa do odświeżenia strony.
    }
    setTryb(nowy);
  }

  const ciemny = tryb === "dark";
  return (
    <button
      type="button"
      className="przelacznik-trybu"
      onClick={przelacz}
      aria-label={ciemny ? "Włącz tryb jasny" : "Włącz tryb ciemny"}
      title={ciemny ? "Tryb jasny" : "Tryb ciemny"}
    >
      {tryb === null ? "" : ciemny ? "☀︎" : "☾"}
    </button>
  );
}
