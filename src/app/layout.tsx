import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Providers } from "@/client/providers";
import { THEME_INIT_SCRIPT } from "@/client/theme";
import "./globals.css";

/**
 * Signifly sets everything in Aeonik Regular (a licensed face). Geist is a
 * free stand-in with similar geometry; swapping in Aeonik is a change to
 * this one declaration (via next/font/local).
 */
const brand = Geist({
  variable: "--font-brand",
  subsets: ["latin", "latin-ext"],
  weight: ["400"],
});

export const metadata: Metadata = {
  title: { default: "Signifly Foosball", template: "%s · Signifly Foosball" },
  description: "Live scores for every foosball match, on every screen. No more lost score sheets.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={brand.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      {/* Extensions like Grammarly stamp attributes on <body> before hydration. Only affects this element's own attributes. */}
      <body className="min-h-dvh" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
