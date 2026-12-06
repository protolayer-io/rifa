import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getConfig } from "@/lib/config";
import { getDb } from "@/lib/db";
import { listImages } from "@/lib/images";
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
  const cover = listImages(getDb())[0];
  const image = cover
    ? { url: `/api/images/${cover.id}?v=og`, width: 1200, height: 630 }
    : { url: "/og-rifa.jpg", width: 800, height: 800 };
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
          ...image,
          alt: cover?.alt || `${raffleName} — comprá tu número y participá`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url],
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
