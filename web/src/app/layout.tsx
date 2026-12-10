import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Suspense } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { BottomNav } from "@/components/BottomNav";
import { ServiceWorker } from "@/components/ServiceWorker";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

// Archivo is a variable font with a width axis: the same family gives us wide, heavy
// headings and normal-width body text. next/font downloads it at build time and serves it
// from our own domain, so there's no request to Google from the visitor's browser.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  // Full URL used for share images (og:image), so links pasted in chats show a preview.
  metadataBase: new URL(process.env.SITE_URL ?? "https://repwise-rust.vercel.app"),
  title: "RepWise",
  applicationName: "RepWise",
  description: "Log your lifts and health, see your progress, and get a weekly coach report.",
  appleWebApp: { capable: true, title: "RepWise", statusBarStyle: "black-translucent" },
  openGraph: {
    title: "RepWise",
    description: "A gym and health tracker that shows you your progress.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // lets the bottom nav sit above the iPhone home bar
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d0c" },
    { media: "(prefers-color-scheme: light)", color: "#f4f5f0" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <AuthProvider>
          {children}
          {/* The nav reads the current URL, which is request-time data on dynamic routes. */}
          <Suspense fallback={null}>
            <Sidebar />
            <BottomNav />
          </Suspense>
          <ServiceWorker />
        </AuthProvider>
      </body>
    </html>
  );
}
