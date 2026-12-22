import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Inter } from "next/font/google";
import "./globals.css";

const anekBangla = Anek_Bangla({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-anek-bangla",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "সার্বজনীন আনন্দ ভ্রমণ ২০২৭ | সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ",
  description:
    "সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ আয়োজিত সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — অনলাইন নিবন্ধন ও তথ্য বাতায়ন। তারিখ: ৫ ফেব্রুয়ারি ২০২৭, স্থান: আপন ভুবন, পুবাইল, গাজীপুর।",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1E3A8A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={`${anekBangla.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-[#FFFDF7] text-slate-900 antialiased selection:bg-[#D97706]/20 selection:text-[#1E3A8A]">
        {children}
      </body>
    </html>
  );
}
