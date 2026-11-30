import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Schedula — Effortless Appointment Scheduling",
  description:
    "Modern appointment booking SaaS powered by Next.js, Aiven PostgreSQL, Aiven Valkey, and Aiven Kafka.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
