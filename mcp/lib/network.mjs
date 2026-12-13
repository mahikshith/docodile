// No network by default. With DOCODILE_ALLOW_LOOKUP=1 the citation lookup may
// ask the same three services the website asks, and nothing else. The guard
// replaces fetch for the whole process, so no engine can reach anywhere else.
export const LOOKUP_HOSTS = ['api.crossref.org', 'api.datacite.org', 'openlibrary.org'];
export const lookupAllowed = () => /^(1|true)$/i.test(process.env.DOCODILE_ALLOW_LOOKUP || '');

const realFetch = globalThis.fetch;
export class NetworkRefused extends Error {}

export function guardedFetch(input, init = {}) {
  let url;
  try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url); } catch { return Promise.reject(new NetworkRefused('Not a web address.')); }
  if (!lookupAllowed()) return Promise.reject(new NetworkRefused('Network use is off. Set DOCODILE_ALLOW_LOOKUP=1 to allow citation lookups.'));
  if (url.protocol !== 'https:' || !LOOKUP_HOSTS.includes(url.hostname) || url.port) return Promise.reject(new NetworkRefused('Only ' + LOOKUP_HOSTS.join(', ') + ' may be asked.'));
  // No cookies, no referrer, and no following a redirect to some other host.
  return realFetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
}

let installed = false;
export function installGuard() {
  if (installed) return;
  installed = true;
  globalThis.fetch = guardedFetch;
}
