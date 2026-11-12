import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";
import { STUDIO_NOVA_INSTRUCTIONS } from "@/lib/studio-nova";
import {
  czasNarzedzie,
  kalkulator,
  narzedzieDiagnostyki,
  narzedzieObrazu,
  notatki,
  pobierzObraz,
  pogodaNarzedzie,
  swietaNarzedzie,
  szukajObrazu,
  walutyNarzedzie,
  wikipediaNarzedzie,
} from "@/lib/narzedzia";
import { analizujWiadomosc, zapytanieSchema } from "@/lib/analiza";
import { DOZWOLONE_TYPY, MAX_ROZMIAR_B, rozmiarDataUrl } from "@/lib/obrazy";

export const maxDuration = 60;

// Bezpiecznik: najwyżej tyle kroków modelu na jedną odpowiedź (W2 podniesie do 6).
const LIMIT_KROKOW = 5;

// Jeden endpoint agenta (lekcja 3, W3):
// - mode "chat": rozmowa ze streamingiem i narzędziami,
// - mode "analyze": wynik strukturalny (analiza JSON z lekcji 2).
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return new Response("Brak sesji. Odśwież stronę i wpisz hasło.", { status: 401 });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    const missing = [!apiKey && "OPENROUTER_API_KEY", !model && "OPENROUTER_MODEL"]
      .filter(Boolean)
      .join(" i ");
    return new Response(
      `Brak konfiguracji: uzupełnij ${missing} w pliku .env.local i uruchom serwer ponownie.`,
      { status: 500 },
    );
  }

  const body = await req.json().catch(() => null);
  const openrouter = createOpenRouter({ apiKey });

  // --- Tryb analizy: wynik strukturalny, sprawdzony schematem na serwerze ---
  if (body?.mode === "analyze") {
    const { mode: _mode, ...reszta } = body;
    const zapytanie = zapytanieSchema.safeParse(reszta);
    if (!zapytanie.success) {
      return Response.json(
        { ok: false, komunikat: "Wpisz wiadomość do analizy (maksymalnie 4000 znaków)." },
        { status: 400 },
      );
    }
    const rezultat = await analizujWiadomosc(openrouter.chat(model), zapytanie.data.wiadomosc);
    return Response.json(rezultat, { status: rezultat.ok ? 200 : 502 });
  }

  if (body?.mode !== "chat" || !Array.isArray(body.messages)) {
    return new Response('Nieznany tryb. Dozwolone: "chat" albo "analyze".', { status: 400 });
  }

  // --- Tryb rozmowy: streaming i narzędzia ---
  const messages = body.messages as UIMessage[];

  // Zdjęcia sprawdza serwer: tylko jpg/png/webp i najwyżej 4 MB na plik.
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type !== "file") continue;
      if (!DOZWOLONE_TYPY.includes(part.mediaType) || rozmiarDataUrl(part.url) > MAX_ROZMIAR_B) {
        return new Response("Zdjęcie musi być w formacie JPG, PNG lub WEBP i mieć najwyżej 4 MB.", {
          status: 400,
        });
      }
    }
  }

  // Lista nazw dla diagnostyki (uzupełniana niżej, żeby nie odwoływać się do tools w jego definicji).
  const nazwyNarzedzi: string[] = [];
  const tools = {
    // Gotowe narzędzie OpenRouter: wyszukiwanie wykonuje OpenRouter/Google.
    web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "native" }),
    // Własne narzędzia: opis i kod w lib/narzedzia.ts, pobieranie danych w lib/zrodla.ts.
    pogoda: pogodaNarzedzie,
    waluty: walutyNarzedzie,
    swieta: swietaNarzedzie,
    wikipedia: wikipediaNarzedzie,
    kalkulator,
    czas: czasNarzedzie,
    notatki,
    diagnostyka: narzedzieDiagnostyki({ model, narzedzia: () => nazwyNarzedzi, limitKrokow: LIMIT_KROKOW }),
    generujObraz: narzedzieObrazu(apiKey),
    szukajObrazu,
    pobierzObraz,
  };
  nazwyNarzedzi.push(...Object.keys(tools));

  const result = streamText({
    model: openrouter.chat(model),
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    // tools przekazujemy też tutaj, żeby w historii rozmowy obraz zamienił się na krótki tekst.
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: isStepCount(LIMIT_KROKOW),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendSources: true,
      messageMetadata: ({ part }) => {
        if (part.type === "start") return { createdAt: Date.now() };
        if (part.type === "finish-step") return { model: part.response.modelId };
        return undefined;
      },
      onError: (error) => {
        console.error("Błąd agenta:", error);
        return "Model nie odpowiedział. Sprawdź klucz i nazwę modelu w .env.local albo spróbuj ponownie.";
      },
    }),
  });
}
