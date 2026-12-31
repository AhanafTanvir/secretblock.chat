import { Check } from 'lucide-react';
import { AVATAR_SRC } from '@/lib/avatars';
import { AVATARS, type Avatar } from '@/lib/types';

interface AvatarPickerProps {
  selected: Avatar;
  onChange: (avatar: Avatar) => void;
}

/** For screen readers only; nothing under the pictures describes a person. */
const spokenLabel = (avatar: Avatar, index: number): string =>
  avatar === 'default' ? 'No avatar, stay anonymous' : `Avatar ${index}`;

export function AvatarPicker({ selected, onChange }: AvatarPickerProps) {
  return (
    <fieldset className="flex w-full flex-col items-center gap-3">
      <legend className="contents">
        <span className="flex flex-col gap-1">
          <span className="font-display text-body font-semibold">Choose an Avatar (Optional)</span>
          <span className="text-caption font-medium text-muted">
            Stay completely anonymous • No name needed
          </span>
        </span>
      </legend>
      <div className="grid w-full max-w-80 grid-cols-5 gap-2.5">
        {AVATARS.map((avatar, index) => (
          <label
            key={avatar}
            className="relative aspect-square cursor-pointer rounded-full bg-edge p-0.5 transition duration-200 ease-spring hover:scale-105 active:scale-95 has-checked:scale-108 has-checked:bg-linear-to-br has-checked:from-flame has-checked:to-coral has-checked:p-[3px] has-checked:shadow-[0_0_18px_rgb(253_41_123/0.5)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="avatar"
              value={avatar}
              checked={selected === avatar}
              onChange={() => onChange(avatar)}
              aria-label={spokenLabel(avatar, index)}
              className="peer sr-only"
            />
            <img
              src={AVATAR_SRC[avatar]}
              alt=""
              width={256}
              height={256}
              draggable={false}
              className="size-full rounded-full border-2 border-bar object-cover select-none"
            />
            <span
              aria-hidden="true"
              className="flame absolute -right-0.5 -bottom-0.5 hidden size-5 animate-pop items-center justify-center rounded-full border-2 border-bar peer-checked:flex"
            >
              <Check className="size-3" strokeWidth={3.5} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
