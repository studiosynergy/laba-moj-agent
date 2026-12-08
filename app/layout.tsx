import type { Metadata } from "next";
import "./globals.css";
import BezStarychDanych from "@/components/BezStarychDanych";

// Lekcja 11, W3: pełne adresy obrazów (podgląd linku) z publicznego adresu aplikacji.
const adres = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: adres ? new URL(adres) : undefined,
  title: "Asystent · AI Business Partners",
  description: "Szkice odpowiedzi na maile klientów, zgodne z ofertą firmy. Ty sprawdzasz i wysyłasz.",
  openGraph: {
    title: "Asystent AI Business Partners",
    description: "Odpowiedź dla klienta gotowa, zanim skończysz kawę. Agent pisze szkic, Ty sprawdzasz i wysyłasz.",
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
