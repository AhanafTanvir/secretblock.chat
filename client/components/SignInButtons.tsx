import { Smartphone } from 'lucide-react';

interface SignInButtonsProps {
  busy: boolean;
  onFacebook: () => void;
  onPhone: () => void;
}

const STYLE =
  'glass-pill inline-flex w-full items-center justify-center gap-2.5 rounded-full px-5 py-3 text-body font-semibold transition duration-200 ease-spring hover:scale-[1.02] hover:border-flame/50 active:scale-[0.97] disabled:opacity-60';

export function SignInButtons({ busy, onFacebook, onPhone }: SignInButtonsProps) {
  return (
    <div className="flex w-full flex-col gap-2.5">
      <button type="button" onClick={onFacebook} disabled={busy} className={STYLE}>
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#1877f2" />
          <path
            fill="#fff"
            d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.47-1.88 1.96-1.88h1.51V4.92s-1.37-.24-2.69-.24c-2.74 0-4.53 1.67-4.53 4.68V12H7.08v3.47h3.04V24a12.1 12.1 0 0 0 3.75 0v-8.53h2.8Z"
          />
        </svg>
        {busy ? 'Waiting for Facebook…' : 'Continue with Facebook'}
      </button>
      <button type="button" onClick={onPhone} disabled={busy} className={STYLE}>
        <Smartphone className="size-5 text-accent" strokeWidth={2} aria-hidden="true" />
        Continue with Phone Number
      </button>
    </div>
  );
}
