'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { PhoneShell, Logo, Bi } from '../../../v2/ui/Shell';
import { ItemArt, ShopFront } from '../../../v2/ui/Art';
import { resetDemo } from '../../../v2/loop';

export default function Start() {
  return (
    <PhoneShell>
      <div className="flex flex-1 flex-col px-5 pb-8 pt-10">
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <Logo />
        </motion.div>
        <motion.h1
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="mt-6 font-display text-[30px] font-extrabold leading-[1.15]"
        >
          ಹೋಗುವ ಮೊದಲೇ ತಿಳಿಯಿರಿ,
          <br />
          <span className="text-ld-kumkum">ಯಾವ ಅಂಗಡಿಯಲ್ಲಿ ಸಿಗುತ್ತೆ.</span>
        </motion.h1>
        <p className="mt-2 text-[15px] text-ld-inksoft">Know which shop has it, before you travel.</p>

        <div className="mt-8 flex flex-col gap-4">
          <motion.div initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }}>
            <Link href="/v2/customer" className="flex items-center gap-4 rounded-3xl bg-ld-card p-4 ld-board ld-press">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-ld-turmericsoft">
                <ItemArt art="sack" size={58} />
              </div>
              <Bi kn="ನನಗೆ ಏನೋ ಬೇಕು" en="I need something" knClass="text-[24px]" enClass="text-[14px]" />
            </Link>
          </motion.div>
          <motion.div initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
            <Link href="/v2/shop" className="flex items-center gap-4 rounded-3xl bg-ld-card p-4 ld-board ld-press">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-ld-leafsoft">
                <ShopFront category="kirana" size={60} />
              </div>
              <Bi kn="ನನ್ನ ಅಂಗಡಿ" en="My shop" knClass="text-[24px]" enClass="text-[14px]" />
            </Link>
          </motion.div>
        </div>

        <div className="mt-auto flex items-center justify-between pt-10 text-[13px] text-ld-inksoft">
          <Link href="/v2/stage" className="underline underline-offset-4">Stage view (for the pitch)</Link>
          <button
            onClick={() => {
              resetDemo();
              alert('Demo data reset');
            }}
            className="underline underline-offset-4"
          >
            Reset demo
          </button>
        </div>
        <p className="mt-3 text-[11px] text-ld-inkfaint">Prototype. Village names are real (OpenStreetMap); shops and stock are demo data.</p>
      </div>
    </PhoneShell>
  );
}
