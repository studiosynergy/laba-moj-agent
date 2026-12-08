import type { Metadata } from "next";
import "./globals.css";
import BezStarychDanych from "@/components/BezStarychDanych";

// Lekcja 11, W3: pełne adresy obrazów (podgląd linku) z publicznego adresu aplikacji.
const adres = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: adres ? new URL(adres) : undefined,
  title: "Asystent · AI Business Partners",
  description: "Prototyp agenta AI na stronę www. Odpowiada klientom z Twojego cennika, FAQ i regulaminu.",
  openGraph: {
    title: "Asystent AI Business Partners",
    description: "Twoja strona odpowiada klientom. Także o 23:00. Prototyp agenta AI na stronę www.",
    locale: "pl_PL",
    type: "website",
  },
};

// Ustawia zapisany tryb (jasny/ciemny) zanim strona się narysuje — bez mrugnięcia.
// Brak zapisu = zostaje ustawienie systemu.
const skryptTrybu = `try{var t=localStorage.getItem("tryb");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: skryptTrybu }} />
      </head>
      <body>
        <BezStarychDanych />
        {children}
      </body>
    </html>
  );
}
