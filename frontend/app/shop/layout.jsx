// The shop side installs as its own app icon ("ಅಂಗಡಿ"): same system, two apps, like a delivery app and its partner app.
export const metadata = {
  title: 'Setu Santhe Shop · ಸೇತು ಸಂತೆ ಅಂಗಡಿ',
  manifest: '/shop.webmanifest',
  icons: { icon: [{ url: '/brand/favicon-32.png', sizes: '32x32' }, { url: '/brand/favicon-64.png', sizes: '64x64' }], apple: '/brand/apple-icon.png' },
  appleWebApp: { capable: true, title: 'ಅಂಗಡಿ', statusBarStyle: 'default' },
};
export default function ShopLayout({ children }) { return children; }
