"use client";

import { useEffect } from "react";

// Lekcja 11, W1: elementy z atrybutem data-wejscie wjeżdżają płynnie przy przewijaniu.
// Bez JavaScriptu albo przy ograniczonych animacjach wszystko jest widoczne od razu (patrz app/landing.css).

export default function Wejscia() {
  useEffect(() => {
    const elementy = document.querySelectorAll<HTMLElement>("[data-wejscie]");
    document.documentElement.classList.add("lp-animuj");
    const obserwator = new IntersectionObserver(
      (wpisy) => {
        for (const w of wpisy) {
          if (w.isIntersecting) {
            w.target.classList.add("widoczne");
            obserwator.unobserve(w.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
    );
    elementy.forEach((el) => obserwator.observe(el));
    return () => {
      obserwator.disconnect();
      document.documentElement.classList.remove("lp-animuj");
    };
  }, []);
  return null;
}
