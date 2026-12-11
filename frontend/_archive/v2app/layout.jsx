import 'maplibre-gl/dist/maplibre-gl.css';
import './v2.css';

export const metadata = {
  title: 'LastDukan – ನಿಮ್ಮ ಊರಿನ ಅಂಗಡಿಗಳು',
  description: 'Find which nearby shop has it, before you travel. Village shops and customers, connected.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F6EFE1',
};

export default function V2RootLayout({ children }) {
  return (
    <html lang="kn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Baloo+Tamma+2:wght@500;600;700;800&family=Noto+Sans+Kannada:wght@400;500;600;700&family=Noto+Serif+Kannada:wght@500;700;900&family=Kalam:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-ld-paper text-ld-ink font-kn antialiased">{children}</body>
    </html>
  );
}
