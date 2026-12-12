// Whether Gmail sending is switched on for this site, without loading the sending code (docs/SENDING.md).
let config: Promise<{ enabled: boolean; clientId?: string; scope?: string }> | null = null;
export function gmailConfig() {
  config ??= fetch('/api/gmail')
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .catch(() => ({ enabled: false }));
  return config;
}

export const passkeysSupported = () => typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials;
