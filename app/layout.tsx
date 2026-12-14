import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import VirtualAttendant from "./atendimento-virtual";
import "./globals.css";

export const metadata: Metadata = {
  title: "CoopSun | Propostas & Energia Solar",
  description: "Dimensione sistemas, construa propostas e mostre o valor da energia solar.",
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
      <body className="antialiased">
        {children}
        <VirtualAttendant/>
        <a
          className="whatsapp-float"
          href="https://wa.me/5591988881609?text=Ol%C3%A1%2C%20CoopSun!%20Quero%20conversar%20sobre%20energia%20solar."
          target="_blank"
          rel="noreferrer"
          aria-label="Falar com a CoopSun no WhatsApp"
          title="Falar com a CoopSun no WhatsApp"
        >
          <MessageCircle size={26} />
        </a>
      </body>
    </html>
  );
}
