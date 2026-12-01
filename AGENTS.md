<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Zasady tej aplikacji (lekcje 7–9)

- **Danych pilnuje baza (RLS), nie kod.** Rozmowy, wiadomości, profile i baza wiedzy idą wyłącznie połączeniem zalogowanej osoby (`supabaseUzytkownika()` z `lib/auth.ts`, klucz publishable + sesja). Tożsamość tylko z `getClaims()` na serwerze.
- **Endpoint dla człowieka** najpierw sprawdza zalogowaną osobę (`zalogowanyUzytkownik()` / `brakSesji()` → 401), zanim dotknie bazy albo modelu.
- **Świadomy wyjątek 1 — tabela `briefings` korzysta z klucza secret** (`supabase()` z `lib/supabase.ts`). Cron i webhook nie mają zalogowanej osoby, więc briefingi są wspólne i zapisuje je tylko serwer. Tym połączeniem nie czytamy ani nie zapisujemy żadnej innej tabeli.
- **Świadomy wyjątek 2 — endpointy dla automatu** (`/api/cron/*`, `/api/webhook`) zamiast zalogowanej osoby sprawdzają sekret z nagłówka `Authorization: Bearer …` (`sekretPoprawny()` z `lib/sekret.ts`) → 401, zanim wywołają model. Sekret nigdy w adresie URL ani w kodzie.
- `proxy.ts` nie przekierowuje adresów `/api/` na `/login` — endpointy same odpowiadają 401.
- Agent niczego nie wysyła na zewnątrz. Wyniki automatów to wpisy w bazie, które czyta człowiek.
