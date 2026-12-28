import { Children, type ReactNode } from 'react';

/** Props for the responsive overlapping playing card hand rail container. */
export interface HandFanProps {
  children: ReactNode;
  ariaLabel?: string;
  emptyText?: string;
  className?: string;
}

/** Render a responsive, subtly overlapping card hand with horizontal scroll and lift clearance. */
export function HandFan({ children, ariaLabel, emptyText, className = '' }: HandFanProps) {
  const items = Children.toArray(children);

  if (items.length === 0) {
    return (
      <section
        aria-label={ariaLabel}
        className={`flex min-h-24 w-full items-center justify-center rounded-2xl border border-dashed border-amber-200/20 bg-stone-950/35 px-4 py-3 text-xs font-semibold text-amber-100/60 ${className}`.trim()}
      >
        {emptyText ?? null}
      </section>
    );
  }

  return (
    <section
      aria-label={ariaLabel}
      className={`w-full overflow-x-auto overflow-y-visible ${className}`.trim()}
    >
      <div className="mx-auto flex w-max items-end justify-center -space-x-4 px-4 pt-4 pb-2 sm:-space-x-3">
        {items}
      </div>
    </section>
  );
}
