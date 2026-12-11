import '../globals.css';

export const metadata = {
  title: 'LastDukan - AI Kirana & Local Store Engine',
  description: 'Blinkit-inspired quick commerce & AI billing suite for local Kirana shops',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;600;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-slate-950 text-slate-900 font-sans antialiased min-h-screen flex items-center justify-center p-0 sm:p-4">
        {/* MOBILE APP CONTAINER FRAME */}
        <div className="w-full max-w-[440px] min-h-screen sm:min-h-[92vh] bg-slate-50 sm:rounded-[36px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.5)] border-0 sm:border-8 sm:border-slate-900 flex flex-col overflow-hidden relative">
          
          {/* iOS STATUS BAR SIMULATION ON DESKTOP */}
          <div className="hidden sm:flex items-center justify-between px-6 pt-3 pb-1 bg-slate-950 text-white text-[11px] font-bold tracking-wider shrink-0 select-none">
            <span>9:41</span>
            <div className="w-20 h-4 bg-slate-900 rounded-full mx-auto shadow-inner" />
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>5G</span>
            </div>
          </div>

          {/* MAIN MOBILE SCROLLABLE CONTENT */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 flex flex-col gap-3">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
