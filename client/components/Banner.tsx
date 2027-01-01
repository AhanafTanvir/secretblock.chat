import { AVATAR_SRC } from '@/lib/avatars';
import type { Avatar } from '@/lib/types';

interface BannerProps {
  avatar: Avatar;
  title: string;
  detail: string;
  acceptLabel: string;
  declineLabel: string;
  onAccept: () => void;
  onDecline: () => void;
}

/** A question from someone else, answered with one of two buttons. */
export function Banner({
  avatar,
  title,
  detail,
  acceptLabel,
  declineLabel,
  onAccept,
  onDecline,
}: BannerProps) {
  return (
    <section
      role="alert"
      className="glass-card pointer-events-auto flex w-full animate-pop flex-col gap-3 rounded-3xl p-4"
    >
      <div className="flex items-center gap-3">
        <img
          src={AVATAR_SRC[avatar]}
          alt=""
          width={256}
          height={256}
          draggable={false}
          className="size-10 shrink-0 rounded-full bg-linear-to-tr from-flame to-coral object-cover p-0.5 shadow-[0_0_16px_rgb(253_41_123/0.45)] select-none"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body font-semibold text-pretty">{title}</p>
          <p className="text-label text-pretty text-muted">{detail}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDecline}
          className="flex-1 rounded-full border border-edge bg-surface px-4 py-2.5 text-label font-semibold transition duration-200 ease-spring hover:scale-[1.02] hover:text-accent active:scale-[0.97]"
        >
          {declineLabel}
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="flame flex-1 rounded-full border border-white/20 px-4 py-2.5 text-label font-semibold shadow-[0_0_18px_rgb(253_41_123/0.4)] transition duration-200 ease-spring hover:scale-[1.02] active:scale-[0.97]"
        >
          {acceptLabel}
        </button>
      </div>
    </section>
  );
}
