import { ImageResponse } from "next/og";
import { KOLORY, Znak, fontyOnest } from "@/lib/obraz-marki";
import { NAZWA_PRODUKTU } from "@/lib/produkt";

// Lekcja 11, W3: obraz podglądu linku (komunikatory, LinkedIn). Styl strony powitalnej.
export const alt = `${NAZWA_PRODUKTU} — Twoja strona odpowiada klientom. Także o 23:00. Prototyp`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: KOLORY.ecru,
          fontFamily: "Onest",
          color: KOLORY.tusz,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -120,
            top: -160,
            width: 560,
            height: 560,
            borderRadius: 560,
            background: KOLORY.szalwia,
            opacity: 0.8,
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 30, fontWeight: 800 }}>
          <Znak rozmiar={64} />
          {NAZWA_PRODUKTU}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 82, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3, maxWidth: 980 }}>
            Twoja strona odpowiada klientom. Także o 23:00.
          </div>
          <div style={{ fontSize: 32, fontWeight: 400, color: "#5c5349", maxWidth: 900 }}>
            Prototyp agenta AI na stronę www. Odpowiada z Twojego cennika, FAQ i regulaminu.
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await fontyOnest() },
  );
}
