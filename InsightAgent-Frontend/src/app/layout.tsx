import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { ClerkProvider } from "@clerk/nextjs";

const inter = Inter({ subsets: ["latin"] });

const SITE_URL = "https://insight-agent-frontend-lilac.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "InsightAgent — AI Business Intelligence for CSV Data",
    template: "%s | InsightAgent",
  },
  description:
    "Upload multiple CSV datasets, ask questions in plain English, and get instant read-only SQL queries, interactive charts, and exportable CSV/PDF reports.",
  keywords: [
    "AI business intelligence",
    "CSV analytics",
    "text to SQL",
    "data visualization",
    "agentic BI",
    "Next.js",
    "NestJS",
  ],
  openGraph: {
    type: "website",
    siteName: "InsightAgent",
    url: SITE_URL,
    title: "InsightAgent — AI Business Intelligence for CSV Data",
    description:
      "Turn raw CSV files into instant SQL, interactive charts, and actionable business recommendations in plain English.",
  },
  twitter: {
    card: "summary_large_image",
    title: "InsightAgent — AI Business Intelligence for CSV Data",
    description:
      "Upload CSVs, ask in plain English, and get read-only SQL, interactive charts, and PDF/CSV reports.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" className="dark" suppressHydrationWarning>
        <body className={inter.className} suppressHydrationWarning>
          <AuthProvider>{children}</AuthProvider>
          <Toaster position="top-right" />
        </body>
      </html>
    </ClerkProvider>
  );
}
