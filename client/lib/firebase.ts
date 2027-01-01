import type { Auth } from 'firebase/auth';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const emulatorUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;

export const firebaseConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
);

export interface FirebaseAuth {
  auth: Auth;
  sdk: typeof import('firebase/auth');
}

let loading: Promise<FirebaseAuth> | null = null;

/** Downloads the SDK once, separately from the page, so guests never wait for it. */
export function loadFirebase(): Promise<FirebaseAuth> {
  loading ??= (async () => {
    const [{ initializeApp }, sdk] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
    ]);
    const auth = sdk.getAuth(initializeApp(config));
    if (emulatorUrl) sdk.connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
    auth.useDeviceLanguage();
    return { auth, sdk };
  })().catch((error: unknown) => {
    loading = null; // allow another try, e.g. once back online
    throw error;
  });
  return loading;
}
