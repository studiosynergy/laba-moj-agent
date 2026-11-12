"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Login() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    setBusy(false);
    if (res.ok) {
      setPassword("");
      router.refresh();
    } else {
      setError((await res.text()) || "Nie udało się zalogować.");
    }
  }

  return (
    <main className="chat login">
      <div className="login-karta">
      <div className="marka">
        <span className="logo" aria-hidden="true">N</span>
        <div>
          <h1>Asystent Studio Nova</h1>
          <p className="podtytul">Wpisz hasło warsztatowe, żeby wejść</p>
        </div>
      </div>
      <form className="composer" onSubmit={onSubmit}>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Hasło warsztatowe"
          aria-label="Hasło"
          autoFocus
        />
        <button type="submit" disabled={!password || busy}>
          {busy ? "Sprawdzam…" : "Wejdź"}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      </div>
    </main>
  );
}
