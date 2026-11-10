"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Analiza from "@/components/Analiza";
import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Etykiety użytych narzędzi nad odpowiedzią. Brak narzędzi = brak etykiet.
const NAZWY_NARZEDZI: Record<string, string> = {
  web_search: "🔎 wyszukiwanie",
  aktualnyCzas: "🕒 aktualnyCzas",
};

function Etykiety({ message }: { message: UIMessage }) {
  const uzyte: string[] = [];
  for (const part of message.parts) {
    const nazwa = isToolUIPart(part)
      ? getToolName(part)
      : part.type === "source-url"
        ? "web_search"
        : null;
    if (nazwa && !uzyte.includes(nazwa)) uzyte.push(nazwa);
  }
  if (uzyte.length === 0) return null;
  return (
    <div className="etykiety">
      {uzyte.map((nazwa) => (
        <span key={nazwa} className="etykieta">
          {NAZWY_NARZEDZI[nazwa] ?? `🛠 ${nazwa}`}
        </span>
      ))}
    </div>
  );
}

// Lista źródeł pod odpowiedzią: tytuł, link i godzina pobrania (z serwera).
function Zrodla({ message }: { message: UIMessage }) {
  const zrodla = message.parts.filter((part) => part.type === "source-url");
  if (zrodla.length === 0) return null;

  const meta = message.metadata as { createdAt?: number } | undefined;
  const pobrano = new Date(meta?.createdAt ?? Date.now()).toLocaleString("pl-PL", {
    timeZone: "Europe/Warsaw",
    dateStyle: "short",
    timeStyle: "short",
  });

  return (
    <div className="zrodla">
      <strong>Źródła</strong>
      <ul>
        {zrodla.map((zrodlo) => (
          <li key={zrodlo.sourceId}>
            <a href={zrodlo.url} target="_blank" rel="noopener noreferrer">
              {zrodlo.title ?? new URL(zrodlo.url).hostname}
            </a>
          </li>
        ))}
      </ul>
      <small>pobrano: {pobrano}</small>
    </div>
  );
}

export default function Chat() {
  const router = useRouter();
  const [tryb, setTryb] = useState<"czat" | "analiza">("czat");
  const [text, setText] = useState("");
  const { messages, sendMessage, status, error } = useChat();

  const busy = status === "submitted" || status === "streaming";
  const canSend = text.trim().length > 0 && !busy;

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main className="chat">
      <header className="topbar">
        <h1>Mój chatbot</h1>
        <button type="button" className="link" onClick={logout}>
          Wyjdź
        </button>
      </header>

      <nav className="tryby" aria-label="Tryb pracy">
        <button
          type="button"
          className={tryb === "czat" ? "aktywny" : undefined}
          aria-pressed={tryb === "czat"}
          onClick={() => setTryb("czat")}
        >
          Czat
        </button>
        <button
          type="button"
          className={tryb === "analiza" ? "aktywny" : undefined}
          aria-pressed={tryb === "analiza"}
          onClick={() => setTryb("analiza")}
        >
          Analiza wiadomości
        </button>
      </nav>

      {tryb === "analiza" ? (
        <Analiza />
      ) : (
        <>
          <section className="messages" aria-label="Rozmowa">
            {messages.length === 0 && <p className="empty">Tu pojawi się rozmowa.</p>}

            {messages.map((message) => (
              <div key={message.id} className={`message ${message.role}`}>
                <strong>{message.role === "user" ? "Ty" : "AI"}</strong>
                <Etykiety message={message} />
                {message.parts.map((part, i) =>
                  part.type === "text" ? <p key={`${message.id}-${i}`}>{part.text}</p> : null,
                )}
                <Zrodla message={message} />
              </div>
            ))}

            {status === "submitted" && <p className="waiting">AI pisze…</p>}
            {error && (
              <p className="error">{error.message || "Coś poszło nie tak. Spróbuj ponownie."}</p>
            )}
          </section>

          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSend) return;
              sendMessage({ text: text.trim() });
              setText("");
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Napisz wiadomość…"
              aria-label="Wiadomość"
            />
            <button type="submit" disabled={!canSend}>
              {busy ? "Czekam…" : "Wyślij"}
            </button>
          </form>
        </>
      )}
    </main>
  );
}
