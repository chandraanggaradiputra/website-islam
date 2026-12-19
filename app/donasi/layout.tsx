import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Donasi Operasional & Dakwah',
  description: 'Salurkan infaq untuk mendukung operasional server dan pengembangan portal Banten Mengaji.',
  alternates: {
    canonical: '/donasi',
  },
  openGraph: {
    title: 'Infaq Pengembangan Banten Mengaji',
    description: 'Dukung operasional server dan pengembangan portal informasi kajian sunnah di Provinsi Banten.',
    url: '/donasi',
  },
};

export default function DonasiLayout({ children }: { children: React.ReactNode }) {
  return children;
}
