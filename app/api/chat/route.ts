import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { SESSION_COOKIE, isValidSession, readCookie } from "@/lib/session";
import { STUDIO_NOVA_INSTRUCTIONS } from "@/lib/studio-nova";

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
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => {
        console.error("Błąd OpenRouter:", error);
        return "Model nie odpowiedział. Sprawdź klucz i nazwę modelu w .env.local albo spróbuj ponownie.";
      },
    }),
  });
}
