import type { Metadata } from "next";
import "./globals.css";
import "@xyflow/react/style.css";

export const metadata: Metadata = {
  title: "CloudRoute — migration studio",
  description: "Plan a clear, practical route from your current infrastructure to AWS.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
