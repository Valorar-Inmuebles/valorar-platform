import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { AdminProviders } from "@/providers/admin-providers";
import "./globals.css";
import "./admin-v2.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Valorar Admin",
    template: "%s | Valorar Admin",
  },
  description: "Panel administrativo de Valorar Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        data-app="admin"
        className="flex min-h-full flex-col bg-background font-sans text-foreground"
      >
        <AdminProviders>{children}</AdminProviders>
      </body>
    </html>
  );
}
