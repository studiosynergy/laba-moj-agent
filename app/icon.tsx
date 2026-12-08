import { ImageResponse } from "next/og";
import { Znak } from "@/lib/obraz-marki";

// Lekcja 11, W3: ikona w karcie przeglądarki (favicon).
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<Znak rozmiar={64} />, size);
}
