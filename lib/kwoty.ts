// Kwoty w szkicu („240 zł”, „1 200,00 PLN”) zapisane bez spacji, do porównania z bazą i mailem.
export function kwoty(tekst: string): string[] {
  return [...tekst.matchAll(/(\d{1,3}(?:[  .]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:zł|pln)/gi)].map(([, k]) =>
    k.replace(/[  .](?=\d{3})/g, ""),
  );
}
