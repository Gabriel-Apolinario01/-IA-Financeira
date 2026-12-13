import { AppearanceProvider } from "@/components/finpilot/appearance";
import type { Metadata } from "next";
import "driver.js/dist/driver.css";
import "./globals.css";
import "./tour.css";
import "./finpilot.css";
import "./entry.css";
import "./ledger.css";
import "./overview.css";
import "./product.css";
import "./landing.css";
import "./auth.css";
import "./savings.css";
import "./goals.css";
import "./assistant.css";
import "./learning.css";
import "./practice.css";
import "./settings.css";
import "./security.css";

export const metadata: Metadata = {
  title: "FinPilot — seu espaço financeiro",
  description: "Entenda seu orçamento, organize compromissos e planeje suas economias. Uma decisão possível de cada vez.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased"><AppearanceProvider>{children}</AppearanceProvider></body>
    </html>
  );
}
