import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Back to Glory — Hackathon Command Center",
  description: "Track sign-ups, applicants, approvals, class shouts and OPENs. Live scoreboard, dashboard and daily log.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#060913] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
