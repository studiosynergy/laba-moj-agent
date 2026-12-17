# Zadanie 12: poprawki po uwagach testera (17.12.2026)

Tester: Paweł Paruzel, prowadzący kursu. Uwagi pochodzą z jego komentarzy do zadań 2–11 na platformie LABA (odczyt 17.12.2026). Dane w próbach są fikcyjne.

| Zadanie | Uwaga testera | Co zmieniono | Jak sprawdzono |
|---|---|---|---|
| 11 | Po kliknięciu „Wypróbuj prototyp” trafia się prosto do zakładki „Załóż konto”, bez zapowiedzi, co będzie dalej. | Zakładka „Załóż konto” pokazuje, co będzie po rejestracji, i przykładowe pytanie klienta (`components/Login.tsx`). | Zrzut przed (wersja sprzed poprawki, lokalnie) i po (opublikowana strona, okno bez sesji). |
| 8 | Gdy dla klienta najważniejsza jest cena, jej brak powinien wstrzymać wybór nawet przy pełnej reszcie tabeli. | Serwer wstrzymuje rekomendację, gdy w kryterium przesądzającym o wyborze brakuje danych choćby jednej firmy. Kryterium wskazuje człowiek (nowe pole „Najważniejsze kryterium”) albo model. Brak zapisany innymi słowami („nie znaleziono…”) też liczy się jako brak (`lib/misje.ts`). | `npm run test:misje`: 6 z 6. `npm run test:misje:model` (prawdziwy model, stałe notatki): 3 z 3. Opublikowana aplikacja, 17.12.2026: trzy systemy CRM, najważniejsze kryterium „cena za użytkownika”, pełnej ceny jednego nie dało się ustalić → agent nie wskazał firmy. |
| 3 | Przy ogólnym „potrzebuję zdjęcia do posta” zapytać, którą drogą iść. | Agent pyta: znaleźć gotowe zdjęcie czy stworzyć grafikę (`lib/studio-nova.ts`). | Próba z prawdziwym modelem: ogólna prośba → pytanie, bez narzędzia; „znajdź zdjęcie” → wyszukiwarka; „stwórz grafikę” → generator. |
| 4 | Przy godzinie pobrania dopisać strefę czasową. | Karty podróży miały już „(czas polski)”. Dopisane przy źródłach w czacie (`components/Chat.tsx`). | Przegląd kodu. |
| 10 | Porównać licznik z sumą kroków jednej przerwanej rozmowy. | Nowy test `npm run test:licznik`. | Rozmowa przerwana w trakcie kroku 3: krok 1 = 232, krok 2 = 283 tokeny, suma 515, licznik w `api_usage` 515. Krok przerwany w połowie nie zwraca liczby tokenów, więc nie ma go w liczniku. |
| 7 | Dołączyć wynik obu prób konta B i informację, czy rozmowa A została bez zmian. | Test `npm run test:konto-b` liczy wiadomości rozmowy A przed próbami i po nich. | Próba w bazie w roli konta B (17.12.2026): lista historii = 3 własne rozmowy, 0 cudzych; dopisanie wiadomości do rozmowy 17 konta A = odmowa (błąd 42501); rozmowa 17 przed i po: 10 wiadomości, ta sama data ostatniej. Zapis do własnej rozmowy działa. |

Pozostałe testy po zmianach: `npm test` 12 z 12, `npm run test:auth` 303 z 303, `npm run build` bez błędów.
