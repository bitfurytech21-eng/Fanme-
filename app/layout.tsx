import type { Metadata } from 'next';
import { Outfit, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';
import { ErrorBoundary } from '@/components/error-boundary';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PersonaFlow — AI Live Portrait Animation Studio',
  description:
    'Professional AI portrait animation, reference fusion, and real-time live streaming studio inspired by PersonaLive.',
  openGraph: {
    title: 'PersonaFlow — AI Live Portrait Animation Studio',
    description:
      'Professional AI portrait animation, reference fusion, and real-time live streaming studio inspired by PersonaLive.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PersonaFlow — AI Live Portrait Animation Studio',
    description:
      'Professional AI portrait animation, reference fusion, and real-time live streaming studio inspired by PersonaLive.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body suppressHydrationWarning className="min-h-screen bg-[#09090D] text-zinc-100 antialiased">
        <ErrorBoundary>
          <AuthProvider>{children}</AuthProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
