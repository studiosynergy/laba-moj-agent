import type { Metadata } from "next";
import "./globals.css";
import BezStarychDanych from "@/components/BezStarychDanych";

export const metadata: Metadata = {
  title: "Asystent · AI Business Partners",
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
