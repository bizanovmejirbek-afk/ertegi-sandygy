import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Lora, Nunito } from "next/font/google";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import "./globals.css";

const lora = Lora({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["500", "700"],
  style: ["normal", "italic"],
  variable: "--font-lora",
  display: "swap",
});

const nunito = Nunito({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["500", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = { title: "Ертегі сандығы" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="kk" data-scroll-behavior="smooth" className={`${lora.variable} ${nunito.variable}`}>
      <body>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
