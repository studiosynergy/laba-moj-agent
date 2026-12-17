"use client";

import { useChat } from "@ai-sdk/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Analiza from "@/components/Analiza";
import { PRZYKLADOWE_PYTANIE } from "@/lib/produkt";
import PrzelacznikTrybu from "@/components/PrzelacznikTrybu";
import { DOZWOLONE_TYPY, MAX_OPIS_OBRAZU, MAX_ROZMIAR_B } from "@/lib/obrazy";
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from "ai";
import KtoZalogowany from "@/components/KtoZalogowany";

// Etykiety użytych narzędzi nad odpowiedzią. Brak narzędzi = brak etykiet.
const NAZWY_NARZEDZI: Record<string, string> = {
  web_search: "🔎 wyszukiwanie",
  pogoda: "🌤️ pogoda",
  waluty: "💱 waluty",
  swieta: "📅 święta",
  wikipedia: "📚 Wikipedia",
  kalkulator: "🧮 kalkulator",
  czas: "🕒 czas",
  notatki: "📝 notatki",
  diagnostyka: "🩺 diagnostyka",
  generujObraz: "🎨 obraz",
  szukajObrazu: "🖼️ szukam obrazów",
  pobierzObraz: "📥 pobieram obrazek",
  zapiszProfil: "🧠 zapamiętuję",
  searchKnowledge: "🗂️ baza wiedzy",
};

// Jeden endpoint agenta: czat idzie do /api/agent w trybie "chat".
const transport = new DefaultChatTransport({ api: "/api/agent", body: { mode: "chat" } });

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
// Wygenerowany obraz w rozmowie. poIndeksie = po której wiadomości go pokazać.
type Obraz = { id: string; opis: string; wzor?: string; url?: string; model?: string; blad?: string; poIndeksie: number };

function czytajJakoDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Pogrubienie **tak** jako <b> — bez biblioteki Markdown i bez wstawiania HTML.
function Tekst({ tekst }: { tekst: string }) {
  const kawalki = tekst.split(/\*\*(.+?)\*\*/g);
  return <>{kawalki.map((k, i) => (i % 2 === 1 ? <b key={i}>{k}</b> : k))}</>;
}

// Lekcja 4, W2: kroki pętli ReAct nad odpowiedzią, np. „1. czas → 2. pogoda”.
// Krok zaczyna się od części step-start; w jednym kroku może być kilka narzędzi.
function nazwaNarzedzia(part: UIMessage["parts"][number]) {
  if (isToolUIPart(part)) return getToolName(part);
  return null;
}

function Kroki({ message }: { message: UIMessage }) {
  if (message.role !== "assistant") return null;
  const kroki: string[][] = [];
  for (const part of message.parts) {
    if (part.type === "step-start") kroki.push([]);
    const nazwa = nazwaNarzedzia(part);
    if (nazwa) {
      if (kroki.length === 0) kroki.push([]);
      kroki[kroki.length - 1].push(nazwa);
    }
  }
  // Pokazujemy tylko kroki z narzędziami; ostatni krok (sama odpowiedź) nie ma narzędzia.
  const zNarzedziami = kroki.filter((k) => k.length > 0);
  if (zNarzedziami.length < 2) return null;
  const opis = (lista: string[]) => {
    const licz = new Map<string, number>();
    for (const n of lista) licz.set(n, (licz.get(n) ?? 0) + 1);
    return [...licz].map(([n, ile]) => (ile > 1 ? `${n} ×${ile}` : n)).join(" + ");
  };
  return (
    <ol className="kroki" aria-label="Kroki agenta">
      {zNarzedziami.map((k, i) => (
        <li key={i}>
          <span className="nr">{i + 1}.</span> {opis(k)}
        </li>
      ))}
    </ol>
  );
}

type MetaZadania = { kroki?: number; wywolania?: number; czasMs?: number; zatrzymanie?: string | null };

function Limit({ message }: { message: UIMessage }) {
  const meta = message.metadata as MetaZadania | undefined;
  if (message.role !== "assistant" || !meta?.zatrzymanie) return null;
  return <p className="limit">⏸ Zatrzymałem się ({meta.zatrzymanie}). Poniżej to, co udało się ustalić.</p>;
}

// Licznik pod odpowiedzią: kroki modelu, wywołania narzędzi i czas. To nie zawsze ta sama liczba.
function Licznik({ message }: { message: UIMessage }) {
  const meta = message.metadata as MetaZadania | undefined;
  if (message.role !== "assistant" || meta?.kroki === undefined) return null;
  const sekundy = ((meta.czasMs ?? 0) / 1000).toLocaleString("pl-PL", { maximumFractionDigits: 1 });
  return (
    <small className="licznik">
      kroki: {meta.kroki} · wywołania narzędzi: {meta.wywolania ?? 0} · czas: {sekundy} s
    </small>
  );
}

function Model({ message }: { message: UIMessage }) {
  const model = (message.metadata as { model?: string } | undefined)?.model;
  if (message.role !== "assistant" || !model) return null;
  return <small className="model">model: {model}</small>;
}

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
      <small>pobrano: {pobrano} (czas polski)</small>
    </div>
  );
}

type ChatProps = {
  // Lekcja 5, W2: ostatnia rozmowa z bazy (wczytana na serwerze w app/page.tsx).
  poczatkowaRozmowa: number | null;
  poczatkoweWiadomosci: UIMessage[];
  bladBazy?: string;
  // Lekcja 5, W3: imię z profilu — do powitania w nowej rozmowie.
  imie?: string | null;
  email?: string | null;
  imieKonta?: string | null;
  avatar?: string | null;
  // Lekcja 10, W2: link do bazy wiedzy widzi tylko administrator (decyzja zapada na serwerze, w app/page.tsx).
  admin?: boolean;
};

export default function Chat({ poczatkowaRozmowa, poczatkoweWiadomosci, bladBazy, imie, email, imieKonta, avatar, admin = false }: ChatProps) {
  const router = useRouter();
  const [tryb, setTryb] = useState<"czat" | "analiza">("czat");
  const [text, setText] = useState("");
  // Numer rozmowy w bazie. null = nowa rozmowa (serwer założy ją przy pierwszej wiadomości).
  const [rozmowaId, setRozmowaId] = useState<number | null>(poczatkowaRozmowa);
  const { messages, sendMessage, status, error } = useChat({
    transport,
    messages: poczatkoweWiadomosci,
    // Serwer odsyła numer rozmowy w metadanych odpowiedzi — zapamiętujemy go do kolejnych wiadomości.
    // Bierzemy go tylko z właśnie zakończonej odpowiedzi, nigdy ze starych wiadomości na ekranie.
    onFinish: ({ message }) => {
      const id = (message.metadata as { conversationId?: number } | undefined)?.conversationId;
      if (id) setRozmowaId(id);
    },
  });

  // Adres w pasku przeglądarki pokazuje bieżącą rozmowę — dzięki temu F5 otwiera tę samą rozmowę.
  useEffect(() => {
    if (!rozmowaId) return;
    const adres = `/?rozmowa=${rozmowaId}`;
    if (window.location.pathname + window.location.search !== adres) {
      window.history.replaceState(null, "", adres);
    }
  }, [rozmowaId]);
  const [plik, setPlik] = useState<File | undefined>();
  const [bladPliku, setBladPliku] = useState<string | undefined>();
  const [obrazy, setObrazy] = useState<Obraz[]>([]);
  const [generuje, setGeneruje] = useState(false);
  const plikRef = useRef<HTMLInputElement>(null);

  const busy = status === "submitted" || status === "streaming" || generuje;
  const canSend = text.trim().length > 0 && !busy;

  function wybierzPlik(file: File | undefined) {
    setBladPliku(undefined);
    if (!file) return setPlik(undefined);
    // Szybkie sprawdzenie w przeglądarce. Serwer sprawdza to samo jeszcze raz.
    if (!DOZWOLONE_TYPY.includes(file.type)) {
      setBladPliku("Dodaj zdjęcie JPG, PNG lub WEBP.");
    } else if (file.size > MAX_ROZMIAR_B) {
      setBladPliku("Zdjęcie jest za duże. Maksymalnie 4 MB.");
    } else {
      return setPlik(file);
    }
    setPlik(undefined);
    if (plikRef.current) plikRef.current.value = "";
  }

  async function wygenerujObraz() {
    const opis = text.trim();
    if (!opis || busy) return;
    if (opis.length > MAX_OPIS_OBRAZU) {
      setBladPliku(`Opis obrazu może mieć najwyżej ${MAX_OPIS_OBRAZU} znaków.`);
      return;
    }
    const id = crypto.randomUUID();
    // Załączone zdjęcie idzie jako wzór do przeróbki.
    const wzor = plik ? await czytajJakoDataUrl(plik) : undefined;
    setObrazy((o) => [...o, { id, opis, wzor, poIndeksie: messages.length }]);
    setText("");
    wybierzPlik(undefined);
    if (plikRef.current) plikRef.current.value = "";
    setGeneruje(true);
    try {
      const res = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(wzor ? { prompt: opis, image: wzor } : { prompt: opis }),
      });
      const data = await res.json().catch(() => ({}));
      setObrazy((o) =>
        o.map((x) =>
          x.id === id
            ? res.ok
              ? { ...x, url: data.image, model: data.model }
              : { ...x, blad: data.error || "Nie udało się wygenerować obrazu." }
            : x,
        ),
      );
    } catch {
      setObrazy((o) => o.map((x) => (x.id === id ? { ...x, blad: "Brak połączenia z serwerem." } : x)));
    } finally {
      setGeneruje(false);
    }
  }

  function pokazObrazy(poIndeksie: number) {
    return obrazy
      .filter((o) => o.poIndeksie === poIndeksie)
      .map((o) => (
        <div key={o.id} className="message assistant">
          <strong>AI · obraz</strong>
          {o.wzor && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="miniatura" src={o.wzor} alt="zdjęcie wzorcowe" />
          )}
          <p className="opis-obrazu">„{o.opis}”{o.wzor ? " (na podstawie zdjęcia)" : ""}</p>
          {o.url ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="obraz" src={o.url} alt={o.opis} />
              <small className="model">model: {o.model}</small>
            </>
          ) : o.blad ? (
            <p className="error">{o.blad}</p>
          ) : (
            <p className="waiting">Generuję obraz…</p>
          )}
        </div>
      ));
  }

  // Nowa, pusta rozmowa. Stara zostaje w bazie.
  // Przejście pod /?nowa=1 tworzy czat od zera — bez resztek poprzedniej rozmowy w pamięci przeglądarki.
  function nowaRozmowa() {
    if (busy) return;
    // Znacznik czasu sprawia, że każde kliknięcie daje nowy adres, a więc czysty czat.
    router.push(`/?nowa=${Date.now()}`);
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    // Pełne przejście czyści z pamięci strony rozmowę i dane poprzedniej osoby.
    window.location.replace("/login");
  }

  return (
    <main className="chat">
      <header className="topbar">
        <div className="marka">
          <span className="plakietka-asystent">Agent AI</span>
          <h1>AI Business Partners</h1>
          <p className="podtytul">Szkice odpowiedzi dla klientów — do sprawdzenia przez pracownika</p>
        </div>
        <div className="akcje">
          <button type="button" className="link" onClick={nowaRozmowa} disabled={busy}>
            + Nowa rozmowa
          </button>
          <Link href="/history" className="link">
            Historia
          </Link>
          <Link href="/profile" className="link">
            Profil
          </Link>
          {admin && (
            <Link href="/upload" className="link">
              Baza wiedzy
            </Link>
          )}
          {admin && (
            <Link href="/admin/dashboard" className="link">
              Panel
            </Link>
          )}
          <Link href="/email-triage" className="link">
            Triage
          </Link>
          <Link href="/misje" className="link">
            Misje
          </Link>
          <Link href="/briefings" className="link">
            Briefingi
          </Link>
          <Link href="/dashboard" className="link">
            Podróż →
          </Link>
          <PrzelacznikTrybu />
          <KtoZalogowany imie={imieKonta} email={email} avatar={avatar} />
          <button type="button" className="link" onClick={logout}>
            Wyloguj
          </button>
        </div>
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
            {bladBazy && <p className="error">{bladBazy}</p>}
            {/* Nowa rozmowa zaczyna się powitaniem: po imieniu, a bez imienia — pytanie, jak się zwracać. */}
            {messages.length === 0 && (
              <div className="message assistant powitanie">
                <strong>AI</strong>
                <p>
                  {imie
                    ? `Cześć, ${imie}! W czym mogę dziś pomóc?`
                    : "Cześć! Jak mam się do Ciebie zwracać? Napisz też, w czym mogę pomóc."}
                </p>
              </div>
            )}
            {/* Lekcja 11: jeden gotowy przykład do kliknięcia w nowej rozmowie. */}
            {messages.length === 0 && (
              <button
                type="button"
                className="przyklad-pytania"
                disabled={busy}
                onClick={() => sendMessage({ text: PRZYKLADOWE_PYTANIE }, { body: { conversationId: rozmowaId } })}
              >
                <span>Przykład do kliknięcia</span>
                {PRZYKLADOWE_PYTANIE}
              </button>
            )}

            {pokazObrazy(0)}
            {messages.map((message, indeks) => (
              <div key={message.id} className="wpis">
              <div className={`message ${message.role}`}>
                <strong>{message.role === "user" ? "Ty" : "AI"}</strong>
                <Etykiety message={message} />
                <Kroki message={message} />
                <Limit message={message} />
                {message.parts.map((part, i) => {
                  if (part.type === "text") return <p key={`${message.id}-${i}`}><Tekst tekst={part.text} /></p>;
                  // Obraz z narzędzia agenta: pokazujemy go w rozmowie.
                  if (isToolUIPart(part) && getToolName(part) === "generujObraz") {
                    if (part.state !== "output-available") {
                      return <p key={`${message.id}-${i}`} className="waiting">Generuję obraz…</p>;
                    }
                    const wynik = part.output as { ok: boolean; image?: string; model?: string; blad?: string };
                    return wynik.ok ? (
                      <div key={`${message.id}-${i}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="obraz" src={wynik.image} alt="wygenerowany obraz" />
                        <small className="model">model obrazu: {wynik.model}</small>
                      </div>
                    ) : (
                      <p key={`${message.id}-${i}`} className="error">{wynik.blad}</p>
                    );
                  }
                  // Obrazek pobrany ze strony (narzędzie pobierzObraz).
                  if (isToolUIPart(part) && getToolName(part) === "pobierzObraz") {
                    if (part.state !== "output-available") {
                      return <p key={`${message.id}-${i}`} className="waiting">Pobieram obrazek…</p>;
                    }
                    const wynik = part.output as
                      | { ok: true; strona: string; obrazy: { dataUrl: string; zrodlo: string; opis: string }[] }
                      | { ok: false; blad: string };
                    if (!wynik.ok) return <p key={`${message.id}-${i}`} className="error">{wynik.blad}</p>;
                    return (
                      <div key={`${message.id}-${i}`} className="galeria pobrane">
                        {wynik.obrazy.map((o) => (
                          <figure key={o.zrodlo}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={o.dataUrl} alt={o.opis} />
                            <figcaption>
                              {o.opis} ·{" "}
                              <a href={o.zrodlo} target="_blank" rel="noopener noreferrer">źródło</a> ·{" "}
                              <a href={o.dataUrl} download>Pobierz</a>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    );
                  }
                  // Obrazki z internetu (Openverse): miniatura, autor, licencja, link do źródła.
                  if (isToolUIPart(part) && getToolName(part) === "szukajObrazu") {
                    if (part.state !== "output-available") {
                      return <p key={`${message.id}-${i}`} className="waiting">Szukam obrazków…</p>;
                    }
                    const wynik = part.output as
                      | { ok: true; obrazy: { tytul: string; miniatura: string; autor: string; licencja: string; zrodlo: string }[] }
                      | { ok: false; blad: string };
                    if (!wynik.ok) return <p key={`${message.id}-${i}`} className="error">{wynik.blad}</p>;
                    return (
                      <div key={`${message.id}-${i}`} className="galeria">
                        {wynik.obrazy.map((o) => (
                          <figure key={o.miniatura}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={o.miniatura} alt={o.tytul} />
                            <figcaption>
                              {o.tytul} · {o.autor} · {o.licencja}
                              {o.zrodlo && (
                                <>
                                  {" · "}
                                  <a href={o.zrodlo} target="_blank" rel="noopener noreferrer">źródło</a>
                                </>
                              )}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    );
                  }
                  if (part.type === "file" && part.mediaType.startsWith("image/")) {
                    return (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={`${message.id}-${i}`} className="miniatura" src={part.url} alt={part.filename ?? "zdjęcie"} />
                    );
                  }
                  return null;
                })}
                <Zrodla message={message} />
                <Licznik message={message} />
                <Model message={message} />
              </div>
              {pokazObrazy(indeks + 1)}
              </div>
            ))}

            {status === "submitted" && <p className="waiting">Agent pisze</p>}
            {error && (
              <p className="error">{error.message || "Coś poszło nie tak. Spróbuj ponownie."}</p>
            )}
          </section>

          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSend) return;
              // Numer rozmowy idzie do serwera, żeby wiadomość dopisała się do właściwej rozmowy.
              const opcje = { body: { conversationId: rozmowaId } };
              if (plik) {
                const lista = new DataTransfer();
                lista.items.add(plik);
                sendMessage({ text: text.trim(), files: lista.files }, opcje);
              } else {
                sendMessage({ text: text.trim() }, opcje);
              }
              setText("");
              wybierzPlik(undefined);
              if (plikRef.current) plikRef.current.value = "";
            }}
          >
            <label className={`dodaj-zdjecie${busy ? " wylaczone" : ""}`}>
              📎 Dodaj zdjęcie
              <input
                ref={plikRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                disabled={busy}
                onChange={(e) => wybierzPlik(e.target.files?.[0])}
              />
            </label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Napisz wiadomość…"
              aria-label="Wiadomość"
            />
            <button type="submit" disabled={!canSend}>
              {busy ? "Czekam…" : "Wyślij"}
            </button>
            <button type="button" className="drugi" disabled={!canSend} onClick={wygenerujObraz}>
              {generuje ? "Generuję obraz…" : "Wygeneruj obraz"}
            </button>
          </form>
          {(plik || bladPliku) && (
            <p className={bladPliku ? "error" : "zalacznik"}>
              {bladPliku ?? `Załączone zdjęcie: ${plik?.name}`}
            </p>
          )}
        </>
      )}
    </main>
  );
}
