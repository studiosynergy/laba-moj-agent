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
      messageMetadata: ({ part }) =>
        part.type === "start" ? { createdAt: Date.now() } : undefined,
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return "Model nie odpowiedział. Sprawdź klucz i nazwę modelu w .env.local albo spróbuj ponownie.";
      },
    }),
  });
}
