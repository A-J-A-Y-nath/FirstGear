/**
 * In-memory authentication token holder.
 *
 * Security rationale: Access tokens are held strictly in JS memory rather than
 * localStorage/sessionStorage so injected scripts cannot exfiltrate persistent
 * credentials. Refresh persistence across full browser reloads can be added
 * later with an HttpOnly; Secure; SameSite=None refresh-cookie flow.
 */
let accessTokenMemory: string | null = null;

export const authTokenStore = {
  get(): string | null {
    return accessTokenMemory;
  },
  set(token: string | null): void {
    accessTokenMemory = token;
  },
  clear(): void {
    accessTokenMemory = null;
  },
};
