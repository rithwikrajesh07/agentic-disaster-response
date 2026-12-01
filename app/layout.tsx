import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AegisUAV — Agentic Disaster Assessment & Response",
  description:
    "UAV/satellite imagery damage detection, georeferencing, and multi-agent emergency response planner.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        {/* Local Leaflet CSS avoids Next.js 16 Turbopack/PostCSS loader bug on node_modules CSS */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/leaflet/leaflet.css" />
      </head>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
