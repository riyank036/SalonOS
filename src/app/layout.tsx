import type { Metadata } from "next";
import "./globals.css";
import "./components.css";
import "./foundation.css";

export const metadata: Metadata = {
  title: "SalonOS AI — Design Preview",
  description: "SalonOS AI interface foundation and layout previews.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
