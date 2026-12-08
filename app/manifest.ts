import type { MetadataRoute } from "next";
import { NAZWA_PRODUKTU, OPIS_PRODUKTU } from "@/lib/produkt";

// Lekcja 11, W3: opis aplikacji do „Dodaj do ekranu głównego”. Bez trybu offline.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NAZWA_PRODUKTU,
    short_name: "Asystent AIBP",
    description: OPIS_PRODUKTU,
    start_url: "/",
    display: "standalone",
    background_color: "#f8f7f4",
    theme_color: "#15131c",
    lang: "pl",
    icons: [
      { src: "/icon", sizes: "64x64", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
