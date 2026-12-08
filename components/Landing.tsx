import Link from "next/link";
import { NAZWA_PRODUKTU, PRZYKLADOWE_PYTANIE } from "@/lib/produkt";
import PiszacaRozmowa from "@/components/PiszacaRozmowa";
import Wejscia from "@/components/Wejscia";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 11, W1: strona powitalna dla osób bez konta.
// Nie woła modelu i nie czyta bazy — same teksty. Opisuje tylko to, co naprawdę jest w aplikacji.

// Odpowiedź zgodna z bazą wiedzy (cennik.txt, faq.txt).
const ODPOWIEDZ_PRZYKLADOWA =
  "Szkolenie zamknięte dla zespołu kosztuje od 5 000 do 15 000 zł netto za dzień. Współpraca zaczyna się od bezpłatnej konsultacji, na której ustalamy zakres.";

const ZAPISZ = "/login?tryb=rejestracja";

export default function Landing() {
  return (
    <div className="lp">
      <Wejscia />
      <div className="lp-tlo" aria-hidden="true">
        <span className="lp-plama lp-plama-1" />
        <span className="lp-plama lp-plama-2" />
        <span className="lp-siatka" />
      </div>

      <header className="lp-pasek">
        <span className="lp-logo">
          <span className="lp-kropka" aria-hidden="true" />
          {NAZWA_PRODUKTU}
        </span>
        <div className="lp-pasek-akcje">
          <PrzelacznikTrybu />
          <Link href="/login" className="lp-zaloguj">
            Zaloguj się
          </Link>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-tekst">
            <p className="lp-nadtytul"><span className="lp-prototyp">Prototyp</span> Agent AI na stronę www</p>
            <h1>
              Twoja strona odpowiada klientom. <em>Także o 23:00.</em>
            </h1>
            <p className="lp-lead">
              Agent AI rozmawia z gośćmi Twojej strony. Zna Twój cennik, FAQ i regulamin, więc odpowiada od razu
              i zgodnie z ofertą.
            </p>
            <div className="lp-cta">
              <Link href={ZAPISZ} className="lp-przycisk">
                Wypróbuj prototyp
              </Link>
              <a href="#jak" className="lp-drugi">
                Jak to działa
              </a>
            </div>
          </div>
          <PiszacaRozmowa pytanie={PRZYKLADOWE_PYTANIE} odpowiedz={ODPOWIEDZ_PRZYKLADOWA} />
        </section>

        <section className="lp-sekcja lp-problem" data-wejscie="lewo">
          <div className="lp-kolumna">
            <p className="lp-etykieta">Dziś</p>
            <p className="lp-duzy">
              Klient pisze wieczorem przez formularz. Odpowiedź dostaje rano. Nie każdy czeka.
            </p>
          </div>
          <div className="lp-strzalka" aria-hidden="true">
            →
          </div>
          <div className="lp-kolumna lp-kolumna-akcent">
            <p className="lp-etykieta">Z agentem</p>
            <p className="lp-duzy">Dostaje odpowiedź od razu, z Twojego cennika i FAQ. Ty śpisz spokojnie.</p>
          </div>
        </section>

        <section className="lp-sekcja" aria-labelledby="umie">
          <h2 id="umie" data-wejscie="gora">
            Trzy rzeczy, które agent robi najlepiej
          </h2>
          <ol className="lp-funkcje">
            <li className="lp-funkcja lp-funkcja-duza" data-wejscie="gora">
              <span className="lp-numer">01</span>
              <h3>Odpowiada z Twojej oferty</h3>
              <p>Wgrywasz cennik, FAQ i regulamin. Agent szuka w nich odpowiedzi na każde pytanie gościa.</p>
            </li>
            <li className="lp-funkcja" data-wejscie="prawo">
              <span className="lp-numer">02</span>
              <h3>Mówi Twoim językiem</h3>
              <p>Krótko, prosto, bez żargonu i bez wykrzykników. Tak, jak rozmawiasz z klientami Ty.</p>
            </li>
            <li className="lp-funkcja" data-wejscie="prawo">
              <span className="lp-numer">03</span>
              <h3>Trudno go oszukać</h3>
              <p>Sprawdza każdą wiadomość i każdą odpowiedź. Ma limity, więc nikt nie wypali Ci budżetu.</p>
            </li>
          </ol>
        </section>

        <section className="lp-sekcja lp-kroki" id="jak" aria-labelledby="jak-tytul">
          <h2 id="jak-tytul" data-wejscie="gora">
            Jak wypróbować prototyp
          </h2>
          <ol>
            <li data-wejscie="gora">
              <span>1</span>
              <div>
                <h3>Załóż konto</h3>
                <p>E-mail i hasło albo konto Google.</p>
              </div>
            </li>
            <li data-wejscie="gora">
              <span>2</span>
              <div>
                <h3>Zapytaj jak klient</h3>
                <p>W czacie czeka gotowe pytanie o cenę szkolenia.</p>
              </div>
            </li>
            <li data-wejscie="gora">
              <span>3</span>
              <div>
                <h3>Zobacz odpowiedź</h3>
                <p>Agent odpowiada z cennika i FAQ firmy AI Business Partners.</p>
              </div>
            </li>
          </ol>
        </section>

        <section className="lp-sekcja lp-dla-kogo" aria-labelledby="dla-kogo">
          <h2 id="dla-kogo" data-wejscie="lewo">
            Dla kogo to jest
          </h2>
          <ul>
            <li data-wejscie="prawo">Właściciel firmy usługowej, który wieczorem odpisuje na zaległe zapytania.</li>
            <li data-wejscie="prawo">Studio, gabinet albo szkoła, gdzie klienci ciągle pytają o ceny i terminy.</li>
            <li data-wejscie="prawo">Firma, w której nikt nie ma czasu pilnować czatu na stronie.</li>
          </ul>
        </section>

        <section className="lp-sekcja lp-faq" aria-labelledby="faq">
          <h2 id="faq" data-wejscie="gora">
            Pytania i odpowiedzi
          </h2>
          <div data-wejscie="gora">
            <details>
              <summary>Czy mogę wkleić go na swoją stronę już dziś?</summary>
              <p>
                Jeszcze nie. To prototyp: dziś działa w aplikacji po zalogowaniu, na ofercie AI Business Partners.
                Okienko do wklejenia na stronę to następny krok.
              </p>
            </details>
            <details>
              <summary>Kto widzi rozmowy w prototypie?</summary>
              <p>
                Tylko Ty. Każda osoba ma własne konto, a baza danych pilnuje, żeby nikt nie zobaczył cudzych rozmów.
              </p>
            </details>
            <details>
              <summary>Czy są limity?</summary>
              <p>Tak. Każde konto ma limit wiadomości na godzinę i limit zużycia na dzień. Po przerwie limit wraca.</p>
            </details>
            <details>
              <summary>Czy muszę coś instalować?</summary>
              <p>Nie. Wystarczy przeglądarka, na komputerze albo telefonie.</p>
            </details>
          </div>
        </section>

        <section className="lp-final" data-wejscie="gora">
          <h2>Zadaj mu pytanie, jak Twój klient.</h2>
          <Link href={ZAPISZ} className="lp-przycisk lp-przycisk-jasny">
            Wypróbuj prototyp
          </Link>
        </section>
      </main>

      <footer className="lp-stopka">
        <span>{NAZWA_PRODUKTU}</span>
        <span>Projekt z kursu LABA „Agenci AI”</span>
      </footer>
    </div>
  );
}
