"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Chat() {
  const router = useRouter();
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

      <section className="messages" aria-label="Rozmowa">
        {messages.length === 0 && <p className="empty">Tu pojawi się rozmowa.</p>}

        {messages.map((message) => (
          <div key={message.id} className={`message ${message.role}`}>
            <strong>{message.role === "user" ? "Ty" : "AI"}</strong>
            {message.parts.map((part, i) =>
              part.type === "text" ? <p key={`${message.id}-${i}`}>{part.text}</p> : null,
            )}
          </div>
        ))}

        {status === "submitted" && <p className="waiting">AI pisze…</p>}
        {error && <p className="error">{error.message || "Coś poszło nie tak. Spróbuj ponownie."}</p>}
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
    </main>
  );
}
