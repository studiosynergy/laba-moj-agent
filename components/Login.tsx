"use client";

import { useState } from "react";
import { supabasePrzegladarka } from "@/lib/auth-przegladarka";
import { bezpiecznyPowrot } from "@/lib/powrot";

// Lekcja 7, W1: logowanie e-mailem i hasłem przez Supabase Auth (zamiast wspólnego hasła).
type Zakladka = "logowanie" | "rejestracja";

const MIN_DLUGOSC_HASLA = 8;

// Komunikaty Supabase są po angielsku — tłumaczymy po kodzie błędu.
function poPolsku(kod: string | undefined, zakladka: Zakladka) {
  switch (kod) {
    case "invalid_credentials":
      return "Nieprawidłowy e-mail lub hasło.";
    case "user_already_exists":
    case "email_exists":
      return "Konto z tym adresem już istnieje. Przejdź do zakładki „Zaloguj się”.";
    case "weak_password":
      return `Hasło jest za słabe. Użyj co najmniej ${MIN_DLUGOSC_HASLA} znaków.`;
    case "email_address_invalid":
    case "validation_failed":
      return "Ten adres e-mail wygląda na niepoprawny.";
    case "email_not_confirmed":
      return "Konto czeka na potwierdzenie e-maila. W Supabase wyłącz „Confirm email” albo potwierdź adres.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Za dużo prób w krótkim czasie. Odczekaj chwilę i spróbuj ponownie.";
    case "signup_disabled":
      return "Zakładanie nowych kont jest wyłączone.";
    default:
      return zakladka === "logowanie"
        ? "Nie udało się zalogować. Spróbuj ponownie."
        : "Nie udało się założyć konta. Spróbuj ponownie.";
  }
}

export default function Login({ powrot = "/" }: { powrot?: string }) {
  const [zakladka, setZakladka] = useState<Zakladka>("logowanie");
  const [email, setEmail] = useState("");
  const [haslo, setHaslo] = useState("");
  const [blad, setBlad] = useState("");
  const [busy, setBusy] = useState(false);

  function zmienZakladke(nowa: Zakladka) {
    setZakladka(nowa);
    setBlad("");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBlad("");

    const adres = email.trim();
    if (!adres || !haslo) {
      setBlad("Wpisz e-mail i hasło.");
      return;
    }
    if (zakladka === "rejestracja" && haslo.length < MIN_DLUGOSC_HASLA) {
      setBlad(`Hasło jest za krótkie — musi mieć co najmniej ${MIN_DLUGOSC_HASLA} znaków.`);
      return;
    }

    setBusy(true);
    const supabase = supabasePrzegladarka();
    const { data, error } =
      zakladka === "logowanie"
        ? await supabase.auth.signInWithPassword({ email: adres, password: haslo })
        : await supabase.auth.signUp({ email: adres, password: haslo });

    if (error) {
      setBusy(false);
      setBlad(poPolsku(error.code, zakladka));
      return;
    }
    // Rejestracja z włączonym „Confirm email” nie daje sesji — mówimy to wprost.
    if (!data.session) {
      setBusy(false);
      setBlad(poPolsku("email_not_confirmed", zakladka));
      return;
    }
    // Pełne przejście (nie tylko router): serwer od razu widzi nową sesję z ciasteczek.
    // Wracamy tam, dokąd ktoś chciał wejść — jeszcze raz sprawdzone, że to adres wewnątrz aplikacji.
    window.location.replace(bezpiecznyPowrot(powrot));
  }

  return (
    <main className="chat login">
      <div className="login-karta">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>AI Business Partners</h1>
          <p className="podtytul">Zaloguj się albo załóż konto, żeby rozmawiać z asystentem</p>
        </div>

        <nav className="tryby" aria-label="Logowanie lub rejestracja">
          <button
            type="button"
            className={zakladka === "logowanie" ? "aktywny" : undefined}
            aria-pressed={zakladka === "logowanie"}
            onClick={() => zmienZakladke("logowanie")}
          >
            Zaloguj się
          </button>
          <button
            type="button"
            className={zakladka === "rejestracja" ? "aktywny" : undefined}
            aria-pressed={zakladka === "rejestracja"}
            onClick={() => zmienZakladke("rejestracja")}
          >
            Załóż konto
          </button>
        </nav>

        <form className="composer" onSubmit={onSubmit}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail"
            aria-label="E-mail"
            autoComplete="email"
            autoFocus
          />
          <input
            type="password"
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
            placeholder={zakladka === "rejestracja" ? `Hasło (min. ${MIN_DLUGOSC_HASLA} znaków)` : "Hasło"}
            aria-label="Hasło"
            autoComplete={zakladka === "logowanie" ? "current-password" : "new-password"}
          />
          <button type="submit" disabled={busy}>
            {busy ? "Chwileczkę…" : zakladka === "logowanie" ? "Zaloguj się" : "Załóż konto"}
          </button>
        </form>
        {blad && (
          <p className="error" role="alert">
            {blad}
          </p>
        )}
      </div>
    </main>
  );
}
