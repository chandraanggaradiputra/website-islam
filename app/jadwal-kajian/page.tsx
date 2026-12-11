import type { Metadata } from 'next';
import Link from 'next/link';
import { getKajianList } from '@/lib/wordpress';
import { KajianFilter } from '@/components/kajian/KajianFilter';
import { archiveExpiredKajian } from '@/lib/actions/kajian';
import { PushNotificationManager } from '@/components/pwa/PushNotificationManager';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Jadwal Kajian Sunnah di Banten',
  description: 'Temukan jadwal kajian Islam ilmiah bermanhaj Salafus Shalih di Serang, Cilegon, Tangerang, Pandeglang, Lebak, dan seluruh Provinsi Banten.',
  alternates: {
    canonical: '/jadwal-kajian',
  },
  openGraph: {
    title: 'Jadwal Kajian Sunnah di Banten | Banten Mengaji',
    description: 'Jadwal kajian rutin dan tematik di masjid-masjid Provinsi Banten.',
    url: '/jadwal-kajian',
  },
};

export default async function JadwalKajianPage() {
  const allKajian = await getKajianList();

  // Jalankan arsip otomatis di background untuk kajian aktif yang telah kedaluwarsa
  archiveExpiredKajian(allKajian).catch(() => {});

  // Teruskan seluruh kajian (aktif dan arsip) ke komponen filter ber-tab
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Jadwal Kajian Sunnah di Banten</h1>
        <p className="text-slate-600 dark:text-slate-400">Temukan jadwal kajian sunnah di Serang, Cilegon, Tangerang, Pandeglang, Lebak, dan sekitarnya.</p>
      </div>

      <PushNotificationManager mode="card" />

      <KajianFilter initialKajian={allKajian} />

      <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Indeks Jadwal Kajian Banten</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            {allKajian.slice(0, 20).map((k) => (
              <Link key={k.id} href={`/jadwal-kajian/${k.slug}`} className="text-[#093c96] dark:text-blue-400 hover:underline truncate">
                {k.title?.rendered?.replace(/&#8211;|&ndash;/g, '–') || k.slug}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-600 dark:text-slate-400">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Kajian Rutin &amp; Tematik</h2>
            <p>Jadwal kajian diperbarui langsung oleh pengurus DKM masjid resmi di seluruh wilayah Provinsi Banten.</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Cakupan Wilayah Banten</h2>
            <p>Meliputi Kota Serang, Kabupaten Serang, Kota Cilegon, Kota Tangerang, Kabupaten Tangerang, Tangerang Selatan, Pandeglang, dan Lebak.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
