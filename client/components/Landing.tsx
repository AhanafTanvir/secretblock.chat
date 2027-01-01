import { ArrowRight, ShieldCheck, Users } from 'lucide-react';
import type { LocationProblem } from '@/hooks/useLocation';
import type { Avatar, Tag } from '@/lib/types';
import { Aurora } from './Aurora';
import { AvatarPicker } from './AvatarPicker';
import { LocationGate } from './LocationGate';
import { LogoMark } from './LogoMark';
import { OnlinePill } from './OnlinePill';
import { SignInButtons } from './SignInButtons';
import { TagSelector } from './TagSelector';

interface LandingProps {
  online: number | null;
  connected: boolean;
  blockedUntil: number | null;
  tags: Tag[];
  onTagsChange: (tags: Tag[]) => void;
  avatar: Avatar;
  onAvatarChange: (avatar: Avatar) => void;
  locating: boolean;
  locationProblem: LocationProblem | null;
  onDismissProblem: () => void;
  onStart: () => void;
  /** Null hides sign-in, for guests and members alike. */
  signIn: { busy: boolean; onFacebook: () => void; onPhone: () => void } | null;
  signedIn: boolean;
  friendsOnline: number;
  onOpenFriends: () => void;
}

export function Landing({
  online,
  connected,
  blockedUntil,
  tags,
  onTagsChange,
  avatar,
  onAvatarChange,
  locating,
  locationProblem,
  onDismissProblem,
  onStart,
  signIn,
  signedIn,
  friendsOnline,
  onOpenFriends,
}: LandingProps) {
  const offerSignIn = signIn !== null && !signedIn;
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-between overflow-hidden px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8">
      <Aurora variant="lobby" />

      <header className="relative z-10 flex w-full max-w-5xl items-center justify-center gap-2 pt-2 md:justify-between md:pt-0">
        <div className="glass-pill hidden items-center gap-2 rounded-full px-4 py-2 md:inline-flex">
          <span className="size-2 rounded-full bg-flame" aria-hidden="true" />
          <span className="text-label font-medium">secretblock.chat</span>
        </div>
        {blockedUntil === null && (
          <div className="flex min-w-0 items-center gap-2">
            <OnlinePill online={online} connected={connected} />
            {signedIn && (
              <button
                type="button"
                onClick={onOpenFriends}
                aria-label={`Friends, ${friendsOnline} online`}
                className="glass-pill relative inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-2.5 text-label font-semibold transition duration-200 ease-spring hover:scale-105 hover:border-flame/50 active:scale-95 sm:px-4"
              >
                <Users className="size-4 text-accent" strokeWidth={2} aria-hidden="true" />
                <span className="max-sm:hidden">Friends</span>
                {friendsOnline > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-mint ring-2 ring-bar"
                  />
                )}
              </button>
            )}
          </div>
        )}
      </header>

      <main className="relative z-10 my-auto w-full max-w-sm py-4 md:max-w-lg md:py-6">
        <article className="glass-card flex animate-enter flex-col items-center gap-4 rounded-card p-6 text-center md:gap-6 md:p-8">
          {locationProblem && blockedUntil === null ? (
            <LocationGate
              problem={locationProblem}
              requesting={locating}
              onRetry={onStart}
              onBack={onDismissProblem}
            />
          ) : (
            <>
              <div className="flex flex-col items-center gap-3 md:gap-4">
                <LogoMark />
                <div className="flex flex-col items-center gap-1 md:gap-2">
                  <h1 className="font-display text-display-mobile font-bold md:text-display">
                    SecretBlock
                  </h1>
                  <p className="text-body text-muted md:text-base">Your neighbor is online. Say hi.</p>
                </div>
              </div>

              {blockedUntil === null ? (
                <>
                  <AvatarPicker selected={avatar} onChange={onAvatarChange} />
                  <TagSelector selected={tags} onChange={onTagsChange} />
                  <button
                    type="button"
                    onClick={onStart}
                    className="flame cta inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-body font-semibold transition-transform duration-200 ease-spring hover:scale-[1.03] active:scale-[0.97] md:max-w-xs"
                  >
                    {locating
                      ? 'Finding you…'
                      : offerSignIn
                        ? 'Continue as Guest'
                        : 'Start Chatting'}
                    {!locating && (
                      <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                    )}
                  </button>
                  <p className="-mt-1.5 text-caption md:-mt-3 font-medium text-pretty text-muted">
                    {locating
                      ? 'If your browser asks, allow location to continue.'
                      : offerSignIn
                        ? 'No account needed. Shares only a rough distance.'
                        : 'Uses your location to show a rough distance.'}
                  </p>
                  {offerSignIn && (
                    <div className="flex w-full flex-col items-center gap-3 md:max-w-xs">
                      <p className="flex w-full items-center gap-3 text-caption font-medium text-muted before:h-px before:flex-1 before:bg-edge after:h-px after:flex-1 after:bg-edge">
                        or sign in to keep friends
                      </p>
                      <SignInButtons
                        busy={signIn.busy}
                        onFacebook={signIn.onFacebook}
                        onPhone={signIn.onPhone}
                      />
                    </div>
                  )}
                </>
              ) : (
                <p role="alert" className="rounded-2xl border border-edge-soft bg-surface px-4 py-3 text-body text-pretty">
                  Several neighbors reported this session, so chat is paused until{' '}
                  {new Date(blockedUntil).toLocaleString([], {
                    weekday: 'long',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  .
                </p>
              )}
            </>
          )}
        </article>
      </main>

      <footer className="relative z-10 flex items-center gap-2 text-muted">
        <ShieldCheck className="size-3.5 md:size-4" strokeWidth={1.75} aria-hidden="true" />
        <span className="text-caption font-medium">
          <span className="md:hidden">Anonymous • Sign-in optional • Bashundhara R/A</span>
          <span className="hidden md:inline">
            Anonymous 1-on-1 • Sign-in optional • Bashundhara Residential Area
          </span>
        </span>
      </footer>
    </div>
  );
}
