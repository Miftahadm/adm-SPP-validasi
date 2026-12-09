import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export async function signInAdminWithGoogle(): Promise<{ email: string; idToken: string }> {
  const result = await signInWithPopup(auth, googleAuthProvider);
  const idToken = await result.user.getIdToken();
  return {
    email: result.user.email || result.user.uid,
    idToken,
  };
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth);
}
