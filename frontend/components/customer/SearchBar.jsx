'use client';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';

/** Premium dark search row: back (on results), text, photo, and a white mic that is always the biggest target. */
export function SearchBar({ value, onChange, onSubmit, onVoice, onPhoto, busy, onClear, onBack, autoFocus }) {
  const { t } = useT();
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(value); }}
      className="flex h-14 items-center gap-1 rounded-full bg-d-1 pl-2 pr-1.5 ring-1 ring-black/[.08] shadow-[0_10px_30px_rgba(17,19,24,.14)] focus-within:ring-pr">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label={t('cu_back')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg-2 active:bg-d-2"><Icon name="ArrowLeft" size={20} /></button>
      ) : busy ? (
        <span className="ml-2 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-fg border-t-transparent" />
      ) : <Icon name="Search" size={20} className="ml-2 shrink-0 text-fg-3" />}
      <input data-ask value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus}
        placeholder={t('search_ph')} enterKeyHint="search"
        className="h-full min-w-0 flex-1 bg-transparent px-2 text-[16px] text-fg outline-none placeholder:text-fg-3" />
      {value && <button type="button" onClick={onClear} aria-label="clear" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-fg-3"><Icon name="X" size={18} /></button>}
      <button type="button" onClick={onPhoto} aria-label={t('cu_photo')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-2 active:bg-d-2">
        <Icon name="Camera" size={20} />
      </button>
      <button type="button" onClick={onVoice} aria-label={t('cu_speak')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-pr text-white active:scale-95">
        <Icon name="Mic" size={20} />
      </button>
    </form>
  );
}
