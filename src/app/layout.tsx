import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Ертегі сандығы" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="kk">
      <body>{children}</body>
    </html>
  );
}
