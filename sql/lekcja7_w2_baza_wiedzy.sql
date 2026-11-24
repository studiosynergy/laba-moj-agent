-- Lekcja 7, W2 standard: baza wiedzy osobno dla każdego konta.
-- Wklej całość w Supabase → SQL Editor → Run. Bezpieczne do ponownego uruchomienia.

-- 1. Każdy dokument i fragment dostaje właściciela. Baza wpisuje go sama: to zalogowana osoba.
alter table public.documents
  add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;
alter table public.chunks
  add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;

-- 2. Dokumenty dodane przed kontami (cennik, FAQ, regulamin AIBP) przypisujemy do konta Bartka,
--    żeby nie zniknęły. Fragmenty dostają właściciela swojego dokumentu.
update public.documents
  set user_id = (select id from auth.users where email = 'bartlomiej.stanek@studiosynergy.pl')
  where user_id is null;
update public.chunks c
  set user_id = d.user_id
  from public.documents d
  where d.id = c.document_id and c.user_id is null;

-- 3. RLS zostaje włączony.
alter table public.documents enable row level security;
alter table public.chunks enable row level security;

-- 4. Polityki: zalogowana osoba czyta, dodaje, zmienia i usuwa tylko swoje dokumenty i fragmenty.
drop policy if exists "tylko wlasne dokumenty" on public.documents;
create policy "tylko wlasne dokumenty" on public.documents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Fragment wolno dodać tylko do WŁASNEGO dokumentu (nie da się „podrzucić” fragmentu do cudzego).
drop policy if exists "tylko wlasne fragmenty" on public.chunks;
create policy "tylko wlasne fragmenty" on public.chunks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

-- 5. Zalogowane osoby mogą korzystać z tych tabel (w granicach polityk).
grant select, insert, update, delete on table public.documents, public.chunks to authenticated;

-- 6. Wyszukiwanie zwraca tylko fragmenty zalogowanej osoby.
--    Funkcja działa z uprawnieniami wywołującego (RLS i tak filtruje), a warunek user_id = auth.uid()
--    to drugi zamek: bez zalogowania (auth.uid() puste) nie zwróci nic.
create or replace function public.match_chunks(query_embedding vector, match_count integer default 3)
returns table (id bigint, document_id bigint, title text, content text, similarity double precision)
language sql
stable
security invoker
set search_path to 'public', 'extensions'
as $$
  select c.id, c.document_id, d.title, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  join documents d on d.id = c.document_id
  where c.user_id = (select auth.uid())
    and d.user_id = (select auth.uid())
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

revoke execute on function public.match_chunks(vector, integer) from public, anon;
grant execute on function public.match_chunks(vector, integer) to authenticated;

-- 7. Szybsze filtrowanie po właścicielu.
create index if not exists documents_user_id_idx on public.documents (user_id);
create index if not exists chunks_user_id_idx on public.chunks (user_id);
