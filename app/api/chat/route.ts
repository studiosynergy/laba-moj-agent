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
import { aktualnyCzas } from "@/lib/narzedzia";
import { DOZWOLONE_TYPY, MAX_ROZMIAR_B, rozmiarDataUrl } from "@/lib/obrazy";

export const maxDuration = 30;

export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  if (!isValidSession(readCookie(req, SESSION_COOKIE))) {
    return new Response("Brak sesji. Odśwież stronę i wpisz hasło.", { status: 401 });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  // Bez konfiguracji nie udajemy odpowiedzi, tylko mówimy, czego brakuje.
  if (!apiKey || !model) {
    const missing = [!apiKey && "OPENROUTER_API_KEY", !model && "OPENROUTER_MODEL"]
      .filter(Boolean)
      .join(" i ");
    return new Response(
      `Brak konfiguracji: uzupełnij ${missing} w pliku .env.local i uruchom serwer ponownie.`,
      { status: 500 },
    );
  }

  const { messages }: { messages: UIMessage[] } = await req.json();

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

  const openrouter = createOpenRouter({ apiKey });

  const result = streamText({
    model: openrouter.chat(model),
    instructions: STUDIO_NOVA_INSTRUCTIONS,
    messages: await convertToModelMessages(messages),
    // Narzędzia: model sam decyduje, czy ich użyć.
    // webSearch to gotowe narzędzie OpenRouter: wyszukiwanie wykonuje OpenRouter/Google, nie nasz serwer.
    tools: {
      web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "native" }),
      // Własne narzędzie: opis i kod w lib/narzedzia.ts.
      aktualnyCzas,
    },
    // Bezpiecznik: najwyżej 5 kroków (wywołań modelu) na jedną odpowiedź.
    stopWhen: isStepCount(5),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Przekaż do przeglądarki źródła znalezione przez wyszukiwanie.
      sendSources: true,
      // Godzina odpowiedzi z serwera: pokazujemy ją jako „pobrano”.
      // Model: identyfikator z odpowiedzi API, czyli ten, który naprawdę odpowiedział.
      messageMetadata: ({ part }) => {
        if (part.type === "start") return { createdAt: Date.now() };
        if (part.type === "finish-step") return { model: part.response.modelId };
        return undefined;
      },
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return "Model nie odpowiedział. Sprawdź klucz i nazwę modelu w .env.local albo spróbuj ponownie.";
      },
    }),
  });
}
