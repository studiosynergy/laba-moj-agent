"use client";

import { useEffect } from "react";

// Lekcja 7, W1 standard: przycisk „Wstecz” po wylogowaniu nie może pokazać cudzej rozmowy.
// Przeglądarka potrafi przywrócić całą stronę z pamięci (tzw. bfcache) bez pytania serwera.
// Gdy tak się stanie, przeładowujemy stronę — serwer sprawdzi sesję i w razie potrzeby odeśle na /login.
export default function BezStarychDanych() {
  useEffect(() => {
    function poPowrocie(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", poPowrocie);
    return () => window.removeEventListener("pageshow", poPowrocie);
  }, []);
  return null;
}
