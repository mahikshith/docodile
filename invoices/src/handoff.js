// Files passed on from Docodile ("Read this invoice"). The two live on the same
// site, so the sender puts them in a small cache and opens this app; they are
// taken out, and removed, on arrival. Nothing leaves the device.
export const HANDOFF = 'docodile-handoff';
export async function receiveFiles(store = globalThis.caches) {
  if (!store || !await store.has(HANDOFF)) return [];
  const cache = await store.open(HANDOFF), out = [];
  for (const request of await cache.keys()) {
    const response = await cache.match(request), blob = await response.blob();
    let name = 'file'; try { name = decodeURIComponent(response.headers.get('x-name') || 'file'); } catch { /* a name that can't be read */ }
    out.push(new File([blob], name, { type: response.headers.get('content-type') || blob.type }));
  }
  await store.delete(HANDOFF);
  return out;
}
