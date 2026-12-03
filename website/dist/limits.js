// How much one job may take on. Everything runs in the tab's own memory, so
// a job that is too big doesn't fail politely: the tab dies and the work is
// lost. These limits stop that before it starts, with a message that says
// what to do instead. Pure numbers, so they are tested without a browser.

// Bytes of input one job may hold at once, by the device's memory (GB).
// Phones and small laptops report 4 or less; unknown counts as 4.
export function inputBudget(deviceMemory = globalThis.navigator?.deviceMemory) {
  const gb = Number(deviceMemory) || 4;
  return gb <= 2 ? 150_000_000 : gb <= 4 ? 300_000_000 : 600_000_000;
}

export const MAX_PHOTOS = 500;      // photos in one PDF, Word file or deck
export const MAX_MERGE = 200;       // PDFs joined at once
export const KEEP_ORIGINALS = 80_000_000; // "Best fit" leaves photos alone below this total
export const PHOTO_SIDES = { large: 2400, small: 1600 };

const mb = (bytes) => bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' : Math.round(bytes / 1e6) + ' MB';

// Trim a list of new files to what fits. `have` is what is already loaded.
// Returns { take, note }: how many of `sizes` to accept, and what to tell the user.
export function fitFiles(sizes, { have = 0, haveBytes = 0, max = Infinity, budget = Infinity, noun = 'files' } = {}) {
  let take = 0, bytes = haveBytes;
  for (const size of sizes) {
    if (have + take >= max) return { take, note: 'Up to ' + max + ' ' + noun + ' at a time. The rest were left out.' };
    if (bytes + size > budget) return { take, note: 'That’s more than ' + mb(budget) + ' in one go on this device. The rest were left out.' };
    bytes += size; take++;
  }
  return { take, note: '' };
}

// The longest side photos are drawn at: 0 keeps the original file untouched.
// "fit" keeps originals for a small pile and shrinks a big one, so 300 phone
// photos make a PDF people can actually send.
export function photoSide(choice, totalBytes) {
  if (choice === 'original') return 0;
  if (choice === 'small') return PHOTO_SIDES.small;
  if (choice === 'large') return PHOTO_SIDES.large;
  return totalBytes > KEEP_ORIGINALS ? PHOTO_SIDES.large : 0;
}
