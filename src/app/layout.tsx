import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Sora } from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({ variable: "--font-sans-var", subsets: ["latin"] });
const display = Sora({ variable: "--font-display-var", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "KYNETX", template: "%s · KYNETX" },
  description: "One church. Many departments. One coordinated workflow.",
};

export const viewport: Viewport = {
  themeColor: "#0e1026",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
