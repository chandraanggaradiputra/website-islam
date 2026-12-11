import type { MetadataRoute } from 'next';
import { getKajianList, getMasjidList, getArtikelList } from '@/lib/wordpress';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://banten-mengaji.vercel.app';
  const staticLastMod = new Date('2026-12-11T00:00:00Z');

  // Ambil data dinamis dari WP API
  const [kajianList, masjidList, artikelList] = await Promise.all([
    getKajianList(),
    getMasjidList(),
    getArtikelList(),
  ]);

  const dynamicKajian = kajianList.map((kajian) => ({
    url: `${baseUrl}/jadwal-kajian/${kajian.slug}`,
    lastModified: new Date((kajian as { modified?: string }).modified || kajian.date || staticLastMod),
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }));

  const dynamicMasjid = masjidList.map((masjid) => ({
    url: `${baseUrl}/masjid/${masjid.slug}`,
    lastModified: new Date((masjid as { modified?: string; date?: string }).modified || (masjid as { modified?: string; date?: string }).date || staticLastMod),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const dynamicArtikel = artikelList.map((artikel) => ({
    url: `${baseUrl}/artikel/${artikel.slug}`,
    lastModified: new Date((artikel as { modified?: string }).modified || artikel.date || staticLastMod),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const staticRoutes = [
    '',
    '/jadwal-kajian',
    '/masjid',
    '/artikel',
    '/jadwal-sholat',
    '/daftar-dkm',
    '/donasi',
    '/kebijakan-privasi',
    '/syarat-ketentuan',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: staticLastMod,
    changeFrequency: (route === '' ? 'daily' : 'weekly') as 'daily' | 'weekly',
    priority: route === '' ? 1 : 0.9,
  }));

  const panduanRoute = {
    url: `${baseUrl}/panduan-dkm`,
    lastModified: staticLastMod,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  };

  return [...staticRoutes, panduanRoute, ...dynamicKajian, ...dynamicMasjid, ...dynamicArtikel];
}
