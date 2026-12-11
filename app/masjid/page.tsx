import type { Metadata } from 'next';
import Link from 'next/link';
import { getMasjidList } from '@/lib/wordpress';
import { MasjidFilter } from '@/components/masjid/MasjidFilter';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Direktori Masjid Sunnah di Banten',
  description: 'Direktori lengkap masjid penyelenggara kajian Islam ilmiah bermanhaj Salaf di Kota Serang, Cilegon, Tangerang, Pandeglang, dan Lebak.',
  alternates: {
    canonical: '/masjid',
  },
  openGraph: {
    title: 'Direktori Masjid Sunnah di Banten | Banten Mengaji',
    description: 'Temukan informasi alamat, fasilitas, dan jadwal kajian masjid-masjid di Provinsi Banten.',
    url: '/masjid',
  },
};

export default async function MasjidPage() {
  const masjidList = await getMasjidList();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Direktori Masjid Sunnah di Banten</h1>
        <p className="text-slate-600 dark:text-slate-400">Temukan masjid-masjid sunnah di Serang, Cilegon, Tangerang, Pandeglang, Lebak, dan sekitarnya.</p>
      </div>

      <MasjidFilter initialMasjid={masjidList} />

      <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Daftar Masjid Terverifikasi</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            {masjidList.slice(0, 20).map((m) => (
              <Link key={m.id} href={`/masjid/${m.slug}`} className="text-[#093c96] dark:text-blue-400 hover:underline truncate">
                {m.title?.rendered?.replace(/&#8211;|&ndash;/g, '–') || m.slug}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-600 dark:text-slate-400">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Fasilitas &amp; Akses Jamaah</h2>
            <p>Dilengkapi informasi fasilitas parkir, area khusus akhawat, serta tautan peta lokasi resmi masjid.</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Pendaftaran DKM Masjid</h2>
            <p>Pengurus DKM di Provinsi Banten dapat mendaftarkan masjidnya secara gratis melalui halaman pendaftaran DKM.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
