<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Zasady tej aplikacji (lekcje 7–9)

- **Danych pilnuje baza (RLS), nie kod.** Rozmowy, wiadomości, profile i baza wiedzy idą wyłącznie połączeniem zalogowanej osoby (`supabaseUzytkownika()` z `lib/auth.ts`, klucz publishable + sesja). Tożsamość tylko z `getClaims()` na serwerze.
- **Notatki agenta tylko w tabeli `notes`** (lekcja 10), połączeniem zalogowanej osoby (`supabaseUzytkownika()`), nigdy kluczem secret i nigdy w pamięci serwera. Czyje są notatki, decyduje sesja sprawdzona na serwerze i RLS, a nie model.
- **Endpoint dla człowieka** najpierw sprawdza zalogowaną osobę (`zalogowanyUzytkownik()` / `brakSesji()` → 401), zanim dotknie bazy albo modelu.
- **Świadomy wyjątek 1 — tabela `briefings` korzysta z klucza secret** (`supabase()` z `lib/supabase.ts`). Cron i webhook nie mają zalogowanej osoby, więc briefingi są wspólne i zapisuje je tylko serwer. Tym połączeniem nie czytamy ani nie zapisujemy żadnej innej tabeli.
- **Świadomy wyjątek 2 — endpointy dla automatu** (`/api/cron/*`, `/api/webhook`) zamiast zalogowanej osoby sprawdzają sekret z nagłówka `Authorization: Bearer …` (`sekretPoprawny()` z `lib/sekret.ts`) → 401, zanim wywołają model. Sekret nigdy w adresie URL ani w kodzie.
- **Świadomy wyjątek 3 — licznik `api_usage` korzysta z klucza secret** (lekcja 10, `sprawdzLimit()` w `lib/limity.ts`). Tabela ma RLS bez polityk, żeby nikt nie skasował własnego licznika. Funkcja działa wyłącznie po sprawdzeniu logowania i tylko dla `user_id` z sesji. Wołamy ją w każdym miejscu z modelem albo płatną usługą (czat, analiza, misje, triage, obraz także z narzędzia agenta, dodawanie dokumentów, podsumowanie dashboardu) zaraz po logowaniu, przed walidacją. Gdy licznika nie da się odczytać, odmawiamy. Cron i webhook są poza limitem (chroni je sekret).
- **Trzy warstwy ochrony (lekcja 10)**, dodatek do logowania i RLS, nie ich zamiennik: walidacja wejścia (`lib/ochrona.ts`, lista zwrotów w `lib/zwroty-zablokowane.ts`), filtr wyjścia (czat, analiza, zapis notatek i profilu) i limit wywołań. Dokumenty do bazy wiedzy dodaje tylko e-mail z `ADMIN_EMAILS`, sprawdzany w endpoincie i na stronie.
- **Świadomy wyjątek 4 — `security_events` i panel `/admin/security`** (lekcja 10, W3). Rejestr blokad (`zapiszZdarzenie()` w `lib/zdarzenia.ts`) zapisuje i czyta tylko serwer kluczem secret, po sprawdzeniu logowania. Rodzaje: odrzucone wejście, odrzucony dokument, zatrzymana odpowiedź, limit godzinowy, limit dzienny, brak dostępu. Zapisujemy tylko krótki powód, **nigdy treści rozmów ani odrzuconych wiadomości**. Przekroczenia limitów najwyżej raz na 10 minut na osobę i rodzaj. Awaria rejestru nie blokuje ani nie przepuszcza wywołania.
- **Tokeny w `api_usage`** (lekcja 10, W3): po każdym wywołaniu `zapiszZuzycie()` uzupełnia model i tokeny wyłącznie z AI SDK (`totalUsage` w rozmowie, `usage` w `generateText`, `usage.tokens` przy embeddingach; obraz = 0, bo AI SDK nie podaje tokenów). Limit dzienny `DAILY_TOKEN_LIMIT` (domyślnie 10 000) liczony od północy czasu polskiego, w tej samej funkcji co limit godzinowy, niezależnie od niego.
- **Panel `/admin/security`**: najpierw sesja (inaczej `/login`), potem `ADMIN_EMAILS` (inaczej „Brak dostępu” i wpis „brak dostępu”), dopiero potem odczyt danych. Link „Bezpieczeństwo” widzi tylko administrator.
- **Świadomy wyjątek 5 — panel `/admin/dashboard` i `/admin/users`** (lekcja 11, W2, `lib/panel.ts`). Po sprawdzeniu sesji i `ADMIN_EMAILS` serwer czyta kluczem secret tylko liczniki: `user_id` i daty z `conversations`, tokeny z `api_usage`, rodzaje z `security_events` i listę kont z Supabase Auth. **Nigdy treści rozmów.** Blokada konta (`app/admin/users/akcje.ts`) to `ban_duration` z Supabase Auth: tylko administrator, tylko istniejące konto spoza `ADMIN_EMAILS`, nie własne; wpis „blokada konta”/„odblokowanie konta” w `security_events`. `sprawdzLimit()` odmawia zablokowanemu kontu od razu (403). Koszt to szacunek z `lib/ceny.ts`; model bez ceny = „brak danych”.
- **Strona powitalna** (lekcja 11, W1): `/` bez sesji pokazuje `components/Landing.tsx` (bez bazy i bez modelu). `proxy.ts` przepuszcza tylko dokładnie `/`; reszta stron dalej wymaga logowania.
- `proxy.ts` nie przekierowuje adresów `/api/` na `/login` — endpointy same odpowiadają 401.
- Agent niczego nie wysyła na zewnątrz. Wyniki automatów to wpisy w bazie, które czyta człowiek.
