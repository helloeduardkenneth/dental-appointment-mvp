import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import "./globals.css";

const plusJakarta = localFont({
  src: [
    { path: "../fonts/plus-jakarta-400.ttf", weight: "400", style: "normal" },
    { path: "../fonts/plus-jakarta-500.ttf", weight: "500", style: "normal" },
    { path: "../fonts/plus-jakarta-600.ttf", weight: "600", style: "normal" },
    { path: "../fonts/plus-jakarta-700.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Brightshine Dental — Online Appointment Scheduling",
  description:
    "Book and manage dental appointments at Brightshine Dental in real time (Asia/Manila).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} scroll-pb-24`}>
      <head>
        <meta property="og:title" content="Brightshine Dental" />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body className={plusJakarta.className}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#0F5C54] focus:shadow-[0_2px_12px_rgba(15,23,42,0.08)] print:hidden"
        >
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
