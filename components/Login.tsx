"use client";

import { useState } from "react";
import { supabasePrzegladarka } from "@/lib/auth-przegladarka";
import { bezpiecznyPowrot } from "@/lib/powrot";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";
import { PRZYKLADOWE_PYTANIE } from "@/lib/produkt";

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

const KOMUNIKATY_GOOGLE: Record<string, string> = {
  anulowano: "Logowanie przez Google zostało anulowane. Spróbuj ponownie albo zaloguj się e-mailem.",
  blad: "Nie udało się zalogować przez Google. Spróbuj ponownie albo zaloguj się e-mailem.",
};

export default function Login({
  powrot = "/",
  bladGoogle,
  zakladkaStart = "logowanie",
}: {
  powrot?: string;
  bladGoogle?: string;
  zakladkaStart?: Zakladka;
}) {
  const [zakladka, setZakladka] = useState<Zakladka>(zakladkaStart);
  const [email, setEmail] = useState("");
  const [haslo, setHaslo] = useState("");
  const [blad, setBlad] = useState(bladGoogle ? (KOMUNIKATY_GOOGLE[bladGoogle] ?? KOMUNIKATY_GOOGLE.blad) : "");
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

  // Lekcja 7, W3: logowanie przez Google (Supabase Auth, przepływ z kodem wymienianym na serwerze).
  // Adres powrotu = adres, pod którym aplikacja właśnie działa + /auth/callback (nie localhost na sztywno).
  async function zalogujPrzezGoogle() {
    if (busy) return;
    setBusy(true);
    setBlad("");
    const powrotPoLogowaniu = new URL("/auth/callback", window.location.origin);
    const cel = bezpiecznyPowrot(powrot);
    if (cel !== "/") powrotPoLogowaniu.searchParams.set("next", cel);
    const { error } = await supabasePrzegladarka().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: powrotPoLogowaniu.toString() },
    });
    // Bez błędu przeglądarka właśnie przechodzi na stronę Google.
    if (error) {
      setBusy(false);
      setBlad(
        error.code === "validation_failed" || /provider is not enabled/i.test(error.message)
          ? "Logowanie przez Google nie jest jeszcze włączone w Supabase."
          : KOMUNIKATY_GOOGLE.blad,
      );
    }
  }

  return (
    <main className="chat login">
      <div className="login-motyw">
        <PrzelacznikTrybu />
      </div>
      <div className="login-karta">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>AI Business Partners</h1>
          <p className="podtytul">
            {zakladka === "rejestracja"
              ? "Załóż konto, żeby wypróbować prototyp"
              : "Zaloguj się albo załóż konto, żeby rozmawiać z asystentem"}
          </p>
        </div>

        {/* Zadanie 12, uwaga testera: przycisk „Wypróbuj prototyp” prowadził prosto do formularza.
            Zapowiedź mówi, co będzie po rejestracji, i pokazuje pytanie, od którego można zacząć. */}
        {zakladka === "rejestracja" && (
          <div className="zapowiedz">
            <strong>Co zobaczysz po rejestracji</strong>
            <p>Czat z agentem, który odpowiada klientom z cennika i FAQ firmy. Na start czeka gotowe pytanie klienta:</p>
            <blockquote>„{PRZYKLADOWE_PYTANIE}”</blockquote>
            <p>Wystarczy je kliknąć. Niczego nie musisz wpisywać.</p>
          </div>
        )}

        <button type="button" className="google" onClick={zalogujPrzezGoogle} disabled={busy}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
            <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
          </svg>
          {busy ? "Chwileczkę…" : "Zaloguj przez Google"}
        </button>
        <p className="lub">albo e-mailem</p>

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
