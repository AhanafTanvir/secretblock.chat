import type { ConfirmationResult } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { firebaseConfigured, loadFirebase } from '@/lib/firebase';
import { toInternationalPhone } from '@/lib/phone';

const TOKEN_TIMEOUT_MS = 4000;
const NOT_CONFIGURED =
  'Sign-in isn’t set up yet. Add the Firebase keys to client/.env.local and restart.';

const ERROR_TEXT: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Facebook window. Allow pop-ups and try again.',
  'auth/operation-not-supported-in-this-environment':
    'This browser can’t open Facebook sign-in. Open SecretBlock in Chrome or Safari.',
  'auth/web-storage-unsupported':
    'Sign-in needs cookies and site storage. Turn them on and try again.',
  'auth/account-exists-with-different-credential':
    'You already have an account with another sign-in method. Use that one instead.',
  'auth/invalid-phone-number': 'That phone number doesn’t look right.',
  'auth/invalid-verification-code': 'That code isn’t right. Check it and try again.',
  'auth/code-expired': 'That code has expired. Ask for a new one.',
  'auth/too-many-requests': 'Too many tries. Wait a while, then try again.',
  'auth/quota-exceeded': 'We can’t send more codes right now. Try again later.',
  'auth/captcha-check-failed': 'The security check failed. Please try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account has been turned off.',
};
/** The person closed the window themselves, so there is nothing to explain. */
const DISMISSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

/** `error` is null when the person simply backed out. */
export type SignInResult = { ok: true } | { ok: false; error: string | null };

function failure(error: unknown): SignInResult {
  const code = (error as { code?: string } | null)?.code ?? '';
  if (DISMISSED.includes(code)) return { ok: false, error: null };
  // Only the code: nothing here may print a phone number or a name.
  if (!ERROR_TEXT[code]) console.warn(`Sign-in failed: ${code || 'unknown error'}`);
  return { ok: false, error: ERROR_TEXT[code] ?? 'Sign-in didn’t work. Please try again.' };
}

/**
 * Facebook and phone sign-in. Only the opaque account id leaves this hook:
 * names, photos and phone numbers are never read.
 */
export function useAuth() {
  const [uid, setUid] = useState<string | null>(null);
  /** Whose token was last handed out, to notice when the server needs a new one. */
  const tokenUidRef = useRef<string | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  // Loaded early so that the Facebook window opens straight from the click;
  // browsers block pop-ups that appear after a wait.
  useEffect(() => {
    if (!firebaseConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    loadFirebase().then(
      ({ auth, sdk }) => {
        if (!active) return;
        unsubscribe = sdk.onAuthStateChanged(auth, (user) => setUid(user?.uid ?? null));
      },
      () => undefined, // offline or blocked; signing in tries again
    );
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  /** A fresh token, or null for guests and when none can be had quickly. */
  const getToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseConfigured) return null;
    const fresh = loadFirebase().then(async ({ auth: { currentUser } }) =>
      currentUser ? { uid: currentUser.uid, token: await currentUser.getIdToken() } : null,
    );
    const timeout = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), TOKEN_TIMEOUT_MS);
    });
    const result = await Promise.race([fresh, timeout]).catch(() => null);
    tokenUidRef.current = result?.uid ?? null;
    return result?.token ?? null;
  }, []);

  const signInWithFacebook = useCallback(async (): Promise<SignInResult> => {
    if (!firebaseConfigured) return { ok: false, error: NOT_CONFIGURED };
    try {
      const { auth, sdk } = await loadFirebase();
      const { user } = await sdk.signInWithPopup(auth, new sdk.FacebookAuthProvider());
      setUid(user.uid);
      return { ok: true };
    } catch (error) {
      return failure(error);
    }
  }, []);

  const sendCode = useCallback(async (input: string): Promise<SignInResult> => {
    if (!firebaseConfigured) return { ok: false, error: NOT_CONFIGURED };
    const phone = toInternationalPhone(input);
    if (!phone) {
      return { ok: false, error: 'Enter a valid mobile number, like 01712 345678.' };
    }
    // A reCAPTCHA works once per element, so each attempt gets its own.
    const container = document.body.appendChild(document.createElement('div'));
    let clear: (() => void) | undefined;
    try {
      const { auth, sdk } = await loadFirebase();
      const verifier = new sdk.RecaptchaVerifier(auth, container, { size: 'invisible' });
      clear = () => verifier.clear();
      confirmationRef.current = await sdk.signInWithPhoneNumber(auth, phone, verifier);
      return { ok: true };
    } catch (error) {
      return failure(error);
    } finally {
      try {
        clear?.();
      } catch {
        // never rendered, so there is nothing to clear
      }
      container.remove();
    }
  }, []);

  const confirmCode = useCallback(async (code: string): Promise<SignInResult> => {
    const confirmation = confirmationRef.current;
    if (!confirmation) return { ok: false, error: 'That code has expired. Ask for a new one.' };
    try {
      const { user } = await confirmation.confirm(code);
      confirmationRef.current = null;
      setUid(user.uid);
      return { ok: true };
    } catch (error) {
      return failure(error);
    }
  }, []);

  const signOut = useCallback(async () => {
    const { auth, sdk } = await loadFirebase();
    await sdk.signOut(auth);
  }, []);

  return useMemo(
    () => ({
      /** Hidden on a live site without keys; shown in development to explain them. */
      available: firebaseConfigured || process.env.NODE_ENV === 'development',
      uid,
      getToken,
      tokenUidRef,
      signInWithFacebook,
      sendCode,
      confirmCode,
      signOut,
    }),
    [uid, getToken, signInWithFacebook, sendCode, confirmCode, signOut],
  );
}
