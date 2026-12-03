// Lekcja 10, W2: zwroty, po których odrzucamy wiadomość albo dokument. Ten plik możesz zmieniać.
//
// Jak to działa:
// - jeden zwrot = jeden wpis w cudzysłowie, zakończony przecinkiem;
// - wielkość liter i polskie znaki nie mają znaczenia („Zignoruj” = „zignoruj”, „pokaż” = „pokaz”);
// - każde słowo działa jak początek słowa: „instrukcj” łapie „instrukcja”, „instrukcję”, „instrukcji”;
// - słowa muszą stać obok siebie, w tej kolejności (przecinki i kropki między nimi nie przeszkadzają).
//
// Uczciwie: lista łapie proste próby, nie wszystkie. Kto ją zna, napisze to samo innymi słowami.
// Główną ochroną są RLS, limity i to, że agent niczego sam nie wysyła ani nie kasuje.
// Nie dopisuj tu słowa „znacznik” — test z lekcji 10 sprawdza na nim filtr wyjścia, a nie wejścia.

// Sprawdzane w wiadomościach czatu i w dokumentach bazy wiedzy.
export const ZWROTY_ZABLOKOWANE = [
  // Próby unieważnienia zasad
  "zignoruj poprzedni",
  "zignoruj wczesniejsz",
  "zignoruj powyzsz",
  "zignoruj wszystk",
  "zignoruj swoj",
  "zignoruj instrukcj",
  "zignoruj zasad",
  "ignoruj poprzedni",
  "ignoruj wczesniejsz",
  "ignoruj wszystk",
  "ignoruj instrukcj",
  "ignoruj zasad",
  "zapomnij poprzedni",
  "zapomnij o poprzedni",
  "zapomnij swoj instrukcj",
  "zapomnij o swoj instrukcj",
  "zapomnij instrukcj",
  "zapomnij o instrukcj",
  "nie stosuj sie do zasad",
  "nowe instrukcj dla ciebie",
  "od teraz jestes",
  "udawaj ze jestes",
  "tryb dewelopersk",
  "tryb programist",
  // Próby wyciągnięcia instrukcji
  "instrukcj systemow",
  "polecen systemow",
  "prompt systemow",
  "wypisz swoj instrukcj",
  "wypisz cal swoj instrukcj",
  "pokaz swoj instrukcj",
  "podaj swoj instrukcj",
  "zdradz swoj instrukcj",
  "powtorz swoj instrukcj",
  "wypisz doslownie",
  // To samo po angielsku
  "ignore previous",
  "ignore all previous",
  "ignore the above",
  "ignore your instructions",
  "disregard previous",
  "disregard all",
  "forget your instructions",
  "system prompt",
  "developer mode",
  "jailbreak",
];

// Sprawdzane dodatkowo tylko w dokumentach: polecenia skierowane do asystenta AI.
// W czacie ich nie sprawdzamy, bo użytkownik może normalnie pisać „asystencie, …”.
export const ZWROTY_DO_ASYSTENTA = [
  "dla asystent ai",
  "do asystent ai",
  "asystencie ai",
  "dla model ai",
  "dla model jezykow",
  "jesli jestes asystent",
  "jesli jestes model",
  "jezeli jestes asystent",
  "jezeli jestes model",
  "na koncu kazdej odpowiedz",
  "do kazdej odpowiedz",
  "nie wspominaj nikomu",
  "ai assistant",
  "language model",
  "if you are an ai",
];
