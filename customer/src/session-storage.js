// Preserve the existing bearer-token API. Store only the token, not account data.
export const TOKEN_KEY = 'trimplate_customer_token';

export function readSessionToken() {
  let persistent = null;
  let legacy = null;
  try { persistent = localStorage.getItem(TOKEN_KEY); } catch {}
  if (persistent) {
    try { sessionStorage.removeItem(TOKEN_KEY); } catch {}
    return persistent;
  }
  try { legacy = sessionStorage.getItem(TOKEN_KEY); } catch {}
  if (legacy) {
    try {
      localStorage.setItem(TOKEN_KEY, legacy);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // Browser storage may be blocked; retain the existing tab session.
    }
  }
  return legacy;
}

export function saveSessionToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    try { sessionStorage.removeItem(TOKEN_KEY); } catch {}
  } catch {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearSessionToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
  try { sessionStorage.removeItem(TOKEN_KEY); } catch {}
}

export function clearLegacySessionToken() {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch {}
}
