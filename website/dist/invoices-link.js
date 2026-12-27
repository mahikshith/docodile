// Invoices live in their own app, Docodile Invoices (see ../../invoices), served
// beside this site at ./invoices/. The cards here open it, and files dropped
// here are handed over through a small cache that the app empties on arrival
// (invoices/src/handoff.js). Nothing leaves the device.
export const INVOICE_SCREENS = { invoice: 'new/invoice', quote: 'new/quote', receipt: 'new/receipt', 'invoice-to-excel': 'read' };
const HANDOFF = 'docodile-handoff';

export const invoicesAddress = (id) => Object.hasOwn(INVOICE_SCREENS, id) ? './invoices/#' + INVOICE_SCREENS[id] : null;

export async function handOver(files, store = globalThis.caches) {
  await store.delete(HANDOFF);
  const cache = await store.open(HANDOFF);
  for (const [i, file] of [...files].entries()) await cache.put('./handoff/' + i, new Response(file, { headers: { 'x-name': encodeURIComponent(file.name), 'content-type': file.type || 'application/octet-stream' } }));
}
