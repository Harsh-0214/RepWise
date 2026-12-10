import type { MetadataRoute } from "next";

// The web app manifest: what the phone uses when you "Add to Home Screen" (name, icon,
// colors, and opening full screen without the browser bar). Next.js serves it at
// /manifest.webmanifest and links it from every page.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RepWise",
    short_name: "RepWise",
    description: "Log your lifts and health, see your progress, get a weekly coach report.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0d0c",
    theme_color: "#0b0d0c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      // "maskable": extra padding so Android can crop it to a circle or squircle safely.
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
