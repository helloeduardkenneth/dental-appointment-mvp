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
    <html lang="en" className={plusJakarta.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
