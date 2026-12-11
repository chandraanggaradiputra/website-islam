import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Footer } from "@/components/layout/Footer";
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { Header } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { JsonLd } from '@/components/seo/JsonLd';
import { getWebSiteJsonLd } from '@/lib/schema';
import { PwaHandler } from '@/components/pwa/PwaHandler';
import clsx from 'clsx';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: '#093c96',
};

export const metadata: Metadata = {
  title: {
    default: "Banten Mengaji | Direktori Masjid & Jadwal Kajian Sunnah Banten",
    template: "%s - Banten Mengaji",
  },
  description: "Pusat informasi jadwal kajian Islam ilmiah bermanhaj Salafus Shalih dan direktori masjid di seluruh Provinsi Banten.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://banten-mengaji.vercel.app'),
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Banten Mengaji',
  },
  icons: {
    icon: '/icon-192.png',
    shortcut: '/icon-192.png',
    apple: '/icon-192.png',
  },
  verification: {
    google: 'mdKrf2CGmVDCr4rmjjEzuIZ1Vr1RVbqgo-Js5ukYfbM',
  },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    siteName: 'Banten Mengaji',
    title: 'Banten Mengaji | Direktori Masjid & Jadwal Kajian Sunnah Banten',
    description: 'Pusat informasi jadwal kajian Islam ilmiah bermanhaj Salafus Shalih dan direktori masjid di seluruh Provinsi Banten.',
    images: [
      {
        url: '/og-banten-mengaji.png',
        width: 1200,
        height: 630,
        alt: 'Banten Mengaji - Jadwal Kajian Sunnah & Direktori Masjid Banten',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Banten Mengaji | Direktori Masjid & Jadwal Kajian Sunnah Banten',
    description: 'Pusat informasi jadwal kajian Islam ilmiah bermanhaj Salafus Shalih dan direktori masjid di seluruh Provinsi Banten.',
    images: ['/og-banten-mengaji.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const orgSchema = getWebSiteJsonLd();

  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className={clsx('flex', 'flex-col', 'bg-slate-50', 'dark:bg-slate-950', 'min-h-full', 'text-slate-900', 'dark:text-slate-100', 'transition-colors', 'duration-200')}>
        <JsonLd data={orgSchema} />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ToastProvider>
            <Header />
            <main className={clsx('flex-grow', 'mx-auto', 'px-4', 'py-8', 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]', 'md:pb-0', 'container')}>
              {children}
            </main>
            <BottomNav />
            <Footer />
            <PwaHandler />
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
