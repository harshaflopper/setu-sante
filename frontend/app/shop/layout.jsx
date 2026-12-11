// The shop side installs as its own app icon ("ಅಂಗಡಿ"): same system, two apps, like a delivery app and its partner app.
export const metadata = {
  title: 'Setu Sante Shop · ಸೇತು ಸಂತೆ ಅಂಗಡಿ',
  manifest: '/shop.webmanifest',
  icons: { icon: '/icon-shop.svg', apple: '/icon-shop.svg' },
  appleWebApp: { capable: true, title: 'ಅಂಗಡಿ', statusBarStyle: 'default' },
};
export default function ShopLayout({ children }) { return children; }
