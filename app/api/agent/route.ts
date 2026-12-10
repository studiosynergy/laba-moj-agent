import { after } from "next/server";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { brakSesji, supabaseUzytkownika, zalogowanyUzytkownik } from "@/lib/auth";
import { STUDIO_NOVA_INSTRUCTIONS } from "@/lib/studio-nova";
import { searchKnowledgeNarzedzie } from "@/lib/wiedza";
import {
  czasNarzedzie,
  kalkulator,
  narzedzieDiagnostyki,
  narzedzieObrazu,
  narzedziePobieraniaObrazu,
  notatki,
  pogodaNarzedzie,
  swietaNarzedzie,
  szukajObrazu,
  walutyNarzedzie,
  wikipediaNarzedzie,
} from "@/lib/narzedzia";
import { analizujWiadomosc, zapytanieSchema } from "@/lib/analiza";
import { DOZWOLONE_TYPY, MAX_ROZMIAR_B, rozmiarDataUrl } from "@/lib/obrazy";
import {
  LIMIT_CZASU_ZADANIA_MS,
  LIMIT_KROKOW,
  instrukcjaPodsumowania,
  nowyStan,
  powodZatrzymania,
  zHamulcami,
} from "@/lib/hamulce";
import { NIE_MOGE_POKAZAC, sprawdzWiadomosc, strumienPoFiltrze, tekstNiedozwolony, type Odrzucenie } from "@/lib/ochrona";
import { sprawdzLimit, zapiszZuzycie } from "@/lib/limity";
import { zapiszZdarzenie } from "@/lib/zdarzenia";
import { dodajZuzycie, noweZuzycie } from "@/lib/zuzycie";
import { istniejeRozmowa, poprawnyNumer, tekstWiadomosci, utworzRozmowe, zapiszWymiane } from "@/lib/rozmowy";
import { instrukcjaProfilu, wczytajProfil, zapiszProfilNarzedzie, type Profil } from "@/lib/profil";

// Limit Vercela dla całego wywołania. Musi być dłuższy niż limit zadania agenta (60 s, lib/hamulce.ts),
// żeby agent zdążył sam się zatrzymać i oddać wynik częściowy, zanim Vercel go utnie.
export const maxDuration = 75;

// Jeden endpoint agenta (lekcja 3, W3):
// - mode "chat": rozmowa ze streamingiem i narzędziami,
// - mode "analyze": wynik strukturalny (analiza JSON z lekcji 2).
export async function POST(req: Request) {
  // Najpierw sesja: bez niej nie dotykamy modelu.
  const uzytkownik = await zalogowanyUzytkownik();
  if (!uzytkownik) return brakSesji();

  const body = await req.json().catch(() => null);
  const trybAnalizy = body?.mode === "analyze";

  // Lekcja 10, W2: wspólny limit wywołań — zaraz po logowaniu, przed walidacją i przed modelem.
  const model = process.env.OPENROUTER_MODEL;
  const limit = await sprawdzLimit(uzytkownik, trybAnalizy ? "analiza" : "czat", model);
  if (!limit.ok) {
    return trybAnalizy
      ? Response.json({ ok: false, komunikat: limit.komunikat }, { status: limit.status })
      : new Response(limit.komunikat, { status: limit.status });
  }

  // Lekcja 7, W2: połączenie z bazą jako zalogowana osoba — użyte też do zapisu po zakończeniu odpowiedzi.
  const bazaUzytkownika = await supabaseUzytkownika();

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || !model) {
    const missing = [!apiKey && "OPENROUTER_API_KEY", !model && "OPENROUTER_MODEL"]
      .filter(Boolean)
      .join(" i ");
    return new Response(
      `Brak konfiguracji: uzupełnij ${missing} w pliku .env.local i uruchom serwer ponownie.`,
      { status: 500 },
    );
  }

  const openrouter = createOpenRouter({ apiKey });

  // --- Tryb analizy: wynik strukturalny, sprawdzony schematem na serwerze ---
  if (trybAnalizy) {
    const { mode: _mode, ...reszta } = body;
    const zapytanie = zapytanieSchema.safeParse(reszta);
    if (!zapytanie.success) {
      return Response.json(
        { ok: false, komunikat: "Wpisz wiadomość do analizy (maksymalnie 4000 znaków)." },
        { status: 400 },
      );
    }
    // Lekcja 10, W3: tokeny z AI SDK trafiają do wiersza api_usage tego wywołania.
    const zuzycie = noweZuzycie();
    const rezultat = await analizujWiadomosc(openrouter.chat(model), zapytanie.data.wiadomosc, zuzycie);
    await zapiszZuzycie(limit.id, zuzycie);
    // Lekcja 10, W2: filtr wyjścia — szkic ze znacznikiem albo fragmentem instrukcji nie trafia do przeglądarki.
    if (rezultat.ok && tekstNiedozwolony(rezultat.wynik.draft)) {
      await zapiszZdarzenie(uzytkownik, "zatrzymana odpowiedź", "analiza: znacznik albo fragment instrukcji w szkicu");
      return Response.json({ ok: false, komunikat: NIE_MOGE_POKAZAC }, { status: 422 });
    }
    return Response.json(rezultat, { status: rezultat.ok ? 200 : 502 });
  }

  if (body?.mode !== "chat" || !Array.isArray(body.messages)) {
    return new Response('Nieznany tryb. Dozwolone: "chat" albo "analyze".', { status: 400 });
  }

  // --- Tryb rozmowy: streaming i narzędzia ---
  const odPrzegladarki = body.messages as UIMessage[];

  // Lekcja 10, W2: walidacja wejścia. Ostatnia wiadomość musi przejść sprawdzenie, inaczej model nie jest wywoływany.
  const ostatnia = odPrzegladarki.at(-1);
  if (!ostatnia || ostatnia.role !== "user" || !Array.isArray(ostatnia.parts)) {
    return new Response("Brak wiadomości do wysłania.", { status: 400 });
  }
  const problem = problemWiadomosci(ostatnia);
  if (problem) {
    // Lekcja 10, W3: do rejestru idzie tylko powód, nigdy treść odrzuconej wiadomości.
    await zapiszZdarzenie(uzytkownik, "odrzucone wejście", problem.powod);
    return new Response(problem.komunikat, { status: 400 });
  }

  // Z historii z przeglądarki bierzemy tylko wiadomości użytkownika i asystenta (bez „system”).
  // Wcześniejsze wiadomości użytkownika, które nie przechodzą walidacji, nie trafiają do modelu,
  // choć zostają w oknie rozmowy.
  const messages = odPrzegladarki.filter(
    (m) =>
      m === ostatnia ||
      (Array.isArray(m.parts) && (m.role === "assistant" || (m.role === "user" && !problemWiadomosci(m)))),
  );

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

  // Lekcja 5, W2: rozmowa w bazie. Pierwsza wiadomość tworzy nową rozmowę;
  // numer z przeglądarki przyjmujemy tylko, jeśli taka rozmowa istnieje.
  const tekstUzytkownika = tekstWiadomosci(ostatnia);
  let conversationId: number;
  try {
    const zPrzegladarki = poprawnyNumer(body.conversationId);
    if (zPrzegladarki) {
      // Lekcja 7, W2 standard: numer z przeglądarki to tylko prośba. RLS pokazuje wyłącznie własne rozmowy,
      // więc cudza (albo nieistniejąca) wygląda tak samo: „Nie znaleziono” — bez zapisu i bez żadnych danych.
      if (!(await istniejeRozmowa(zPrzegladarki))) {
        return new Response("Nie znaleziono rozmowy.", { status: 404 });
      }
      conversationId = zPrzegladarki;
    } else {
      conversationId = await utworzRozmowe(tekstUzytkownika);
    }
  } catch (error) {
    console.error("Błąd bazy:", error);
    return new Response("Baza danych nie odpowiada. Sprawdź NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY w .env.local.", {
      status: 503,
    });
  }

  // Lekcja 5, W3: przed każdą odpowiedzią serwer wczytuje profil z bazy i dokleja go do instrukcji.
  // Gdy baza nie odpowie, agent działa dalej, tylko bez pamięci o użytkowniku.
  let profil: Profil | null = null;
  try {
    profil = await wczytajProfil();
  } catch (error) {
    console.error("Błąd odczytu profilu:", error);
  }
  const instrukcje = STUDIO_NOVA_INSTRUCTIONS + instrukcjaProfilu(profil);

  // Lista nazw dla diagnostyki (uzupełniana niżej, żeby nie odwoływać się do tools w jego definicji).
  const nazwyNarzedzi: string[] = [];
  const stan = nowyStan();
  const tools = zHamulcami({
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
    generujObraz: narzedzieObrazu(apiKey, uzytkownik),
    szukajObrazu,
    // Zadanie 10: tylko ze stron, które użytkownik sam wpisał (lib/adresy.ts).
    pobierzObraz: narzedziePobieraniaObrazu(
      messages.filter((m) => m.role === "user").map(tekstWiadomosci),
      uzytkownik,
    ),
    // Lekcja 5, W3: zapis faktów o użytkowniku do user_profiles (granice w lib/profil.ts).
    zapiszProfil: zapiszProfilNarzedzie,
    // Lekcja 6, W3: wyszukiwanie w bazie wiedzy (tylko odczyt, granice w lib/wiedza.ts).
    searchKnowledge: searchKnowledgeNarzedzie,
  }, stan);
  nazwyNarzedzi.push(...Object.keys(tools));

  // Lekcja 10, W3: tokeny zapisujemy po KAŻDYM kroku (onStepEnd), a nie dopiero po całej odpowiedzi.
  // Dzięki temu przerwana rozmowa też liczy się do limitu dziennego.
  const zuzycie = noweZuzycie();
  let zatrzymanie: string | null = null;
  let liczbaKrokow = 0;
  let liczbaWywolan = 0;
  const result = streamText({
    model: openrouter.chat(model),
    instructions: instrukcje,
    // tools przekazujemy też tutaj, żeby w historii rozmowy obraz zamienił się na krótki tekst.
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: isStepCount(LIMIT_KROKOW),
    // Twardy limit czasu całego zadania: po 60 s przerywamy, nawet w trakcie kroku.
    // Zamknięcie karty NIE przerywa modelu (celowo): inaczej rozłączając się, można by omijać licznik tokenów.
    abortSignal: AbortSignal.timeout(LIMIT_CZASU_ZADANIA_MS),
    onStepEnd: async ({ usage, response }) => {
      dodajZuzycie(zuzycie, usage, response.modelId);
      await zapiszZuzycie(limit.id, zuzycie);
    },
    // Pętla ReAct: przed każdym krokiem sprawdzamy hamulce (kroki, wywołania narzędzi, czas).
    // Gdy któryś zadziała, wyłączamy narzędzia i każemy podsumować — zamiast pustej odpowiedzi.
    prepareStep: async ({ stepNumber, steps }) => {
      const wywolaniaWKrokach = steps.reduce((n, krok) => n + krok.toolCalls.length, 0);
      const powod = powodZatrzymania(stepNumber, wywolaniaWKrokach, stan);
      if (!powod) return {};
      zatrzymanie = powod;
      return { toolChoice: "none", instructions: instrukcje + instrukcjaPodsumowania(powod) };
    },
  });

  // Vercel ma poczekać na koniec odpowiedzi i zapis tokenów, nawet gdy przeglądarka się rozłączy.
  after(async () => {
    await result.consumeStream({ onError: () => {} }); // błąd obsługuje już onError niżej
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      // Lekcja 10, W2: filtr wyjścia — całą odpowiedź zbieramy i sprawdzamy, zanim cokolwiek trafi do przeglądarki
      // i do zapisu w onEnd. Odpowiedź pojawia się w całości, bez pisania na żywo (świadoma decyzja).
      stream: strumienPoFiltrze(result.stream, () =>
        zapiszZdarzenie(uzytkownik, "zatrzymana odpowiedź", "czat: znacznik albo fragment instrukcji w odpowiedzi"),
      ),
      sendSources: true,
      messageMetadata: ({ part }) => {
        // conversationId mówi przeglądarce, do której rozmowy dopisywać kolejne wiadomości.
        if (part.type === "start") return { createdAt: Date.now(), conversationId };
        if (part.type === "finish-step") {
          liczbaKrokow += 1;
          return { model: part.response.modelId, kroki: liczbaKrokow };
        }
        if (part.type === "tool-call") liczbaWywolan += 1;
        if (part.type === "finish") {
          return { kroki: liczbaKrokow, wywolania: liczbaWywolan, czasMs: Date.now() - stan.start, zatrzymanie };
        }
        return undefined;
      },
      // Zapis po zakończeniu odpowiedzi (nie każdy kawałek streamingu): pytanie + gotowa odpowiedź, raz.
      onEnd: async ({ responseMessage }) => {
        try {
          await zapiszWymiane(conversationId, tekstUzytkownika, tekstWiadomosci(responseMessage), bazaUzytkownika);
        } catch (error) {
          console.error("Błąd zapisu rozmowy:", error);
        }
      },
      onError: (error) => {
        console.error("Błąd agenta:", error);
        return "Model nie odpowiedział. Sprawdź klucz i nazwę modelu w .env.local albo spróbuj ponownie.";
      },
    }),
  });
}

// Tekst wiadomości użytkownika (bez dopisków o obrazie). Wiadomość z samym zdjęciem nie jest „pusta”.
function problemWiadomosci(message: UIMessage): Odrzucenie | null {
  const tekst = message.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n");
  const maZdjecie = message.parts.some((p) => p.type === "file");
  if (maZdjecie && !tekst.trim()) return null;
  return sprawdzWiadomosc(tekst);
}
