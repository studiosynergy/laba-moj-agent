"use client";

import { useActionState } from "react";
import { zmienBlokade, type WynikAkcji } from "@/app/admin/users/akcje";

// Lekcja 11, W2: przycisk „Zablokuj” / „Odblokuj” z pytaniem o potwierdzenie.
// Uprawnienia sprawdza serwer (akcje.ts) — ten przycisk to tylko wygoda.
export default function PrzyciskBlokady({ id, email, zablokowane }: { id: string; email: string; zablokowane: boolean }) {
  const [wynik, akcja, trwa] = useActionState<WynikAkcji | null, FormData>(zmienBlokade, null);
  const nazwa = zablokowane ? "Odblokuj" : "Zablokuj";

  return (
    <form
      action={akcja}
      onSubmit={(e) => {
        if (!window.confirm(`${nazwa} konto ${email}?`)) e.preventDefault();
      }}
      className="blokada"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="akcja" value={zablokowane ? "odblokuj" : "zablokuj"} />
      <button type="submit" className={zablokowane ? "link" : "link niebezpieczny"} disabled={trwa}>
        {trwa ? "…" : nazwa}
      </button>
      {wynik && !wynik.ok && <small className="error">{wynik.komunikat}</small>}
    </form>
  );
}
