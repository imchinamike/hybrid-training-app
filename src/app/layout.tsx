import Access from "./Access";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hybrid Training",
  description: "Private training log",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {process.env.NEXT_PUBLIC_TRAINING_MODE === "test" && (
          <div className="bg-amber-300 px-3 py-2 text-center text-sm font-semibold text-zinc-950">
            TEST · Separate training database
          </div>
        )}
        <Access>{children}</Access>
      </body>
    </html>
  );
}
