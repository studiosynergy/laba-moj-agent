import { ImageResponse } from "next/og";
import { Znak } from "@/lib/obraz-marki";

// Lekcja 11, W3: ikona na ekranie głównym telefonu (iPhone i manifest).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<Znak rozmiar={180} />, size);
}
