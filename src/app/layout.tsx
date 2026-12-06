import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getConfig } from "@/lib/config";
import { currentRaffleName } from "@/lib/raffle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export function generateMetadata(): Metadata {
  const { appBaseUrl } = getConfig();
  const raffleName = currentRaffleName();
  const title = `${raffleName} — Elegí tus números y participá`;
  const description =
    "Elegí tus números de la suerte, pagá escaneando un QR y quedá registrado al instante. ¡Participá de la rifa!";

  return {
    metadataBase: new URL(appBaseUrl || "http://localhost:3000"),
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "es_AR",
      siteName: raffleName,
      images: [
        {
          url: "/og-rifa.jpg",
          width: 800,
          height: 800,
          alt: `${raffleName} — comprá tu número y participá`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og-rifa.jpg"],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
