// First paint while a page's code loads: the same logo on the same cream as the opening splash, so the two blend.
export function Splash() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-[#FDF7EF]">
      <div className="flex w-[78vw] max-w-[360px] flex-col items-center">
        <img src="/brand/logo.webp" alt="Setu Santhe" className="w-full" />
        <div className="mt-3 font-serifkn text-[22px] font-bold text-[#7A3410]">ಸೇತು ಸಂತೆ</div>
      </div>
    </div>
  );
}
