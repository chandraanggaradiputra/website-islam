import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Donasi Operasional & Dakwah',
  description: 'Salurkan infaq dan sedekah terbaik untuk mendukung operasional portal dakwah, direktori masjid, dan syiar kajian sunnah di Provinsi Banten.',
  alternates: {
    canonical: '/donasi',
  },
  openGraph: {
    title: 'Donasi Operasional & Dakwah | Banten Mengaji',
    description: 'Dukung operasional portal informasi kajian sunnah dan direktori masjid di Provinsi Banten.',
    url: '/donasi',
  },
};

export default function DonasiLayout({ children }: { children: React.ReactNode }) {
  return children;
}
