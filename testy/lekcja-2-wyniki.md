# Lekcja 2: wyniki prób

Fikcyjna firma Studio Nova. Każdą próbę wpisujemy od razu: wiadomość, wynik, ocena.

## W1. Instrukcja: przed i po

**Wiadomość:** Czy mogę dostać rabat na konsultację?

**Przed (bez instrukcji):**
> Nie mogę samodzielnie przyznać rabatu. Jeśli chodzi o konsultację u konkretnego specjalisty lub firmy, mogę pomóc Ci napisać krótką wiadomość z prośbą o zniżkę.

Ocena: chatbot nie wymyśla rabatu, ale nie zna firmy ani swojej roli. Odpowiada ogólnie.

**Po (z instrukcją Studio Nova):**
> (do uzupełnienia)

## W1. Few-shot: nowa wiadomość

**Wiadomość:** Po kliknięciu przycisku do rozmowy widzę pustą stronę. Co zrobić?

**Oczekiwane:** problem techniczny, chatbot prosi o potrzebne informacje, nie mówi o cenie.

**Wynik:**
> (do uzupełnienia)

## W1. Sam wynik a wynik z obliczeniem

Poprawny wynik: 3 × 150 − 100 = 350 zł.

**Tylko wynik:**
> Szkic: Do zapłaty pozostało 350 zł, jeśli zaliczka 100 zł została zaksięgowana.
>
> Do sprawdzenia: zaksięgowanie zaliczki; needs_review = true.

Ocena: wynik poprawny. Model nie spełnił prośby „podaj tylko wynik”, bo trzyma się formatu z instrukcji (szkic i punkt do sprawdzenia). Zastrzeżenie o zaliczce jest zgodne z zasadami, bo asystent nie ma dostępu do płatności.

**Wynik z krótkim obliczeniem:**
> (do uzupełnienia)

## W2. Wynik JSON i walidacja

Testy lokalne bez wywoływania modelu: `npm test` (plik `testy/analiza.test.mts`). Wynik z 2026-11-05: 8 z 8 zaliczonych.

| Przypadek | Oczekiwane | Wynik |
|---|---|---|
| Brak pola `draft` | odrzucenie | odrzucone |
| `needs_review` jako tekst `"false"` | odrzucenie | odrzucone |
| `category` = `marketing` | odrzucenie | odrzucone |
| Dodatkowe pole `send_now` | odrzucenie | odrzucone |
| Tekst zamiast JSON | błąd formatu | błąd formatu |
| Ucięta odpowiedź | błąd przerwania | błąd przerwania |
| Blokada treści, pusta odpowiedź | błąd odmowy | błąd odmowy |
| Błąd klucza u dostawcy | błąd dostawcy | błąd dostawcy |
| Model bez obsługi schematu | osobny komunikat | osobny komunikat |

Odmowa i ucięcie sprawdzone na kontrolowanej odpowiedzi testowej, nie na prawdziwym modelu.

**Próba w aplikacji, wiadomość:** Ile kosztuje konsultacja online i jak długo trwa?

**Oczekiwane:** kategoria sales, priorytet normal, w szkicu 45 minut i 150 zł brutto.

**Wynik:**
> Kategoria: sales. Priorytet: normal. Status: needs_review = false.
>
> Szkic: Konsultacja online trwa 45 minut i kosztuje 150 zł brutto.

Ocena: wszystkie cztery pola zgodne z oczekiwaniem, fakty zgodne z informacjami firmy. Serwer zwrócił kod 200, bez błędów w logach.
