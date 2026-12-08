import Link from "next/link";
import { NAZWA_PRODUKTU, PRZYKLADOWE_PYTANIE } from "@/lib/produkt";
import PiszacaRozmowa from "@/components/PiszacaRozmowa";
import Wejscia from "@/components/Wejscia";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";

// Lekcja 11, W1: strona powitalna dla osób bez konta.
// Nie woła modelu i nie czyta bazy — same teksty. Opisuje tylko to, co naprawdę jest w aplikacji.

const ODPOWIEDZ_PRZYKLADOWA =
  "Dzień dobry, dziękujemy za pytanie o szkolenie dla zespołu. Współpraca zaczyna się od bezpłatnej konsultacji. Po niej przygotujemy ofertę z zakresem i ceną dla 10 osób.";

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
            <p className="lp-nadtytul">Agent AI dla małej firmy usługowej</p>
            <h1>
              Odpowiedź dla klienta gotowa, <em>zanim skończysz kawę.</em>
            </h1>
            <p className="lp-lead">
              Wklejasz wiadomość klienta. Agent pisze szkic zgodny z Twoim cennikiem i ofertą. Ty sprawdzasz i
              wysyłasz.
            </p>
            <div className="lp-cta">
              <Link href={ZAPISZ} className="lp-przycisk">
                Zacznij za darmo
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
              Każde zapytanie to szukanie w cenniku, w regulaminie i w starych mailach. Potem pisanie od zera.
            </p>
          </div>
          <div className="lp-strzalka" aria-hidden="true">
            →
          </div>
          <div className="lp-kolumna lp-kolumna-akcent">
            <p className="lp-etykieta">Z agentem</p>
            <p className="lp-duzy">Szkic jest gotowy w kilka sekund. Twoja praca to przeczytać, poprawić i wysłać.</p>
          </div>
        </section>

        <section className="lp-sekcja" aria-labelledby="umie">
          <h2 id="umie" data-wejscie="gora">
            Trzy rzeczy, które agent robi najlepiej
          </h2>
          <ol className="lp-funkcje">
            <li className="lp-funkcja lp-funkcja-duza" data-wejscie="gora">
              <span className="lp-numer">01</span>
              <h3>Szkic odpowiedzi z Twojej oferty</h3>
              <p>
                Agent szuka w bazie wiedzy firmy: cenniku, FAQ i regulaminie. Pisze tylko to, co tam znajdzie.
              </p>
            </li>
            <li className="lp-funkcja" data-wejscie="prawo">
              <span className="lp-numer">02</span>
              <h3>Porządek w skrzynce</h3>
              <p>Wklejasz maila. Agent nadaje kategorię i pilność, a do tego dokłada szkic odpowiedzi.</p>
            </li>
            <li className="lp-funkcja" data-wejscie="prawo">
              <span className="lp-numer">03</span>
              <h3>Briefing na dzień dobry</h3>
              <p>Co rano sam przygotowuje krótkie podsumowanie: pogoda, kursy walut i trzy wiadomości.</p>
            </li>
          </ol>
        </section>

        <section className="lp-sekcja lp-kroki" id="jak" aria-labelledby="jak-tytul">
          <h2 id="jak-tytul" data-wejscie="gora">
            Jak to działa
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
                <h3>Kliknij przykład</h3>
                <p>W czacie czeka gotowe pytanie od klienta.</p>
              </div>
            </li>
            <li data-wejscie="gora">
              <span>3</span>
              <div>
                <h3>Wklej własną wiadomość</h3>
                <p>Dostajesz szkic do sprawdzenia.</p>
              </div>
            </li>
          </ol>
        </section>

        <section className="lp-sekcja lp-dla-kogo" aria-labelledby="dla-kogo">
          <h2 id="dla-kogo" data-wejscie="lewo">
            Dla kogo to jest
          </h2>
          <ul>
            <li data-wejscie="prawo">Właściciel firmy, który wieczorem odpisuje na zaległe zapytania.</li>
            <li data-wejscie="prawo">Biuro obsługi, w którym kilka osób odpowiada na te same pytania o ceny.</li>
            <li data-wejscie="prawo">Nowa osoba w zespole, która jeszcze nie zna oferty na pamięć.</li>
          </ul>
        </section>

        <section className="lp-sekcja lp-faq" aria-labelledby="faq">
          <h2 id="faq" data-wejscie="gora">
            Pytania i odpowiedzi
          </h2>
          <div data-wejscie="gora">
            <details>
              <summary>Czy agent sam wysyła maile do klientów?</summary>
              <p>Nie. Agent tylko przygotowuje szkic. Wysyła zawsze człowiek.</p>
            </details>
            <details>
              <summary>Kto widzi moje rozmowy?</summary>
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
          <h2>Następne zapytanie od klienta odpisz z agentem.</h2>
          <Link href={ZAPISZ} className="lp-przycisk lp-przycisk-jasny">
            Zacznij za darmo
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
