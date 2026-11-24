// Lekcja 7, W3: kto jest zalogowany — avatar i imię z Google, a przy koncie e-mailowym sam e-mail.
// Brak zdjęcia: kółko z pierwszą literą imienia (albo e-maila), nie pusty obrazek.
export default function KtoZalogowany({
  imie,
  email,
  avatar,
}: {
  imie?: string | null;
  email?: string | null;
  avatar?: string | null;
}) {
  const nazwa = imie || email;
  if (!nazwa) return null;
  const litera = nazwa.trim().charAt(0).toUpperCase();
  return (
    <span className="kto-zalogowany" title={email ?? nazwa}>
      {avatar ? (
        // Zwykły img (polecenie z lekcji): zdjęcie z Google, bez pośrednictwa serwera.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="avatar" src={avatar} alt="" width={28} height={28} referrerPolicy="no-referrer" />
      ) : (
        <span className="avatar avatar-litera" aria-hidden="true">
          {litera}
        </span>
      )}
      <span className="kto-nazwa">{nazwa}</span>
    </span>
  );
}
