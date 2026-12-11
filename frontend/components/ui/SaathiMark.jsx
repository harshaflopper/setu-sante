// Setu Saathi's own mark: a speech bubble (someone to talk to) with a small bridge (setu) inside. Drawn here, not from an icon pack.
export function SaathiMark({ size = 24, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16 4c7 0 12.5 4.6 12.5 10.3S23 24.6 16 24.6c-1.4 0-2.7-.2-4-.5L6 27.5l1.6-5.4C5 20.3 3.5 17.5 3.5 14.3 3.5 8.6 9 4 16 4z" strokeWidth="2.3" />
      <path d="M9 17.5h14M11 17.5v-1.2a5 5 0 0 1 10 0v1.2" strokeWidth="2.3" />
    </svg>
  );
}
