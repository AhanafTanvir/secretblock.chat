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
      <span className="text-caption font-medium text-silver">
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
                active ? 'glass-pill-active text-frost' : 'glass-pill text-silver hover:border-blush/40 hover:text-blush md:text-frost/90'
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
