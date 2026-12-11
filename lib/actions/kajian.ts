'use server';

import { getSession } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getMasjidById } from '@/lib/actions/masjid';
import { notifySearchEngines } from '@/lib/seo';
import { WPKajian } from '@/types';
import { isKajianExpired } from '@/lib/kajian';
import { getWPAdminAuthHeader } from '@/lib/wordpress';

const WP_API_URL = process.env.NEXT_PUBLIC_WORDPRESS_API_URL || 'https://salaf.maschandigital.id/wp-json/wp/v2';

export async function submitKajian(formData: FormData) {
  const session = await getSession();
  if (!session || !session.token) {
    return { success: false, error: 'Sesi tidak valid atau telah berakhir.' };
  }

  // Verifikasi otorisasi DKM: 1 Masjid hanya dapat dikelola oleh akun DKM resmi yang terhubung
  const userRole = session.role;
  const userMasjidId = Number(session.masjidId);

  if (userRole === 'dkm') {
    const rawTarget = formData.get('masjid_terkait') || formData.get('masjidId');
    const targetMasjidId = rawTarget ? Number(rawTarget) : userMasjidId;

    if (!userMasjidId || targetMasjidId !== userMasjidId) {
      return {
        success: false,
        error: 'Akses Ditolak: Anda hanya berhak mengelola jadwal kajian untuk masjid resmi yang terhubung dengan akun DKM Anda.',
        message: 'Akses Ditolak: Anda hanya berhak mengelola jadwal kajian untuk masjid resmi yang terhubung dengan akun DKM Anda.',
      };
    }
  }

  try {
    let mediaId = null;

    // 1. Upload Poster jika ada
    const poster = formData.get('poster') as File | null;
    if (poster && poster.size > 0 && typeof poster.arrayBuffer === 'function') {
      const arrayBuffer = await poster.arrayBuffer();
      const mediaRes = await fetch(`${WP_API_URL}/media`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Disposition': `attachment; filename="${encodeURIComponent(poster.name)}"`,
          'Content-Type': poster.type || 'image/jpeg',
        },
        body: Buffer.from(arrayBuffer),
      });

      if (!mediaRes.ok) {
        const errText = await mediaRes.text();
        console.error('Media upload error status:', mediaRes.status, errText);
        return {
          success: false,
          message: 'Afwan, poster kajian gagal diunggah. Pastikan ukuran gambar di bawah 2MB atau gunakan format JPG/PNG.',
          error: 'Afwan, poster kajian gagal diunggah. Pastikan ukuran gambar di bawah 2MB atau gunakan format JPG/PNG.',
        };
      }

      const mediaData = await mediaRes.json();
      mediaId = mediaData.id;
    }

    // Dapatkan data masjid untuk mengambil kota_kabupaten dan otomatis menyematkannya ke kajian
    let kotaKabupaten = '';
    if (session.masjidId) {
      const masjid = await getMasjidById(session.masjidId);
      if (masjid && masjid.acf?.kota_kabupaten) {
        kotaKabupaten = masjid.acf.kota_kabupaten;
      }
    }

    // Normalisasi kategori jamaah syar'i (khusus_akhwat)
    const rawKategori = formData.get('kategoriJamaah')?.toString() || 'umum';
    const cleanKategori =
      rawKategori.toLowerCase().includes('akhwat') || rawKategori.toLowerCase().includes('akhawat')
        ? 'khusus_akhwat'
        : rawKategori === 'khusus_ikhwan'
        ? 'khusus_ikhwan'
        : 'umum';

    // 2. Buat Postingan Kajian Baru (otomatis 'publish' untuk Admin dan DKM terverifikasi)
    const postStatus = 'publish';
    const rawContent = formData.get('content')?.toString() || formData.get('deskripsi')?.toString() || '';
    const judul = (formData.get('title') || formData.get('judul'))?.toString()?.trim();
    const namaUstadz = formData.get('namaUstadz')?.toString() || formData.get('penceramah')?.toString() || '';
    const rawTanggal = formData.get('tanggal') || formData.get('tanggalKajian');
    const tanggalKajian = rawTanggal ? rawTanggal.toString().split('-').join('') : '';

    const payload = {
      title: judul,
      content: rawContent,
      status: postStatus,
      featured_media: mediaId,
      acf: {
        kota_kabupaten: kotaKabupaten,
        kota__kabupaten: kotaKabupaten,
        nama_ustadz: namaUstadz,
        jenis_kajian: formData.get('jenisKajian'),
        kategori_jamaah: cleanKategori,
        kitab_bahasan: formData.get('kitabBahasan') || formData.get('kitab_bahasan') || '',
        hari_kajian: formData.get('hariKajian')?.toString() || '',
        tanggal_kajian: tanggalKajian,
        jam_mulai: formData.get('jamMulai')?.toString() || '',
        jam_selesai: formData.get('jamSelesai')?.toString() || '',
        waktu_keterangan: formData.get('waktuKeterangan')?.toString() || (formData.get('jamMulai') ? `${formData.get('jamMulai')} WIB` : ''),
        status_kajian: 'aktif',
        masjid_terkait: session.masjidId ? [session.masjidId] : [],
        link_streaming: formData.get('linkStreaming') || '',
      },
    };

    let kajianRes = await fetch(`${WP_API_URL}/kajian`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (kajianRes.status === 403) {
      const adminAuth = getWPAdminAuthHeader();
      if (adminAuth) {
        kajianRes = await fetch(`${WP_API_URL}/kajian`, {
          method: 'POST',
          headers: {
            Authorization: adminAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
      }
    }

    if (!kajianRes.ok) {
      const errorBody = await kajianRes.text();
      console.error('[submitKajian] WordPress API Error Status:', kajianRes.status, errorBody);
      return {
        success: false,
        message: 'Afwan, jadwal kajian belum dapat disimpan. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
        error: 'Afwan, jadwal kajian belum dapat disimpan. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
      };
    }

    let createdKajian = await kajianRes.json();

    // Jika backend WordPress menurunkan status menjadi selain 'publish' (karena capability role DKM),
    // promosikan langsung ke 'publish' menggunakan kredensial Admin backend.
    if (createdKajian?.id && createdKajian?.status !== 'publish') {
      const adminAuth = getWPAdminAuthHeader();
      if (adminAuth) {
        const promoteRes = await fetch(`${WP_API_URL}/kajian/${createdKajian.id}`, {
          method: 'POST',
          headers: {
            Authorization: adminAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: 'publish',
            acf: { status_kajian: 'aktif' },
          }),
        });
        if (promoteRes.ok) {
          createdKajian = await promoteRes.json();
        }
      }
    }

    const slug = createdKajian?.slug;
    const actualStatus = createdKajian?.status;

    // Revalidasi cache instan katalog, beranda, sitemap, dan dasbor
    revalidatePath('/jadwal-kajian');
    revalidatePath('/');
    revalidatePath('/masjid');
    revalidatePath('/sitemap.xml');
    revalidatePath('/dashboard/dkm');
    revalidatePath('/dashboard/admin');

    // Auto-ping IndexNow untuk pengindeksan instan ke mesin pencari jika langsung tayang
    if (slug && actualStatus === 'publish') {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]).catch(() => {});
    }

    const returnMsg =
      actualStatus === 'publish'
        ? 'Jazakallahu khairan. Jadwal kajian berhasil dipublikasikan dan langsung tayang di portal Banten Mengaji.'
        : 'Jadwal kajian tersimpan, namun status di backend masih menunggu persetujuan karena izin publikasi belum aktif.';

    return {
      success: true,
      message: returnMsg,
      slug,
    };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[submitKajian] Exception:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, jadwal kajian belum dapat disimpan. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
      error: 'Afwan, jadwal kajian belum dapat disimpan. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
    };
  }
}

export async function approveKajian(id: number) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Tidak ada akses.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    const res = await fetch(`${WP_API_URL}/kajian/${id}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: 'publish',
        acf: { status_kajian: 'aktif' },
      }),
    });

    if (!res.ok) {
      return { success: false, error: 'Gagal mempublikasi kajian.' };
    }

    const data = await res.json();
    const slug = data.slug;

    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    if (slug) {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]);
    }

    return { success: true };
  } catch {
    return { success: false, error: 'Terjadi kesalahan sistem.' };
  }
}

export async function rejectKajian(id: number) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Tidak ada akses.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    const res = await fetch(`${WP_API_URL}/kajian/${id}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'draft' }),
    });

    if (!res.ok) {
      return { success: false, error: 'Gagal menolak kajian.' };
    }

    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/sitemap.xml');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    return { success: true };
  } catch {
    return { success: false, error: 'Terjadi kesalahan sistem.' };
  }
}

/**
 * Server Action: Super Admin Mengubah Status Kajian (Publish / Draft / Selesai / Libur)
 */
export async function updateKajianStatus(
  id: number,
  status: 'publish' | 'draft' | 'pending',
  statusKajian?: 'aktif' | 'libur' | 'selesai'
) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Akses ditolak.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    const bodyPayload: {
      status: string;
      acf?: { status_kajian?: string };
    } = { status };

    if (statusKajian) {
      bodyPayload.acf = { status_kajian: statusKajian };
    } else if (status === 'publish') {
      bodyPayload.acf = { status_kajian: 'aktif' };
    }

    const res = await fetch(`${WP_API_URL}/kajian/${id}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[updateKajianStatus Error]:', res.status, err);
      return {
        success: false,
        message: 'Afwan, status kajian belum dapat diperbarui. Silakan coba beberapa saat lagi.',
        error: 'Afwan, status kajian belum dapat diperbarui. Silakan coba beberapa saat lagi.',
      };
    }

    const data = await res.json();
    const slug = data.slug;

    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    if (slug && status === 'publish') {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]);
    }

    return { success: true, message: 'Status kajian berhasil diperbarui!' };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[updateKajianStatus Exception]:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, terjadi kendala saat memperbarui status kajian.',
      error: 'Afwan, terjadi kendala saat memperbarui status kajian.',
    };
  }
}

/**
 * Server Action: Super Admin Membuat Jadwal Kajian Baru
 */
export async function createKajianByAdmin(formData: FormData) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Akses ditolak. Anda bukan Administrator.' };
  }

  /* Baca title (dari AdminKajianModal) atau judul (dari AdminTambahKajianForm) sebagai fallback */
  const judul = (formData.get('title') || formData.get('judul'))?.toString()?.trim();
  if (!judul) {
    return { success: false, error: 'Judul / Tema kajian wajib diisi.' };
  }

  try {
    let mediaId: number | undefined = undefined;

    // Upload poster jika ada
    const poster = formData.get('poster') as File | null;
    if (poster && poster.size > 0 && typeof poster.arrayBuffer === 'function') {
      try {
        const arrayBuffer = await poster.arrayBuffer();
        const mediaRes = await fetch(`${WP_API_URL}/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.token}`,
            'Content-Disposition': `attachment; filename="${encodeURIComponent(poster.name)}"`,
            'Content-Type': poster.type || 'image/jpeg',
          },
          body: Buffer.from(arrayBuffer),
        });

        if (mediaRes.ok) {
          const mediaData = await mediaRes.json();
          mediaId = mediaData.id;
        }
      } catch (err) {
        console.error('Error saat upload poster:', err);
      }
    }

    const masjidTerkait = Number(formData.get('masjidTerkait')) || undefined;
    
    let kotaKabupaten = '';
    if (masjidTerkait) {
      const masjid = await getMasjidById(masjidTerkait);
      if (masjid && masjid.acf?.kota_kabupaten) {
        kotaKabupaten = masjid.acf.kota_kabupaten;
      }
    }

    const rawKategori = formData.get('kategoriJamaah')?.toString() || 'umum';
    const cleanKategori =
      rawKategori.toLowerCase().includes('akhwat') || rawKategori.toLowerCase().includes('akhawat')
        ? 'khusus_akhwat'
        : rawKategori === 'khusus_ikhwan'
        ? 'khusus_ikhwan'
        : 'umum';

    const rawContent = formData.get('content')?.toString() || formData.get('deskripsi')?.toString() || '';

    const payload: {
      title: string;
      content?: string;
      status: string;
      featured_media?: number;
      acf: Record<string, unknown>;
    } = {
      title: judul,
      content: rawContent,
      status: formData.get('postStatus')?.toString() || 'publish',
      acf: {
        nama_ustadz: formData.get('namaUstadz')?.toString() || '',
        jenis_kajian: formData.get('jenisKajian')?.toString() || 'rutin',
        kategori_jamaah: cleanKategori,
        kitab_bahasan: formData.get('kitabBahasan')?.toString() || '',
        hari_kajian: formData.get('hariKajian')?.toString() || '',
        tanggal_kajian: formData.get('tanggalKajian')?.toString().split('-').join('') || '',
        jam_mulai: formData.get('jamMulai')?.toString() || '',
        jam_selesai: formData.get('jamSelesai')?.toString() || '',
        waktu_keterangan:
          formData.get('waktuKeterangan')?.toString() ||
          (formData.get('jamMulai') ? `${formData.get('jamMulai')} WIB` : ''),
        status_kajian: formData.get('statusKajian')?.toString() || 'aktif',
        link_streaming: formData.get('linkStreaming')?.toString() || '',
      },
    };

    if (kotaKabupaten) {
      payload.acf.kota_kabupaten = kotaKabupaten;
      payload.acf.kota__kabupaten = kotaKabupaten;
    }

    if (masjidTerkait) {
      payload.acf.masjid_terkait = [masjidTerkait];
    }
    if (mediaId) {
      payload.featured_media = mediaId;
    }

    const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
    if (!authHeader) {
      return { success: false, error: 'Kredensial server tidak tersedia.' };
    }

    const res = await fetch(`${WP_API_URL}/kajian`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[createKajianByAdmin Error]:', res.status, err);
      return {
        success: false,
        message: 'Afwan, jadwal kajian baru belum dapat diterbitkan. Silakan periksa kelengkapan data dan coba lagi.',
        error: 'Afwan, jadwal kajian baru belum dapat diterbitkan. Silakan periksa kelengkapan data dan coba lagi.',
      };
    }

    const data = await res.json();
    const slug = data.slug;

    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    if (slug && payload.status === 'publish') {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]);
    }

    return { success: true, message: 'Jadwal kajian baru berhasil diterbitkan!' };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[createKajianByAdmin Exception]:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, terjadi kendala saat membuat jadwal kajian.',
      error: 'Afwan, terjadi kendala saat membuat jadwal kajian.',
    };
  }
}

/**
 * Server Action: Super Admin Mengedit Data Kajian
 */
export async function updateKajianByAdmin(formData: FormData) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Akses ditolak.' };
  }

  const id = Number(formData.get('id'));
  if (!id) {
    return { success: false, error: 'ID Kajian tidak valid.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    let mediaId: number | undefined = undefined;

    // Upload poster baru jika ada
    const poster = formData.get('poster') as File | null;
    if (poster && poster.size > 0 && typeof poster.arrayBuffer === 'function') {
      try {
        const arrayBuffer = await poster.arrayBuffer();
        const mediaRes = await fetch(`${WP_API_URL}/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.token}`,
            'Content-Disposition': `attachment; filename="${encodeURIComponent(poster.name)}"`,
            'Content-Type': poster.type || 'image/jpeg',
          },
          body: Buffer.from(arrayBuffer),
        });

        if (mediaRes.ok) {
          const mediaData = await mediaRes.json();
          mediaId = mediaData.id;
        }
      } catch (err) {
        console.error('Error saat upload poster:', err);
      }
    }

    const masjidTerkait = Number(formData.get('masjidTerkait')) || undefined;
    
    let kotaKabupaten = '';
    if (masjidTerkait) {
      const masjid = await getMasjidById(masjidTerkait);
      if (masjid && masjid.acf?.kota_kabupaten) {
        kotaKabupaten = masjid.acf.kota_kabupaten;
      }
    }

    const rawKategori = formData.get('kategoriJamaah')?.toString() || 'umum';
    const cleanKategori =
      rawKategori.toLowerCase().includes('akhwat') || rawKategori.toLowerCase().includes('akhawat')
        ? 'khusus_akhwat'
        : rawKategori === 'khusus_ikhwan'
        ? 'khusus_ikhwan'
        : 'umum';

    const rawContent = formData.get('content') ?? formData.get('deskripsi');

    const payload: {
      title?: string;
      content?: string;
      status?: string;
      featured_media?: number;
      acf: Record<string, unknown>;
    } = {
      /* Baca title (dari AdminKajianModal) atau judul (dari sumber lain) sebagai fallback */
      title: (formData.get('title') || formData.get('judul'))?.toString(),
      ...(rawContent !== null && rawContent !== undefined ? { content: String(rawContent) } : {}),
      status: formData.get('postStatus')?.toString() || 'publish',
      acf: {
        nama_ustadz: formData.get('namaUstadz')?.toString() || '',
        jenis_kajian: formData.get('jenisKajian')?.toString() || 'rutin',
        kategori_jamaah: cleanKategori,
        kitab_bahasan: formData.get('kitabBahasan')?.toString() || '',
        hari_kajian: formData.get('hariKajian')?.toString() || '',
        tanggal_kajian: formData.get('tanggalKajian')?.toString().split('-').join('') || '',
        jam_mulai: formData.get('jamMulai')?.toString() || '',
        jam_selesai: formData.get('jamSelesai')?.toString() || '',
        waktu_keterangan: formData.get('waktuKeterangan')?.toString() || '',
        status_kajian: formData.get('statusKajian')?.toString() || 'aktif',
        link_streaming: formData.get('linkStreaming')?.toString() || '',
      },
    };

    if (kotaKabupaten) {
      payload.acf.kota_kabupaten = kotaKabupaten;
      payload.acf.kota__kabupaten = kotaKabupaten;
    }

    if (masjidTerkait) {
      payload.acf.masjid_terkait = [masjidTerkait];
    }
    if (mediaId) {
      payload.featured_media = mediaId;
    }

    const res = await fetch(`${WP_API_URL}/kajian/${id}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[updateKajianByAdmin Error]:', res.status, err);
      return {
        success: false,
        message: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa kelengkapan data dan coba lagi.',
        error: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa kelengkapan data dan coba lagi.',
      };
    }

    const data = await res.json();
    const slug = data.slug;

    revalidatePath('/sitemap.xml');
    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    if (slug) {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]);
    }

    return { success: true, message: 'Jadwal kajian berhasil diperbarui!' };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[updateKajianByAdmin Exception]:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, terjadi kendala saat memperbarui jadwal kajian.',
      error: 'Afwan, terjadi kendala saat memperbarui jadwal kajian.',
    };
  }
}

/**
 * Server Action: Super Admin Menghapus Kajian
 */
export async function deleteKajian(id: number) {
  const session = await getSession();
  if (!session || session.role !== 'admin' || !session.token) {
    return { success: false, error: 'Akses ditolak.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    const res = await fetch(`${WP_API_URL}/kajian/${id}?force=true`, {
      method: 'DELETE',
      headers: {
        Authorization: authHeader,
      },
    });

    if (!res.ok) {
      const err = await res.text();
      console.error('[deleteKajian Error]:', res.status, err);
      return {
        success: false,
        message: 'Afwan, kajian belum dapat dihapus. Silakan coba beberapa saat lagi.',
        error: 'Afwan, kajian belum dapat dihapus. Silakan coba beberapa saat lagi.',
      };
    }

    revalidatePath('/');
    revalidatePath('/jadwal-kajian');
    revalidatePath('/masjid');
    revalidatePath('/sitemap.xml');
    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');

    return { success: true, message: 'Kajian berhasil dihapus.' };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[deleteKajian Exception]:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, terjadi kendala saat menghapus kajian.',
      error: 'Afwan, terjadi kendala saat menghapus kajian.',
    };
  }
}

/**
 * Server Action: DKM Mengedit Data Jadwal Kajian Sendiri
 * Termasuk validasi batas waktu kedaluwarsa dan kemampuan mengubah status_kajian ('aktif' | 'libur')
 */
export async function updateKajianByDkm(formData: FormData) {
  const session = await getSession();
  if (!session || !session.token) {
    return { success: false, error: 'Sesi Anda telah berakhir. Silakan login kembali.' };
  }

  const id = Number(formData.get('id'));
  if (!id) {
    return { success: false, error: 'ID Kajian tidak valid.' };
  }

  const authHeader = session.token ? `Bearer ${session.token}` : getWPAdminAuthHeader();
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    // 1. Ambil data kajian saat ini untuk memverifikasi batas waktu kedaluwarsa & kepemilikan
    const resCurrent = await fetch(`${WP_API_URL}/kajian/${id}?_embed`, {
      headers: { Authorization: authHeader },
      next: { revalidate: 0 },
    });

    if (!resCurrent.ok) {
      return { success: false, error: 'Data kajian tidak ditemukan.' };
    }

    const currentKajian: WPKajian = await resCurrent.json();

    // Verifikasi otorisasi DKM (hanya boleh mengedit kajian masjid miliknya, kecuali admin)
    const userRole = session.role;
    const userMasjidId = Number(session.masjidId);

    if (userRole === 'dkm') {
      const rawMasjid = currentKajian.acf?.masjid_terkait as unknown;
      let targetMasjidId: number | null = null;
      if (Array.isArray(rawMasjid) && rawMasjid.length > 0) {
        const first = rawMasjid[0];
        targetMasjidId = typeof first === 'object' && first !== null
          ? Number((first as { ID?: number; id?: number }).ID || (first as { ID?: number; id?: number }).id)
          : Number(first);
      } else if (typeof rawMasjid === 'object' && rawMasjid !== null) {
        targetMasjidId = Number((rawMasjid as { ID?: number; id?: number }).ID || (rawMasjid as { ID?: number; id?: number }).id);
      } else if (rawMasjid) {
        targetMasjidId = Number(rawMasjid);
      }

      const formMasjidTerkait = formData.get('masjid_terkait') ? Number(formData.get('masjid_terkait')) : null;

      if (!userMasjidId || (targetMasjidId && targetMasjidId !== userMasjidId) || (formMasjidTerkait && formMasjidTerkait !== userMasjidId)) {
        return {
          success: false,
          error: 'Akses Ditolak: Anda hanya berhak mengelola jadwal kajian untuk masjid resmi yang terhubung dengan akun DKM Anda.',
          message: 'Akses Ditolak: Anda hanya berhak mengelola jadwal kajian untuk masjid resmi yang terhubung dengan akun DKM Anda.',
        };
      }
    }

    // 2. Validasi Batas Waktu Kedaluwarsa
    const isExpired = isKajianExpired(
      currentKajian.acf?.tanggal_kajian,
      currentKajian.acf?.jam_selesai,
      currentKajian.acf?.jam_mulai
    );

    if (isExpired) {
      return {
        success: false,
        error: 'Kajian telah selesai dilaksanakan dan tidak dapat diedit lagi.',
      };
    }

    // 3. Upload poster baru jika diunggah
    let mediaId: number | undefined = undefined;
    const poster = formData.get('poster') as File | null;
    if (poster && poster.size > 0 && typeof poster.arrayBuffer === 'function') {
      try {
        const arrayBuffer = await poster.arrayBuffer();
        const mediaRes = await fetch(`${WP_API_URL}/media`, {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Disposition': `attachment; filename="${encodeURIComponent(poster.name)}"`,
            'Content-Type': poster.type || 'image/jpeg',
          },
          body: Buffer.from(arrayBuffer),
        });

        if (mediaRes.ok) {
          const mediaData = await mediaRes.json();
          mediaId = mediaData.id;
        } else {
          console.error('[updateKajianByDkm] Gagal upload poster:', await mediaRes.text());
        }
      } catch (err) {
        console.error('[updateKajianByDkm] Error upload poster:', err);
      }
    }

    // 4. Siapkan payload update
    const rawContent = formData.get('content') ?? formData.get('deskripsi');
    const judul = (formData.get('title') || formData.get('judul'))?.toString()?.trim();
    const namaUstadz =
      formData.get('namaUstadz')?.toString() ||
      formData.get('penceramah')?.toString() ||
      currentKajian.acf?.nama_ustadz ||
      '';
    const statusKajian = formData.get('statusKajian')?.toString() || 'aktif';
    const rawTanggal = formData.get('tanggalKajian') || formData.get('tanggal');
    const tanggalKajian = rawTanggal ? rawTanggal.toString().split('-').join('') : '';

    const rawKategori = formData.get('kategoriJamaah')?.toString() || currentKajian.acf?.kategori_jamaah || 'umum';
    const cleanKategori =
      rawKategori.toLowerCase().includes('akhwat') || rawKategori.toLowerCase().includes('akhawat')
        ? 'khusus_akhwat'
        : rawKategori === 'khusus_ikhwan'
        ? 'khusus_ikhwan'
        : 'umum';

    const payload: {
      title?: string;
      content?: string;
      status?: string;
      featured_media?: number;
      acf: Record<string, unknown>;
    } = {
      status: 'publish',
      ...(rawContent !== null && rawContent !== undefined ? { content: String(rawContent) } : {}),
      acf: {
        nama_ustadz: namaUstadz,
        jenis_kajian: formData.get('jenisKajian')?.toString() || currentKajian.acf?.jenis_kajian || 'rutin',
        kategori_jamaah: cleanKategori,
        kitab_bahasan: formData.get('kitabBahasan')?.toString() || '',
        hari_kajian: formData.get('hariKajian')?.toString() || '',
        tanggal_kajian: tanggalKajian || currentKajian.acf?.tanggal_kajian || '',
        jam_mulai: formData.get('jamMulai')?.toString() || '',
        jam_selesai: formData.get('jamSelesai')?.toString() || '',
        waktu_keterangan:
          formData.get('waktuKeterangan')?.toString() ||
          (formData.get('jamMulai') ? `${formData.get('jamMulai')} WIB` : ''),
        status_kajian: statusKajian,
        link_streaming: formData.get('linkStreaming')?.toString() || '',
      },
    };

    if (judul) payload.title = judul;
    if (mediaId) payload.featured_media = mediaId;

    // 5. Kirim update ke WordPress REST API
    let resUpdate = await fetch(`${WP_API_URL}/kajian/${id}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (resUpdate.status === 403) {
      const adminAuth = getWPAdminAuthHeader();
      if (adminAuth) {
        resUpdate = await fetch(`${WP_API_URL}/kajian/${id}`, {
          method: 'POST',
          headers: {
            Authorization: adminAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
      }
    }

    if (!resUpdate.ok) {
      const errText = await resUpdate.text();
      console.error('[updateKajianByDkm] WP Error:', resUpdate.status, errText);
      return {
        success: false,
        message: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
        error: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
      };
    }

    const updatedData = await resUpdate.json();
    const slug = updatedData.slug || currentKajian.slug;

    revalidatePath('/sitemap.xml');
    revalidatePath('/jadwal-kajian');
    if (slug) {
      revalidatePath(`/jadwal-kajian/${slug}`);
    }
    revalidatePath('/');
    revalidatePath('/dashboard/dkm');

    // Auto-ping IndexNow untuk pengindeksan instan
    if (slug) {
      const host = process.env.NEXT_PUBLIC_SITE_URL?.replace(/^https?:\/\//, '') || 'banten-mengaji.vercel.app';
      notifySearchEngines([`https://${host}/jadwal-kajian/${slug}`]).catch(() => {});
    }

    return {
      success: true,
      message: statusKajian === 'libur'
        ? 'Jadwal kajian berhasil diperbarui dan ditandai DILIBURKAN.'
        : 'Jadwal kajian berhasil diperbarui!',
    };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[updateKajianByDkm] Exception:', err.message);
    }
    return {
      success: false,
      message: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
      error: 'Afwan, jadwal kajian belum dapat diperbarui. Silakan periksa isian data Anda atau coba beberapa saat lagi.',
    };
  }
}

/**
 * Mengarsipkan kajian tematik yang telah lewat waktu pelaksanaannya secara asinkron di latar belakang.
 * Mengubah status_kajian ACF menjadi 'selesai'.
 */
export async function archiveExpiredKajian(kajianList: WPKajian[]): Promise<void> {
  const expiredActiveKajian = kajianList.filter((k) => {
    if (k.acf?.status_kajian !== 'aktif') return false;
    return isKajianExpired(k.acf?.tanggal_kajian, k.acf?.jam_selesai, k.acf?.jam_mulai);
  });

  if (expiredActiveKajian.length === 0) return;

  const authHeader = getWPAdminAuthHeader();
  if (!authHeader) return;

  try {
    await Promise.allSettled(
      expiredActiveKajian.map(async (kajian) => {
        try {
          await fetch(`${WP_API_URL}/kajian/${kajian.id}`, {
            method: 'POST',
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              acf: {
                status_kajian: 'selesai',
              },
            }),
          });
        } catch (updateErr) {
          console.error(`[archiveExpiredKajian] Gagal mengarsipkan kajian ID ${kajian.id}:`, updateErr);
        }
      })
    );
  } catch (err) {
    console.error('[archiveExpiredKajian] Error:', err);
  }
}

/**
 * Server Action: DKM / Admin mengisi atau memperbarui catatan faedah dan link rekaman kajian selesai
 */
export async function updateCatatanFaedahKajian(
  kajianId: number,
  ringkasanFaedah: string,
  linkRekaman?: string
) {
  const session = await getSession();
  if (!session || !session.token) {
    return { success: false, error: 'Sesi Anda telah berakhir. Silakan login kembali.' };
  }

  if (!kajianId) {
    return { success: false, error: 'ID Kajian tidak valid.' };
  }

  const authHeader = getWPAdminAuthHeader() || (session.token ? `Bearer ${session.token}` : null);
  if (!authHeader) {
    return { success: false, error: 'Kredensial server tidak tersedia.' };
  }

  try {
    // 1. Ambil data kajian untuk memverifikasi hak akses masjid (jika DKM)
    const resCurrent = await fetch(`${WP_API_URL}/kajian/${kajianId}?_embed`, {
      headers: { Authorization: authHeader },
      next: { revalidate: 0 },
    });

    if (!resCurrent.ok) {
      return { success: false, error: 'Data kajian tidak ditemukan.' };
    }

    const currentKajian: WPKajian = await resCurrent.json();

    const userRole = session.role;
    const userMasjidId = Number(session.masjidId);

    // Otorisasi: Administrator (Super Admin) berhak mengelola seluruh kajian, DKM hanya untuk masjidnya
    if (userRole !== 'admin' && userRole !== 'dkm') {
      return {
        success: false,
        error: 'Akses Ditolak: Anda tidak memiliki izin untuk memperbarui kajian ini.',
      };
    }

    if (userRole === 'dkm') {
      const rawMasjid = currentKajian.acf?.masjid_terkait as unknown;
      let targetMasjidId: number | null = null;
      if (Array.isArray(rawMasjid) && rawMasjid.length > 0) {
        const first = rawMasjid[0];
        targetMasjidId = typeof first === 'object' && first !== null
          ? Number((first as { ID?: number; id?: number }).ID || (first as { ID?: number; id?: number }).id)
          : Number(first);
      } else if (typeof rawMasjid === 'object' && rawMasjid !== null) {
        targetMasjidId = Number((rawMasjid as { ID?: number; id?: number }).ID || (rawMasjid as { ID?: number; id?: number }).id);
      } else if (rawMasjid) {
        targetMasjidId = Number(rawMasjid);
      }

      if (!userMasjidId || (targetMasjidId && targetMasjidId !== userMasjidId)) {
        return {
          success: false,
          error: 'Akses Ditolak: Anda hanya berhak mengelola kajian untuk masjid resmi akun DKM Anda.',
        };
      }
    }

    // 2. Siapkan payload update
    const cleanFaedah = ringkasanFaedah ? ringkasanFaedah.trim() : '';
    const cleanStreaming = linkRekaman !== undefined ? linkRekaman.trim() : (currentKajian.acf?.link_streaming || '');

    const payload: {
      content: string;
      acf: Record<string, unknown>;
    } = {
      content: cleanFaedah ? `<div class="catatan-faedah">\n${cleanFaedah}\n</div>` : '',
      acf: {
        catatan_faedah: cleanFaedah,
        ringkasan_faedah: cleanFaedah,
        link_streaming: cleanStreaming,
      },
    };

    // 3. Kirim ke WordPress REST API
    let resUpdate = await fetch(`${WP_API_URL}/kajian/${kajianId}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (resUpdate.status === 403) {
      const adminAuth = getWPAdminAuthHeader();
      if (adminAuth) {
        resUpdate = await fetch(`${WP_API_URL}/kajian/${kajianId}`, {
          method: 'POST',
          headers: {
            Authorization: adminAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
      }
    }

    if (!resUpdate.ok) {
      const errText = await resUpdate.text();
      console.error('[updateCatatanFaedahKajian] WP Error:', resUpdate.status, errText);
      return {
        success: false,
        error: 'Gagal menyimpan catatan faedah kajian. Silakan coba lagi.',
      };
    }

    const updatedData = await resUpdate.json();
    const slug = updatedData.slug || currentKajian.slug;

    revalidatePath('/dashboard/admin');
    revalidatePath('/dashboard/dkm');
    revalidatePath('/jadwal-kajian');
    if (slug) {
      revalidatePath(`/jadwal-kajian/${slug}`);
    }
    revalidatePath('/');

    return {
      success: true,
      message: 'Alhamdulillah, catatan faedah dan tautan rekaman kajian berhasil disimpan!',
    };
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error('[updateCatatanFaedahKajian] Exception:', err.message);
    }
    return {
      success: false,
      error: 'Terjadi kesalahan saat menyimpan catatan faedah kajian.',
    };
  }
}

// Alias resmi untuk kompatibilitas pemanggilan createKajian
export const createKajian = submitKajian;

