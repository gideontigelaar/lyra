// The session cookie belongs to the API and is HttpOnly, so pages keep a hint to skip straight to sign-in when it's missing.
const SIGNED_IN = 'signed-in';

export const rememberSignIn = () => {
  try {
    localStorage.setItem(SIGNED_IN, '1');
  } catch {}
};

export const forgetSignIn = () => {
  try {
    localStorage.removeItem(SIGNED_IN);
  } catch {}
};

const DEMO = 'demo';

export const isDemo = () => {
  try {
    return import.meta.env.DEV || sessionStorage.getItem(DEMO) === '1';
  } catch {
    return false;
  }
};

// The dev server controls a real Ditoo Pro where the browser can. The demo has a pretend one, which works in every browser.
export const isDemoDitoo = () => isDemo() && !(import.meta.env.DEV && 'bluetooth' in navigator);

export const startDemo = () => {
  try {
    sessionStorage.setItem(DEMO, '1');
  } catch {}
};

export const endDemo = () => {
  try {
    sessionStorage.removeItem(DEMO);
  } catch {}
};