-- Zadanie 9: to samo zdarzenie z webhooka (event_id) zapisujemy tylko raz.
-- Uruchomione 2026-12-10 w projekcie xfmszjtaipinafflkjwf. Można uruchomić ponownie.
-- Briefingi z harmonogramu i ręczne nie mają numeru zdarzenia (null), więc ich to nie dotyczy.
alter table public.briefings add column if not exists event_id text;
create unique index if not exists briefings_event_id_unikalny
  on public.briefings (event_id) where event_id is not null;
