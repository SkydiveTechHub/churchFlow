import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({ variable: "--font-sans-var", subsets: ["latin"] });
const display = Fraunces({ variable: "--font-display-var", subsets: ["latin"], axes: ["opsz"] });

export const metadata: Metadata = {
  title: { default: "ChurchFlow", template: "%s · ChurchFlow" },
  description: "One church. Many departments. One coordinated workflow.",
};

export const viewport: Viewport = {
  themeColor: "#34449a",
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
