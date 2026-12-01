import type { Metadata } from 'next';

// Never index the admin page. It is not linked from public navigation.
export const metadata: Metadata = {
  title: 'Admin | NursePrepIQ',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
