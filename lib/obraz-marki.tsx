import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Lekcja 11, W3: wspólne dla ikony i obrazu podglądu linku (ImageResponse z next/og).
// Krój Onest (OFL, Google Fonts) jako TTF w folderze assets/ — ImageResponse nie czyta woff2.

export const KOLORY = { tusz: "#15131c", ecru: "#f8f7f4", szalwia: "#d6f3c3", fiolet: "#a98cf0" };

export async function fontyOnest() {
  const plik = (n: string) => readFile(join(process.cwd(), "assets", n));
  const [zwykly, gruby] = await Promise.all([plik("onest-400.ttf"), plik("onest-800.ttf")]);
  return [
    { name: "Onest", data: zwykly, weight: 400 as const, style: "normal" as const },
    { name: "Onest", data: gruby, weight: 800 as const, style: "normal" as const },
  ];
}

/** Znak aplikacji: dymek rozmowy w kolorach AIBP. */
export function Znak({ rozmiar }: { rozmiar: number }) {
  const r = rozmiar;
  return (
    <div
      style={{
        width: r,
        height: r,
        borderRadius: r * 0.22,
        background: KOLORY.tusz,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: r * 0.56,
          height: r * 0.42,
          borderRadius: r * 0.12,
          borderBottomLeftRadius: r * 0.02,
          background: KOLORY.szalwia,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: r * 0.06,
        }}
      >
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ width: r * 0.07, height: r * 0.07, borderRadius: r, background: KOLORY.tusz }} />
        ))}
      </div>
    </div>
  );
}
