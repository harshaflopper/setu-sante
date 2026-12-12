// The page an udhaar SMS links to: who it is from, how much is due now, one button to pay by UPI, and a QR.
import QRCode from 'qrcode';
import { select } from '@/lib/server/db';
import { upiLink } from '@/components/shop/gst';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ಬಾಕಿ ಕಟ್ಟಿ · Pay udhaar', robots: { index: false } };

const rs = (n) => `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;

export default async function Pay({ params }) {
  const code = String(params.code || '').toLowerCase();
  const [r] = /^[0-9a-f]{6,12}$/.test(code) ? await select(`ss_reminders?code=eq.${code}&select=amount,created_at,shop_id,customer_id`) : [];
  if (!r) return <Shell><div className="text-center text-fg-2">ಈ ಲಿಂಕ್ ಸರಿಯಿಲ್ಲ · This link is not valid</div></Shell>;
  const [[shop], [cust]] = await Promise.all([
    select(`ss_shops?id=eq.${r.shop_id}&select=name,name_kn,upi_id,phone,landmark,landmark_kn,village`),
    select(`ss_customers?id=eq.${r.customer_id}&select=name,balance`),
  ]);
  const due = Number(cust?.balance ?? r.amount);
  const first = String(cust?.name || '').split(/\s+/)[0];
  const link = shop?.upi_id && due > 0 ? upiLink({ upi: shop.upi_id, name: shop.name, amount: due, note: `Udhaar ${first}` }) : null;
  const qr = link ? await QRCode.toString(link, { type: 'svg', margin: 0, color: { dark: '#09090A', light: '#F5F5F3' } }) : null;

  return (
    <Shell>
      <div className="text-[13px] text-fg-3">{shop?.landmark_kn || shop?.landmark || shop?.village}</div>
      <div className="mt-1 text-[22px] font-semibold leading-tight">{shop?.name_kn || shop?.name}</div>
      {shop?.name_kn && <div className="text-[13px] text-fg-3">{shop.name}</div>}

      <div className="mt-8 text-[13px] text-fg-2">ನಮಸ್ಕಾರ {first} · Hello {first}</div>
      {due > 0 ? (
        <>
          <div className="mt-1 text-[13px] text-fg-3">ನಿಮ್ಮ ಬಾಕಿ ಇಂದು · Due today</div>
          <div className="num mt-1 text-[56px] font-semibold leading-none tracking-tight">{rs(due)}</div>
          {link ? (
            <>
              <a href={link} className="dbtn-white mt-8 h-14 w-full text-[17px]">UPI ಮೂಲಕ ಕಟ್ಟಿ · Pay by UPI</a>
              <div className="mt-6 rounded-[22px] bg-fg p-5">
                <div className="mx-auto w-[200px]" dangerouslySetInnerHTML={{ __html: qr }} />
                <div className="mt-3 text-center text-[12.5px] text-d-4">ಬೇರೆ ಫೋನಿನಿಂದ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ · Scan from another phone</div>
              </div>
              <div className="mt-3 text-center text-[12px] text-fg-3">{shop.upi_id}</div>
            </>
          ) : (
            <div className="mt-8 rounded-2xl bg-d-1 p-4 text-[14px] text-fg-2 ring-1 ring-black/[.06]">ಅಂಗಡಿಯಲ್ಲಿ ಕಟ್ಟಿ · Please pay at the shop</div>
          )}
        </>
      ) : (
        <div className="mt-2 text-[28px] font-semibold">ಬಾಕಿ ಇಲ್ಲ ✓ · Nothing due</div>
      )}
      {shop?.phone && <a href={`tel:${shop.phone}`} className="dbtn-dark mt-3 h-12 w-full text-[15px]">ಅಂಗಡಿಗೆ ಕರೆ ಮಾಡಿ · Call the shop</a>}
      <div className="mt-10 text-center text-[11.5px] text-fg-3">ಸೇತು ಸಂತೆ · Setu Santhe</div>
    </Shell>
  );
}

function Shell({ children }) {
  return <main className="mx-auto min-h-dvh max-w-md bg-d-bg px-5 pb-10 pt-[max(28px,env(safe-area-inset-top))] text-fg">{children}</main>;
}
