import localFont from 'next/font/local';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
import { Providers } from '@/components/Providers';

// Fonts ship with the app (variable woff2 files from Google Fonts: Inter latin, Noto Sans/Serif Kannada), so a build
// never depends on reaching Google and a cheap phone loads them from our own domain.
const inter = localFont({ src: './fonts/inter.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });
const knSerif = localFont({ src: './fonts/noto-serif-kannada.woff2', weight: '100 900', variable: '--font-knserif', display: 'swap' });
const kn = localFont({ src: './fonts/noto-sans-kannada.woff2', weight: '100 900', variable: '--font-kn', display: 'swap' });

export const metadata = {
  title: 'Setu Sante · ಸೇತು ಸಂತೆ',
  description: 'A two-way bridge between shopkeepers and customers. Find which nearby shop has it before you travel.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  appleWebApp: { capable: true, title: 'Setu Sante', statusBarStyle: 'default' },
};

export const viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover', themeColor: '#C6DEF1' };

export default function RootLayout({ children }) {
  return (
    <html lang="kn" className={`${inter.variable} ${kn.variable} ${knSerif.variable}`}>
      <body className="font-sans antialiased bg-d-bg text-fg">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
