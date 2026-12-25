interface KeycapHintProps {
  label: string;
  className?: string;
}

/** Compact desktop-only keycap hint badge attached to interactive buttons. */
export function KeycapHint({ label, className = '' }: KeycapHintProps) {
  return (
    <span
      aria-hidden="true"
      className={`hidden items-center justify-center rounded border border-current/35 bg-black/25 px-1 py-px font-mono text-[10px] leading-none font-bold opacity-85 sm:inline-flex ${className}`.trim()}
    >
      {label}
    </span>
  );
}
