"use client";

import { useState } from "react";

const MAX_TRESC = 20_000;

// Lekcja 6, W2: formularz dodawania dokumentu do bazy wiedzy.
export default function UploadForm() {
  const [tytul, setTytul] = useState("");
  const [tresc, setTresc] = useState("");
  const [komunikat, setKomunikat] = useState<{ blad: boolean; tekst: string } | null>(null);
  const [zajety, setZajety] = useState(false);

  async function wyslij(e: React.FormEvent) {
    e.preventDefault();
    if (!tytul.trim()) return setKomunikat({ blad: true, tekst: "Wpisz tytuł dokumentu." });
    if (!tresc.trim()) return setKomunikat({ blad: true, tekst: "Wklej treść dokumentu." });

    setZajety(true);
    setKomunikat(null);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tytul, tresc }),
      });
      const wynik = await res.json().catch(() => ({ ok: false, blad: "Błąd serwera." }));
      if (wynik.ok) {
        const dopisek = wynik.uzupelnione ? ` (uzupełniono też embeddingi ${wynik.uzupelnione} starszych fragmentów)` : "";
        setKomunikat({ blad: false, tekst: `Zapisano dokument „${wynik.tytul}”: ${wynik.fragmenty} fragmentów${dopisek}` });
        setTytul("");
        setTresc("");
      } else {
        setKomunikat({ blad: true, tekst: wynik.blad });
      }
    } catch {
      setKomunikat({ blad: true, tekst: "Brak połączenia z serwerem." });
    } finally {
      setZajety(false);
    }
  }

  return (
    <form className="upload-form profil-edytor" onSubmit={wyslij}>
      <label htmlFor="tytul">Tytuł</label>
      <input id="tytul" value={tytul} maxLength={200} onChange={(e) => setTytul(e.target.value)} placeholder="np. Cennik 2026" />
      <label htmlFor="tresc">Treść</label>
      <textarea
        id="tresc"
        value={tresc}
        maxLength={MAX_TRESC}
        rows={14}
        onChange={(e) => setTresc(e.target.value)}
        placeholder="Wklej tekst dokumentu. Akapity oddziel pustą linią."
      />
      <p className="podtytul">
        {tresc.length.toLocaleString("pl-PL")} / {MAX_TRESC.toLocaleString("pl-PL")} znaków
      </p>
      <button type="submit" disabled={zajety}>
        {zajety ? "Zapisuję…" : "Dodaj do bazy wiedzy"}
      </button>
      {komunikat && <p className={komunikat.blad ? "error" : "zalacznik"}>{komunikat.tekst}</p>}
    </form>
  );
}
