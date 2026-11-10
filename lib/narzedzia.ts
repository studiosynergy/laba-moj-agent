import { tool } from "ai";
import { z } from "zod";

// Własne narzędzie (function calling).
// description + inputSchema = to, co widzi model.
// execute = czynność, którą wykonuje nasz serwer. Model tego kodu nie widzi.
export const aktualnyCzas = tool({
  description:
    "Podaje dzisiejszą datę, dzień tygodnia i godzinę w Polsce (strefa Europe/Warsaw). " +
    "Użyj zawsze, gdy pytanie dotyczy „dziś”, „jutro”, „wczoraj”, dnia tygodnia, godziny " +
    "albo liczenia dni (np. „ile dni do…”, „za ile dni”). Nie zgaduj daty z pamięci.",
  inputSchema: z.object({}),
  execute: async () => {
    const teraz = new Date();
    const strefa = "Europe/Warsaw";
    return {
      data: teraz.toLocaleDateString("pl-PL", { timeZone: strefa, dateStyle: "long" }),
      dataISO: teraz.toLocaleDateString("sv-SE", { timeZone: strefa }), // RRRR-MM-DD
      dzienTygodnia: teraz.toLocaleDateString("pl-PL", { timeZone: strefa, weekday: "long" }),
      godzina: teraz.toLocaleTimeString("pl-PL", { timeZone: strefa, hour: "2-digit", minute: "2-digit" }),
      strefa,
    };
  },
});
