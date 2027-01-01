import { ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { SignInResult, useAuth } from '@/hooks/useAuth';
import { Overlay } from './Overlay';
import { SignInButtons } from './SignInButtons';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 45;
const FIELD =
  'w-full rounded-2xl border border-edge bg-surface px-4 py-3.5 text-center text-lg font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-muted focus:border-flame/60 focus:ring-4 focus:ring-flame/15';

export type SignInStep = 'choose' | 'phone' | 'code';

interface SignInModalProps {
  auth: ReturnType<typeof useAuth>;
  initialStep: SignInStep;
  onSignedIn: () => void;
  onClose: () => void;
}

export function SignInModal({ auth, initialStep, onSignedIn, onClose }: SignInModalProps) {
  const [step, setStep] = useState(initialStep);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const openRef = useRef(true);

  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
    };
  }, []);

  useEffect(() => inputRef.current?.focus(), [step]);

  useEffect(() => {
    if (resendIn === 0) return;
    const timer = window.setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const run = async (action: () => Promise<SignInResult>, onSuccess: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await action();
    if (!openRef.current) return; // closed while waiting
    setBusy(false);
    if (result.ok) onSuccess();
    else setError(result.error);
  };

  const sendCode = () =>
    run(
      () => auth.sendCode(phone),
      () => {
        setCode('');
        setStep('code');
        setResendIn(RESEND_SECONDS);
      },
    );
  const confirm = (value: string) => run(() => auth.confirmCode(value), onSignedIn);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step === 'phone') void sendCode();
    else if (code.length === CODE_LENGTH) void confirm(code);
  };

  return (
    <Overlay label="Sign in" placement="center" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col items-center gap-5 text-center">
        <span className="flame flex size-14 items-center justify-center rounded-full border border-white/20 shadow-[0_8px_32px_rgb(253_41_123/0.45)]">
          <UserPlus className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>

        {step === 'choose' && (
          <>
            <Title>Sign in to add anonymous friends &amp; keep chatting later</Title>
            <SignInButtons
              busy={busy}
              onFacebook={() => void run(auth.signInWithFacebook, onSignedIn)}
              onPhone={() => {
                setError(null);
                setStep('phone');
              }}
            />
          </>
        )}

        {step === 'phone' && (
          <>
            <Title note="We’ll text you a 6-digit code. Carrier rates may apply.">
              What’s your number?
            </Title>
            <input
              ref={inputRef}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-label="Phone number"
              placeholder="01XXX XXXXXX"
              maxLength={24}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={FIELD}
            />
            <Submit busy={busy} disabled={!phone.trim()}>
              {busy ? 'Sending…' : 'Send code'}
            </Submit>
          </>
        )}

        {step === 'code' && (
          <>
            <Title note={`Sent to ${phone.trim()}`}>Enter your code</Title>
            <input
              ref={inputRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="6-digit code"
              placeholder="••••••"
              value={code}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
                setCode(digits);
                if (digits.length === CODE_LENGTH && digits !== code) void confirm(digits);
              }}
              className={`${FIELD} text-2xl tracking-[0.4em]`}
            />
            <Submit busy={busy} disabled={code.length < CODE_LENGTH}>
              {busy ? 'Checking…' : 'Verify'}
            </Submit>
            <div className="-mt-2 flex items-center gap-4">
              <TextButton
                onClick={() => {
                  setError(null);
                  setStep('phone');
                }}
              >
                Change number
              </TextButton>
              <TextButton onClick={() => void sendCode()} disabled={busy || resendIn > 0}>
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
              </TextButton>
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="text-label font-medium text-pretty text-warn">
            {error}
          </p>
        )}

        <p className="flex items-start gap-2 text-left text-caption font-medium text-muted">
          <ShieldCheck className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          Neighbors never see your name, number, email or photo. You stay anonymous.
        </p>
        <TextButton onClick={onClose}>Maybe Later</TextButton>
      </form>
    </Overlay>
  );
}

function Title({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h2 className="font-display text-xl font-bold tracking-tight text-balance">{children}</h2>
      {note && <p className="text-label text-pretty text-muted">{note}</p>}
    </div>
  );
}

function Submit({
  busy,
  disabled,
  children,
}: {
  busy: boolean;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="flame cta w-full rounded-full px-6 py-3.5 text-body font-semibold transition duration-200 ease-spring hover:scale-[1.02] active:scale-[0.97] disabled:opacity-50 disabled:hover:scale-100"
    >
      {children}
    </button>
  );
}

function TextButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full px-3 py-1.5 text-label font-medium text-muted tabular-nums transition-colors duration-150 enabled:hover:text-accent"
    >
      {children}
    </button>
  );
}
