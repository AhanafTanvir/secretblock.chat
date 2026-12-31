import type { Tag } from '@/lib/types';

/** Display order from the design; `Tech` is appended. */
const DISPLAY_ORDER: Tag[] = [
  'AIUB',
  'NSU',
  'IUB',
  'Block A-E',
  'Block F-L',
  'Late Night',
  'Hangout',
  'Study',
  'Tech',
];

interface TagSelectorProps {
  selected: Tag[];
  onChange: (tags: Tag[]) => void;
}

export function TagSelector({ selected, onChange }: TagSelectorProps) {
  const toggle = (tag: Tag) =>
    onChange(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);

  return (
    <section aria-label="Optional match tags" className="flex w-full flex-col items-center gap-3">
      <span className="text-caption font-medium text-muted">
        <span className="md:hidden">Optional • Pick your vibe or block</span>
        <span className="hidden md:inline">Optional • Match with students or blocks nearby</span>
      </span>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {DISPLAY_ORDER.map((tag) => {
          const active = selected.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(tag)}
              className={`rounded-full px-4 py-2 text-label font-medium transition duration-200 ease-spring hover:scale-105 active:scale-95 ${
                active ? 'glass-pill-active text-accent dark:text-fg' : 'glass-pill text-muted hover:border-accent/40 hover:text-accent md:text-fg/90'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </section>
  );
}
