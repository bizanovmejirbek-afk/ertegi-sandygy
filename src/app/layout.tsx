import type { Metadata } from "next";
import { ROOT_METADATA } from "@/lib/site";
import type { ReactNode } from "react";
import { Literata, Golos_Text } from "next/font/google";
import { Header } from "@/components/Header";
import { MusicProvider } from "@/components/MusicProvider";
import { Footer } from "@/components/Footer";
import { INTRO_INIT_SCRIPT } from "@/lib/intro-script";
import { HOME_POSTER_PRELOAD_SCRIPT, THEME_INIT_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

const literata = Literata({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "600", "800"],
  style: ["normal", "italic"],
  variable: "--font-literata",
  display: "swap",
});

const golos = Golos_Text({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-golos",
  display: "swap",
});

export const metadata: Metadata = ROOT_METADATA;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="kk"
      data-theme="day"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${literata.variable} ${golos.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + HOME_POSTER_PRELOAD_SCRIPT + INTRO_INIT_SCRIPT }} />
      </head>
      <body>
        <MusicProvider>
          <Header />
          {children}
          <Footer />
        </MusicProvider>
      </body>
    </html>
  );
}
