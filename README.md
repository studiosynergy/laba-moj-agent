# Asystent AI Business Partners

Agent AI dla małej firmy usługowej: odpowiada na pytania klientów z cennika, FAQ i regulaminu, sortuje maile, przygotowuje do rozmów z klientami i sam robi poranny briefing. Niczego nie wysyła na zewnątrz: wynik zawsze sprawdza człowiek.

Projekt z kursu LABA „Tworzenie i wdrażanie autonomicznych agentów AI 2”. Prototyp.

**Aplikacja:** https://laba-moj-agent.vercel.app

## Co robi

| Funkcja | Gdzie w aplikacji | Najważniejsze pliki |
|---|---|---|
| Czat ze streamingiem, narzędziami, pamięcią i bazą wiedzy | `/` | `app/api/agent/route.ts`, `lib/narzedzia.ts`, `lib/hamulce.ts` |
| Analiza wiadomości do sprawdzonego JSON-a | `/` → Analiza wiadomości | `lib/analiza.ts` |
| Baza wiedzy (RAG) | `/upload` | `lib/wiedza.ts` |
| Historia rozmów i profil | `/history`, `/profile` | `lib/rozmowy.ts`, `lib/profil.ts` |
| Misje: raport, porównanie firm, przygotowanie do konsultacji, notatka | `/misje` | `lib/misje.ts` |
| Sortowanie maili | `/email-triage` | `lib/triage.ts` |
| Asystent podróży (5 źródeł) | `/dashboard` | `lib/dashboard.ts`, `lib/zrodla.ts` |
| Poranny briefing (cron) i webhook | `/briefings` | `app/api/cron/morning`, `app/api/webhook`, `lib/briefing.ts` |
| Panel: użycie, użytkownicy, bezpieczeństwo | `/admin/*` (tylko administrator) | `lib/panel.ts`, `lib/limity.ts`, `lib/ochrona.ts` |

## Z czego jest zbudowany

Next.js 16, Vercel AI SDK 7, OpenRouter (modele), Supabase (baza, logowanie, wektory), Vercel (hosting i cron).

## Jak uruchomić od zera

Potrzebne: Node.js 22.18 lub nowszy, konto Supabase, klucz OpenRouter.

1. **Pobierz kod i biblioteki**
   ```bash
   git clone https://github.com/studiosynergy/laba-moj-agent.git
   cd laba-moj-agent
   npm install
   ```
2. **Baza.** Załóż pusty projekt w Supabase. W SQL Editor wklej całość pliku `sql/00_od_zera.sql` i kliknij Run.
3. **Logowanie.** W Supabase → Authentication włącz e-mail z hasłem. W URL Configuration dodaj `http://localhost:3000/auth/callback`. Logowanie Google (opcjonalne) wymaga własnego klienta OAuth w Google Cloud.
4. **Ustawienia.** Skopiuj wzór i uzupełnij:
   ```bash
   cp .env.example .env.local
   ```

   | Zmienna | Co wpisać |
   |---|---|
   | `OPENROUTER_API_KEY` | klucz z OpenRouter |
   | `OPENROUTER_MODEL` | model czatu, np. `openai/gpt-6-luna` |
   | `OPENROUTER_EMBEDDING_MODEL` | `openai/text-embedding-3-small` (wymiar 1536) |
   | `OPENROUTER_BRIEFING_MODEL` | model briefingu, np. `google/gemini-3.5-flash-lite` |
   | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` | adres projektu Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | klucz publishable (może być w przeglądarce) |
   | `SUPABASE_SECRET_KEY` | klucz secret (tylko serwer) |
   | `CRON_SECRET`, `WEBHOOK_SECRET` | dwa różne losowe ciągi: `openssl rand -hex 20` |
   | `APP_URL` | adres aplikacji, np. `http://localhost:3000` |
   | `ADMIN_EMAILS` | e-mail administratora (kilka po przecinku) |
   | `RATE_LIMIT_PER_HOUR` | puste = 50 |
   | `DAILY_TOKEN_LIMIT` | puste = 10 000; na produkcji 100 000, bo jedno pytanie z narzędziami to ok. 26 tys. tokenów |

5. **Start**
   ```bash
   npm run dev
   ```
   Otwórz http://localhost:3000, załóż konto na `/login`, a potem jako administrator dodaj dokumenty na `/upload` (przykłady w `baza-wiedzy/`).
6. **Publikacja.** Zaimportuj repo na Vercelu, wpisz te same zmienne i dodaj adres `https://…/auth/callback` w Supabase. Cron z `vercel.json` uruchamia briefing codziennie po 5:00 UTC.

## Testy

| Polecenie | Co sprawdza |
|---|---|
| `npm test` | walidacja JSON-a (bez modelu) |
| `npm run test:auth` | 303 próby wejścia bez ważnej sesji (wymaga `npm run dev`) |
| `npm run test:misje` | porównanie firm: bez danych w najważniejszym kryterium nie ma rekomendacji (bez modelu) |
| `npm run test:misje:model` | to samo z prawdziwym modelem i stałymi notatkami (zużywa tokeny) |
| `npm run test:limity` | limit 50 wywołań na godzinę i 10 000 tokenów dziennie |
| `npm run test:licznik` | licznik tokenów zgadza się z sumą kroków przerwanej rozmowy (zużywa tokeny) |
| `npm run test:ataki` | trzy ataki na czterech modelach (zużywa tokeny) |
| `npm run test:konto-b` | konto B nie widzi danych konta A, a rozmowa A zostaje bez zmian (pyta o hasło) |
| `npm run webhook:test:powtorka` | powtórzone zdarzenie nie daje drugiego wpisu |
| `npm run webhook:test:bad-secret`, `…:bad-data` | odmowa 401 i 400 |

Wyniki: `testy/zadanie-12-poprawki.md`, `testy/zadania-9-11-dowody.md`, `testy/lekcja-2-wyniki.md`, `AUDYT_BEZPIECZENSTWA.md`.

## Najważniejsze decyzje

- **Danych pilnuje baza (RLS), nie kod.** Nawet błąd w aplikacji nie pokaże cudzej rozmowy.
- **Człowiek zatwierdza skutek.** Agent przygotowuje szkice, nie wysyła maili i nie płaci.
- **Wąskie narzędzia.** Obrazek pobiera tylko ze strony, którą wpisał użytkownik.
- **Hamulce w kodzie:** 6 kroków, 16 wywołań narzędzi i 60 sekund na zadanie.
- **Koszt pod kontrolą:** 50 wywołań na godzinę i dzienny limit tokenów na osobę.

## Ograniczenia

- Filtr prób ataku łapie proste zwroty. Kto go zna, napisze to samo inaczej; dlatego główną ochroną są RLS, limity i brak wysyłki.
- Briefingi i reakcje na webhook widzi każde zalogowane konto (to dane przykładowe). Przed prawdziwymi danymi klienta trzeba to zawęzić.
- Koszt w panelu to szacunek z `lib/ceny.ts`; generowanie obrazu nie podaje tokenów.
- Okienka czatu do wklejenia na stronę firmy jeszcze nie ma.
