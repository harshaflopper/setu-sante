'use client';
import { motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';

const POP = { type: 'spring', damping: 13, stiffness: 300 };

/**
 * Shop pins. Ink for plain shops, a ✓ badge for "has it", grey cross for "not here".
 * pin.state:
 *   idle     a shop on the map
 *   wait     the search wave has not reached it yet
 *   checked  the wave passed it, answer still coming
 *   has      has the item: rank 1 gets a label with name and distance, rank 2 a lighter label, the rest a number
 *   skip     a nearer shop that sells this kind of thing but does NOT have it: "don't walk here"
 *   none     sells this kind of thing, doesn't have it (farther away)
 *   dim      doesn't sell this kind of thing
 *   asked    asked to check for the item
 * The search wave decides when a pin changes, so pins pop the moment the front reaches them.
 */
export function ShopPin({ shop, selected, pick }) {
  const pin = shop.pin || { state: 'idle' };
  const st = pin.state;
  const name = pick(shop.name, shop.name_kn);

  if (st === 'wait') return <div className="h-[9px] w-[9px] rounded-full bg-white ring-[1.5px] ring-[#7B786F]/70" />;
  if (st === 'checked') return <motion.div initial={{ scale: 1.8 }} animate={{ scale: 1 }} transition={POP} className="h-[10px] w-[10px] rounded-full bg-fg-2 ring-2 ring-white" />;
  if (st === 'dim') return <div className="h-[7px] w-[7px] rounded-full bg-d-4 ring-2 ring-white" />;
  if (st === 'none') return (
    <motion.div initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={POP} className="grid h-[15px] w-[15px] place-items-center rounded-full bg-d-3 text-fg-3 ring-2 ring-white">
      <Icon name="X" size={8} strokeWidth={3.4} />
    </motion.div>
  );
  if (st === 'skip') return (
    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={POP}
      className="grid h-[20px] w-[20px] place-items-center rounded-full bg-d-3 text-fg-3 ring-[3px] ring-white shadow-[0_2px_8px_rgba(17,19,24,.12)]">
      <Icon name="X" size={11} strokeWidth={3} />
    </motion.div>
  );
  if (st === 'asked') return (
    <div className="relative grid h-6 w-6 place-items-center">
      <span className="absolute inset-0 animate-ping2 rounded-full border-2 border-fg/60" />
      <span className="grid h-6 w-6 place-items-center rounded-full bg-pr text-white ring-[3px] ring-white"><Icon name="BellRing" size={12} strokeWidth={2.6} /></span>
    </div>
  );

  if (st === 'has') {
    const rank = pin.rank || 0;
    const ripple = <span className="ss-pin-ripple pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 rounded-full border-2 border-pr" />;
    // far results stay small (just the number) so labels never pile up on a phone-sized map
    if (rank > 1 && !selected) return (
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={POP} className="relative">
        {ripple}
        <div className="grid h-6 min-w-[24px] place-items-center rounded-full bg-pr px-1 text-[11px] font-bold text-white ring-[3px] ring-white shadow-[0_4px_14px_rgba(17,19,24,.16)]">{rank + 1}</div>
      </motion.div>
    );
    const strong = rank === 0 || selected;
    return (
      <motion.div className="relative flex flex-col items-center" initial={{ scale: 0, y: 10 }} animate={{ scale: selected ? 1.08 : 1, y: 0 }} transition={POP}>
        <div className={`mb-1.5 flex max-w-[220px] items-center gap-1.5 whitespace-nowrap rounded-full py-1 pl-1 pr-2.5 text-[12px] font-semibold shadow-[0_6px_20px_rgba(17,19,24,.16)] ${
          strong ? 'bg-pr text-white' : 'bg-white text-fg ring-1 ring-black/[.08]'}`}>
          <span className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold ${strong ? 'bg-white text-pr' : 'bg-pr text-white'}`}>
            {rank === 0 ? <Icon name="Check" size={11} strokeWidth={3.4} /> : rank + 1}
          </span>
          <span className="pin-name truncate">{name}</span>
          {pin.dist && <span className={strong ? 'text-white/70' : 'text-fg-3'}>{pin.dist}</span>}
        </div>
        <div className="relative">
          {ripple}
          <div className={`rounded-full ring-[3px] ring-white ${strong ? 'h-4 w-4' : 'h-3.5 w-3.5'} bg-pr`} />
        </div>
      </motion.div>
    );
  }

  // idle / selected
  return (
    <motion.div className="flex flex-col items-center" initial={{ scale: 0 }} animate={{ scale: selected ? 1.08 : 1 }} transition={POP}>
      {selected && (
        <div className="mb-1.5 max-w-[210px] truncate whitespace-nowrap rounded-full bg-pr px-2.5 py-1 text-[12px] font-semibold text-white shadow-[0_6px_20px_rgba(17,19,24,.14)]">
          <span className="pin-name">{name}</span>
        </div>
      )}
      <div className={`rounded-full ring-[3px] ring-white shadow-[0_2px_6px_rgba(17,19,24,.18)] ${selected ? 'h-3.5 w-3.5 bg-fg' : 'h-3 w-3 bg-fg-2'}`} />
    </motion.div>
  );
}
