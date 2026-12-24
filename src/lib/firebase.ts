import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
const firebaseConfig = {
  apiKey: ['pages', 'sandbox'].includes(import.meta.env.MODE) ? 'local-preview' : import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const sandbox = import.meta.env.MODE === 'sandbox';
export async function startDemo(role: string) {
  const res = await fetch('/api/sandbox', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({role}),
  });
  if (!res.ok) throw new Error('Демо недоступно');
  sessionStorage.setItem('vektor-session', (await res.json()).token);
  location.reload();
}
export const logOut = async () => {
  if (!sandbox) return signOut(auth);
  sessionStorage.removeItem('vektor-session');
  location.reload();
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (import.meta.env.MODE === 'pages') {
    const { preview } = await import('./demo');
    return preview(input, init);
  }
  if (sandbox) {
    const headers = new Headers(init.headers);
    headers.set('Authorization', 'Bearer ' + sessionStorage.getItem('vektor-session'));
    headers.set('Content-Type', 'application/json');
    const response = await fetch(input, {...init, headers});
    if (response.status === 401) await logOut();
    return response;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Требуется авторизация');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
