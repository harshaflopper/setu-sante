// First paint while the app loads: premium dark, same mark as the app header.
export function Splash() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-d-bg text-fg">
      <div className="flex flex-col items-center gap-4">
        <img src="/icon.svg" alt="" className="h-16 w-16 rounded-2xl" />
        <div className="text-center">
          <div className="font-serifkn text-2xl font-black">ಸೇತು ಸಂತೆ</div>
          <div className="mt-1 text-sm text-fg-3">Setu Sante</div>
        </div>
        <div className="mt-2 h-1 w-24 overflow-hidden rounded-full bg-d-3"><div className="h-full w-1/2 animate-pulse rounded-full bg-fg" /></div>
      </div>
    </div>
  );
}
