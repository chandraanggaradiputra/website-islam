import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Masuk Dasbor',
  description: 'Halaman masuk akun pengurus DKM dan Administrator Banten Mengaji.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
