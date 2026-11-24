-- Lekcja 7, W2 standard — poprawka po teście konta B.
-- Dotąd reguła dla wiadomości sprawdzała tylko „czy wiadomość jest Twoja”.
-- Konto B mogło więc dokleić SWOJĄ wiadomość do numeru rozmowy konta A
-- (A jej nie widzi, ale w bazie powstaje śmieć przypięty do cudzej rozmowy).
-- Teraz wiadomość wolno zapisać tylko do WŁASNEJ rozmowy — tak samo jak fragment do własnego dokumentu.
-- Wklej całość w Supabase → SQL Editor → Run. Bezpieczne do ponownego uruchomienia.

drop policy if exists "tylko wlasne wiadomosci" on public.messages;
create policy "tylko wlasne wiadomosci" on public.messages
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
