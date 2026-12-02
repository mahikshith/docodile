// Hidden info in sound and video files: MP3 tags, FLAC comments, WAV notes, and
// MP4/MOV details such as where and when a clip was filmed. The sound and
// picture data is never re-encoded, only the notes around it are removed.
// MP4 and MOV files are read in slices, so a large video isn't loaded whole.

export const MEDIA_FILE = /\.(mp3|aac|flac|wav|m4a|m4b|mp4|m4v|mov|3gp|ogg|oga|opus)$/i;
export const MEDIA_TYPE = { mp3: 'audio/mpeg', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', m4a: 'audio/mp4', m4b: 'audio/mp4', mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', '3gp': 'video/3gpp' };
export const MAX_SOUND = 300_000_000;
export const MAX_VIDEO = 4_000_000_000;

const latin = new TextDecoder('latin1'), utf8 = new TextDecoder('utf-8'), utf16le = new TextDecoder('utf-16le'), utf16be = new TextDecoder('utf-16be');
const tidy = (text, max = 120) => { const clean = text.replace(/[\0-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim(); return clean.length > max ? clean.slice(0, max) + '…' : clean; };
const fourcc = (b, at) => String.fromCharCode(b[at] || 0, b[at + 1] || 0, b[at + 2] || 0, b[at + 3] || 0);
const be32 = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const le32 = (b, at) => ((b[at + 3] << 24) | (b[at + 2] << 16) | (b[at + 1] << 8) | b[at]) >>> 0;
const synchsafe = (b, at) => ((b[at] & 0x7f) << 21) | ((b[at + 1] & 0x7f) << 14) | ((b[at + 2] & 0x7f) << 7) | (b[at + 3] & 0x7f);
const sizeOf = (n) => n < 1024 ? n + ' bytes' : n < 1_048_576 ? Math.round(n / 1024) + ' KB' : (n / 1_048_576).toFixed(1) + ' MB';

const HIGH = /^(Location|Store account|Owner|Artist|Album artist|Composer|Encoded by|Comment|Description|Private data|Engineer|Made by|Recorded by|Lyrics|Custom note|Link)/;
const LOW = /^(Genre|Track number|Disc number|Year|Leftover data|Track names|Length)/;
const item = (label, detail = '') => ({ label, detail: tidy(String(detail)), risk: HIGH.test(label) ? 'high' : LOW.test(label) ? 'low' : 'medium' });

// ---------- MP3 and AAC: ID3v2 at the start; ID3v1, APE and Lyrics3 at the end

const ID3_LABEL = {
  TIT2: 'Title', TT2: 'Title', TIT1: 'Grouping', TIT3: 'Subtitle', TPE1: 'Artist', TP1: 'Artist', TPE2: 'Album artist', TP2: 'Album artist', TALB: 'Album', TAL: 'Album',
  TYER: 'Year', TYE: 'Year', TDRC: 'Date', TDAT: 'Date', TDOR: 'First released', TORY: 'First released', TDTG: 'Tagged on', TDEN: 'Encoded on', TCON: 'Genre', TCO: 'Genre',
  TRCK: 'Track number', TRK: 'Track number', TPOS: 'Disc number', TCOM: 'Composer', TCM: 'Composer', TENC: 'Encoded by', TEN: 'Encoded by', TSSE: 'Made with', TSS: 'Made with',
  TCOP: 'Copyright', TPUB: 'Publisher', TOWN: 'Owner', TLEN: 'Length', TBPM: 'Tempo', TLAN: 'Language', TSRC: 'Recording code', COMM: 'Comment', COM: 'Comment',
  USLT: 'Lyrics', ULT: 'Lyrics', APIC: 'Cover picture', PIC: 'Cover picture', PRIV: 'Private data', GEOB: 'Attached file', GEO: 'Attached file', TXXX: 'Custom note', TXX: 'Custom note',
  WXXX: 'Link', WXX: 'Link', WOAR: 'Link', WOAS: 'Link', WCOM: 'Link', UFID: 'File ID', UFI: 'File ID', MCDI: 'Disc ID', POPM: 'Rating', PCNT: 'Play count', CHAP: 'Chapter', CTOC: 'Chapter list',
};

function id3Text(data) {
  if (!data.length) return '';
  const body = data.subarray(1, 600);
  if (data[0] === 1) return body[0] === 0xfe && body[1] === 0xff ? utf16be.decode(body.subarray(2)) : utf16le.decode(body);
  if (data[0] === 2) return utf16be.decode(body);
  return data[0] === 3 ? utf8.decode(body) : latin.decode(body);
}

function id3Item(id, data) {
  const label = ID3_LABEL[id] || 'Tag ' + id;
  if (/^(APIC|PIC)$/.test(id)) return item(label, sizeOf(data.length));
  if (/^(PRIV|UFID|UFI|GEOB|GEO|MCDI|POPM|PCNT|CHAP|CTOC)$/.test(id)) { const end = data.indexOf(0); return item(label, (/^(PRIV|UFI|UFID|POPM)/.test(id) && end > 0 ? latin.decode(data.subarray(0, Math.min(end, 80))) + ', ' : '') + sizeOf(data.length)); }
  if (/^(COMM|COM|USLT|ULT)$/.test(id)) { const text = new Uint8Array(Math.max(1, Math.min(data.length - 3, 600))); text[0] = data[0]; text.set(data.subarray(4, 3 + text.length), 1); return item(label, id3Text(text)); }
  if (id[0] === 'W' && !/^WXX/.test(id)) return item(label, latin.decode(data.subarray(0, 200)));
  return item(label, id3Text(data));
}

function id3At(bytes, at) {
  if (at < 0 || at + 10 > bytes.length || bytes[at] !== 0x49 || bytes[at + 1] !== 0x44 || bytes[at + 2] !== 0x33) return null;
  if (bytes[at + 3] === 0xff || bytes[at + 4] === 0xff || (bytes[at + 6] | bytes[at + 7] | bytes[at + 8] | bytes[at + 9]) & 0x80) return null;
  const size = synchsafe(bytes, at + 6), flags = bytes[at + 5];
  return { version: bytes[at + 3], flags, size, total: Math.min(bytes.length - at, 10 + size + (flags & 0x10 ? 10 : 0)) };
}

function id3Frames(bytes, at, tag) {
  const items = [];
  let body = bytes.subarray(at + 10, Math.min(bytes.length, at + 10 + tag.size));
  if (tag.version <= 3 && tag.flags & 0x80) { // "unsynchronised": every FF 00 stands for FF
    const plain = new Uint8Array(body.length); let n = 0;
    for (let i = 0; i < body.length; i++) { plain[n++] = body[i]; if (body[i] === 0xff && body[i + 1] === 0) i++; }
    body = plain.subarray(0, n);
  }
  let pos = 0;
  if (tag.version >= 3 && tag.flags & 0x40) pos = tag.version === 3 ? 4 + be32(body, 0) : synchsafe(body, 0);
  const old = tag.version <= 2, head = old ? 6 : 10;
  while (pos + head <= body.length && items.length < 300) {
    const id = latin.decode(body.subarray(pos, pos + (old ? 3 : 4)));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    const length = old ? (body[pos + 3] << 16) | (body[pos + 4] << 8) | body[pos + 5] : tag.version === 4 ? synchsafe(body, pos + 4) : be32(body, pos + 4);
    items.push(id3Item(id, body.subarray(pos + head, Math.min(body.length, pos + head + length))));
    pos += head + length;
  }
  return items.length ? items : [item('Tag block', sizeOf(tag.total))];
}

function leadTags(bytes) {
  const items = []; let start = 0;
  for (let tag; (tag = id3At(bytes, start)) && items.length < 600;) { items.push(...id3Frames(bytes, start, tag)); start += tag.total; }
  return { start, items };
}

const ascii = (bytes, at, length) => at < 0 ? '' : latin.decode(bytes.subarray(at, at + length));

function tailTags(bytes, start) {
  const items = []; let end = bytes.length;
  for (let guard = 0; guard < 8; guard++) {
    const room = end - start;
    if (room >= 128 && ascii(bytes, end - 128, 3) === 'TAG') {
      const field = (from, to, label) => { const value = tidy(latin.decode(bytes.subarray(end - 128 + from, end - 128 + to))); if (value) items.push(item(label, value)); };
      field(3, 33, 'Title'); field(33, 63, 'Artist'); field(63, 93, 'Album'); field(93, 97, 'Year'); field(97, 127, 'Comment');
      if (bytes[end - 1] !== 0xff) items.push(item('Genre', 'number ' + bytes[end - 1]));
      end -= 128;
      if (end - start >= 227 && ascii(bytes, end - 227, 4) === 'TAG+') end -= 227;
      continue;
    }
    if (room >= 32 && ascii(bytes, end - 32, 8) === 'APETAGEX') {
      const size = le32(bytes, end - 20), count = le32(bytes, end - 16), flags = le32(bytes, end - 12);
      const total = size + (flags & 0x80000000 ? 32 : 0);
      if (size >= 32 && total <= room) {
        let at = end - size;
        for (let i = 0; i < count && i < 200 && at + 8 < end - 32; i++) {
          const length = le32(bytes, at), kind = (le32(bytes, at + 4) >> 1) & 3;
          let stop = at + 8; while (stop < end - 32 && bytes[stop]) stop++;
          const key = ascii(bytes, at + 8, stop - at - 8);
          items.push(item(/^cover/i.test(key) ? 'Cover picture' : key.charAt(0).toUpperCase() + key.slice(1).toLowerCase(), kind === 0 ? utf8.decode(bytes.subarray(stop + 1, Math.min(end - 32, stop + 1 + length, stop + 400))) : sizeOf(length)));
          at = stop + 1 + length;
        }
        end -= total; continue;
      }
    }
    if (room >= 15 && ascii(bytes, end - 9, 9) === 'LYRICS200') {
      const length = parseInt(ascii(bytes, end - 15, 6), 10);
      if (length > 0 && length + 15 <= room) { items.push(item('Lyrics', sizeOf(length))); end -= length + 15; continue; }
    }
    if (room >= 20 && ascii(bytes, end - 10, 3) === '3DI') {
      const length = synchsafe(bytes, end - 4) + 20;
      const tag = length <= room ? id3At(bytes, end - length) : null;
      if (tag) { items.push(...id3Frames(bytes, end - length, tag)); end -= length; continue; }
    }
    break;
  }
  return { end, items };
}

// ---------- FLAC: keep the stream description and the seek table, drop the rest

const VORBIS_LABEL = { TITLE: 'Title', ARTIST: 'Artist', ALBUMARTIST: 'Album artist', ALBUM: 'Album', DATE: 'Date', YEAR: 'Year', COMMENT: 'Comment', DESCRIPTION: 'Description', ENCODER: 'Made with', ENCODED_BY: 'Encoded by', 'ENCODED-BY': 'Encoded by', COMPOSER: 'Composer', GENRE: 'Genre', TRACKNUMBER: 'Track number', DISCNUMBER: 'Disc number', COPYRIGHT: 'Copyright', LYRICS: 'Lyrics', LOCATION: 'Location', CONTACT: 'Owner', ORGANIZATION: 'Publisher', ISRC: 'Recording code' };
const damaged = (kind) => new Error('This ' + kind + ' file looks damaged.');

function vorbisItems(data) {
  const items = [];
  const vendorLength = le32(data, 0), vendor = tidy(utf8.decode(data.subarray(4, Math.min(data.length, 4 + vendorLength))));
  if (vendor) items.push(item('Made with', vendor));
  let at = 4 + vendorLength; const count = at + 4 <= data.length ? le32(data, at) : 0; at += 4;
  for (let i = 0; i < count && i < 300 && at + 4 <= data.length; i++) {
    const length = le32(data, at), text = utf8.decode(data.subarray(at + 4, Math.min(data.length, at + 4 + Math.min(length, 400))));
    const cut = text.indexOf('='), key = (cut > 0 ? text.slice(0, cut) : text).toUpperCase();
    items.push(item(key === 'METADATA_BLOCK_PICTURE' ? 'Cover picture' : VORBIS_LABEL[key] || key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' '), key === 'METADATA_BLOCK_PICTURE' ? sizeOf(length) : cut > 0 ? text.slice(cut + 1) : ''));
    at += 4 + length;
  }
  return items;
}

function flac(bytes) {
  const items = [], keep = []; let pos = 4, last = false;
  while (!last) {
    if (pos + 4 > bytes.length) throw damaged('FLAC');
    last = !!(bytes[pos] & 0x80);
    const type = bytes[pos] & 0x7f, length = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (pos + 4 + length > bytes.length) throw damaged('FLAC');
    const data = bytes.subarray(pos + 4, pos + 4 + length);
    if (type === 0 || type === 3) keep.push([type, data]);
    else if (type === 4) items.push(...vorbisItems(data));
    else if (type === 6) items.push(item('Cover picture', sizeOf(length)));
    else if (type === 2) items.push(item('App data', ascii(data, 0, 4) + ', ' + sizeOf(length)));
    else if (type === 5) items.push(item('Disc track list', sizeOf(length)));
    else if (type !== 1) items.push(item('Extra data', sizeOf(length)));
    pos += 4 + length;
  }
  if (!keep.length || keep[0][0] !== 0) throw damaged('FLAC');
  const out = new Uint8Array(4 + keep.reduce((sum, [, data]) => sum + 4 + data.length, 0) + bytes.length - pos);
  out.set([0x66, 0x4c, 0x61, 0x43]); let at = 4;
  keep.forEach(([type, data], i) => { out.set([type | (i === keep.length - 1 ? 0x80 : 0), data.length >> 16, (data.length >> 8) & 255, data.length & 255], at); out.set(data, at + 4); at += 4 + data.length; });
  out.set(bytes.subarray(pos), at);
  return { items, bytes: out };
}

// ---------- WAV: keep the sound and what's needed to play it

const WAV_KEEP = new Set(['fmt ', 'data', 'fact', 'cue ', 'smpl', 'inst', 'wavl', 'slnt', 'plst']);
const WAV_QUIET = new Set(['JUNK', 'junk', 'PAD ', 'FLLR', 'fllr']);
const INFO_LABEL = { INAM: 'Title', IART: 'Artist', ICMT: 'Comment', ICRD: 'Date', ISFT: 'Made with', IENG: 'Engineer', ITCH: 'Encoded by', ICOP: 'Copyright', IPRD: 'Album', IGNR: 'Genre', ISBJ: 'Description', IKEY: 'Keywords', ISRC: 'Made by', ITRK: 'Track number', IPRT: 'Track number' };

function wavItems(id, list, data) {
  if (id === 'LIST' && list === 'INFO') {
    const items = [];
    for (let at = 4; at + 8 <= data.length && items.length < 200;) {
      const length = le32(data, at + 4), key = fourcc(data, at);
      items.push(item(INFO_LABEL[key] || 'Note ' + key.trim(), utf8.decode(data.subarray(at + 8, Math.min(data.length, at + 8 + length, at + 408)))));
      at += 8 + length + (length & 1);
    }
    return items;
  }
  if (id === 'bext') {
    const part = (from, to, label) => { const value = tidy(latin.decode(data.subarray(from, to))); return value ? [item(label, value)] : []; };
    const items = [...part(0, 256, 'Description'), ...part(256, 288, 'Made by'), ...part(288, 320, 'Recording code'), ...part(320, 330, 'Date').map((found) => ({ ...found, detail: tidy(found.detail + ' ' + latin.decode(data.subarray(330, 338))) }))];
    return items.length ? items : [item('Broadcast notes', sizeOf(data.length))];
  }
  if (/^id3 $/i.test(id)) { const tag = id3At(data, 0); return tag ? id3Frames(data, 0, tag) : [item('Tag block', sizeOf(data.length))]; }
  if (id === 'iXML') return [item('Recorder notes', sizeOf(data.length))];
  if (id === '_PMX') return [item('Editing history', sizeOf(data.length))];
  return [item('Extra data', id.trim() + (list ? ' ' + list.trim() : '') + ', ' + sizeOf(data.length))];
}

function wav(bytes) {
  const items = [], keep = []; let pos = 12;
  while (pos + 8 <= bytes.length) {
    const id = fourcc(bytes, pos); let length = le32(bytes, pos + 4);
    if (pos + 8 + length > bytes.length) { if (id !== 'data') break; length = bytes.length - pos - 8; }
    const data = bytes.subarray(pos + 8, pos + 8 + length), list = id === 'LIST' ? fourcc(data, 0) : '';
    if (WAV_KEEP.has(id) || list === 'adtl') keep.push([id, data]);
    else if (!WAV_QUIET.has(id)) items.push(...wavItems(id, list, data));
    pos += 8 + length + (length & 1);
  }
  if (!keep.some(([id]) => id === 'fmt ') || !keep.some(([id]) => id === 'data')) throw damaged('WAV');
  const out = new Uint8Array(12 + keep.reduce((sum, [, data]) => sum + 8 + data.length + (data.length & 1), 0));
  const view = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46]); view.setUint32(4, out.length - 8, true); out.set([0x57, 0x41, 0x56, 0x45], 8);
  let at = 12;
  for (const [id, data] of keep) { for (let i = 0; i < 4; i++) out[at + i] = id.charCodeAt(i); view.setUint32(at + 4, data.length, true); out.set(data, at + 8); at += 8 + data.length + (data.length & 1); }
  return { items, bytes: out };
}

// Sound files that fit in memory. Returns what was found and the clean bytes.
export function wipeSound(bytes) {
  if (!bytes.length) throw new Error('This file is empty.');
  const magic = fourcc(bytes, 0);
  if (magic === 'RF64' || magic === 'BW64') throw new Error('This is the very large kind of WAV (RF64), which isn’t supported yet.');
  if (magic === 'RIFF' && fourcc(bytes, 8) === 'WAVE') return wav(bytes);
  if (magic === 'OggS') throw new Error('Ogg and Opus files aren’t supported yet.');
  const lead = leadTags(bytes);
  if (fourcc(bytes, lead.start) === 'fLaC') {
    const tail = tailTags(bytes, lead.start), result = flac(bytes.subarray(lead.start, tail.end));
    return { items: [...lead.items, ...result.items, ...tail.items], bytes: result.bytes };
  }
  const tail = tailTags(bytes, lead.start), body = bytes.subarray(lead.start, tail.end);
  let sound = false;
  for (let i = 0, stop = Math.min(body.length - 1, 262_144); i < stop; i++) if (body[i] === 0xff && (body[i + 1] & 0xe0) === 0xe0 && body[i + 1] !== 0xff) { sound = true; break; }
  if (!sound) throw new Error('This doesn’t look like a sound file Whitewash can read.');
  return { items: [...lead.items, ...tail.items], bytes: body };
}

// ---------- MP4, M4A and MOV: boxes are blanked in place so nothing moves

const MP4_EPOCH = 2_082_844_800; // seconds from 1904 to 1970
const MP4_LABEL = {
  '©nam': 'Title', '©ART': 'Artist', aART: 'Album artist', '©alb': 'Album', '©day': 'Date', '©too': 'Made with', '©swr': 'Made with', '©enc': 'Encoded by', '©cmt': 'Comment', '©wrt': 'Composer',
  covr: 'Cover picture', '©xyz': 'Location', '©mak': 'Camera make', '©mod': 'Camera model', '©lyr': 'Lyrics', '©gen': 'Genre', gnre: 'Genre', trkn: 'Track number', disk: 'Disc number',
  cprt: 'Copyright', '©cpy': 'Copyright', desc: 'Description', '©des': 'Description', ldes: 'Description', apID: 'Store account', ownr: 'Owner', purd: 'Purchase date', '----': 'Custom note', '©aut': 'Made by', auth: 'Made by', titl: 'Title', chpl: 'Chapter list',
  'com.apple.quicktime.location.ISO6709': 'Location', 'com.apple.quicktime.make': 'Camera make', 'com.apple.quicktime.model': 'Camera model', 'com.apple.quicktime.software': 'Made with', 'com.apple.quicktime.creationdate': 'Date', 'com.apple.quicktime.artist': 'Artist', 'com.apple.quicktime.author': 'Made by', 'com.apple.quicktime.comment': 'Comment', 'com.apple.quicktime.description': 'Description', 'com.apple.quicktime.title': 'Title', 'com.android.version': 'Android version', 'com.android.manufacturer': 'Camera make', 'com.android.model': 'Camera model',
};
const XMP_UUID = [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac];
const PLAIN_HANDLER = /^(|(Video|Sound|Subtitle|Data|Meta|Text|Hint|Timed ?Code)Handler?|Mediabunny.*|ISO Media.*|GPAC ISO.*|L-SMASH.*)$/i;
const VIDEO_ENTRY = /^(avc[1-4]|hvc1|hev1|dvh1|dvhe|mp4v|vp0[89]|av01|jpeg|mjp[ab]|ap[c4][nsoh]|s263|[hH]263|encv)$/;
const STILL_BRAND = /^(heic|heix|hevc|heim|heis|hevm|hevs|mif1|msf1|avif|avis|crx )$/;
const labelFor = (key) => MP4_LABEL[key] || (key.length > 4 ? ((text) => text.charAt(0).toUpperCase() + text.slice(1))(key.replace(/^com\.(apple\.quicktime|android)\./, '').replace(/[._-]+/g, ' ')) : 'Tag ' + key.replace(/[^\x20-\x7e©]/g, '').trim());

function* children(buf, from, to) {
  for (let at = from; at + 8 <= to;) {
    let length = be32(buf, at), header = 8;
    if (length === 1 && at + 16 <= to) { length = be32(buf, at + 8) * 4_294_967_296 + be32(buf, at + 12); header = 16; }
    else if (length === 0) length = to - at;
    if (length < header || at + length > to) return;
    yield { type: fourcc(buf, at + 4), at, from: at + header, to: at + length };
    at += length;
  }
}

function metaItems(buf, from, to, items) {
  if (to - from >= 12 && fourcc(buf, from + 4) !== 'hdlr') from += 4; // a full box in MP4, a plain one in QuickTime
  const keys = []; let list = null;
  for (const box of children(buf, from, to)) {
    if (box.type === 'keys') {
      const count = be32(buf, box.from + 4);
      for (let i = 0, at = box.from + 8; i < count && i < 500 && at + 8 <= box.to; i++) { const length = be32(buf, at); if (length < 8) break; keys.push(latin.decode(buf.subarray(at + 8, Math.min(box.to, at + length)))); at += length; }
    } else if (box.type === 'ilst') list = box;
    else if (box.type === 'xml ' || box.type === 'XMP_') items.push(item('Editing history', sizeOf(box.to - box.from)));
  }
  if (!list) return;
  for (const entry of children(buf, list.from, list.to)) {
    if (items.length > 400) break;
    const index = be32(buf, entry.at + 4), key = index >= 1 && index <= keys.length ? keys[index - 1] : entry.type;
    let value = '', name = '';
    for (const part of children(buf, entry.from, entry.to)) {
      const body = buf.subarray(part.from + 8, part.to);
      if (part.type === 'name') name = latin.decode(buf.subarray(part.from + 4, Math.min(part.to, part.from + 84)));
      else if (part.type === 'data') { const kind = be32(buf, part.from) & 0xffffff; value = kind === 1 ? utf8.decode(body.subarray(0, 400)) : kind === 13 || kind === 14 || kind === 27 ? 'picture, ' + sizeOf(body.length) : body.length > 16 ? sizeOf(body.length) : ''; }
    }
    items.push(item(labelFor(key), name ? name + (value ? ': ' + value : '') : value));
  }
}

function udtaItems(buf, from, to, items) {
  for (const box of children(buf, from, to)) {
    if (box.type === 'meta') metaItems(buf, box.from, box.to, items);
    else if (box.type === 'free' || box.type === 'skip') continue;
    else if (box.type.charCodeAt(0) === 0xa9 && box.to - box.from >= 4) { const length = (buf[box.from] << 8) | buf[box.from + 1]; items.push(item(labelFor(box.type), utf8.decode(buf.subarray(box.from + 4, Math.min(box.to, box.from + 4 + length, box.from + 404))))); }
    else if (box.type === 'loci') { // 3GPP location: language, a name, then longitude and latitude as 16.16 numbers
      let at = box.from + 6; while (at < box.to && buf[at]) at++;
      const degrees = (offset) => ((be32(buf, offset) | 0) / 65536).toFixed(4);
      items.push(item('Location', at + 10 <= box.to ? degrees(at + 6) + ', ' + degrees(at + 2) : ''));
    } else items.push(item(MP4_LABEL[box.type] || 'Extra data', (MP4_LABEL[box.type] ? '' : box.type.replace(/[^\x20-\x7e©]/g, '').trim() + ', ') + sizeOf(box.to - box.from)));
  }
}

const blank = (buf, box) => { buf.set([0x66, 0x72, 0x65, 0x65], box.at + 4); buf.fill(0, box.from, box.to); };
const anySet = (buf, from, to) => { for (let i = from; i < to; i++) if (buf[i]) return true; return false; };

// Walks a moov box held in memory: reports what it finds and blanks it.
function cleanMovie(buf, from, to, items, state) {
  for (const box of children(buf, from, to)) {
    if (box.type === 'udta') { udtaItems(buf, box.from, box.to, items); blank(buf, box); }
    else if (box.type === 'meta') { metaItems(buf, box.from, box.to, items); blank(buf, box); }
    else if (box.type === 'mvhd' || box.type === 'tkhd' || box.type === 'mdhd') {
      const width = buf[box.from] === 1 ? 16 : 8;
      if (box.from + 4 + width <= box.to && anySet(buf, box.from + 4, box.from + 4 + width)) {
        const seconds = buf[box.from] === 1 ? be32(buf, box.from + 4) * 4_294_967_296 + be32(buf, box.from + 8) : be32(buf, box.from + 4);
        if (!state.dated) { state.dated = true; items.push(item('Created on', seconds > MP4_EPOCH && seconds < MP4_EPOCH + 8e9 ? new Date((seconds - MP4_EPOCH) * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '')); }
        buf.fill(0, box.from + 4, box.from + 4 + width);
      }
    } else if (box.type === 'hdlr' && box.to - box.from > 24) {
      const name = tidy(utf8.decode(buf.subarray(box.from + 24, box.to)).replace(/^[\x01-\x1f]/, ''));
      if (!PLAIN_HANDLER.test(name)) { state.names.push(name); buf.fill(0, box.from + 24, box.to); }
    } else if (box.type === 'free' || box.type === 'skip') { if (anySet(buf, box.from, box.to)) { state.leftover += box.to - box.from; buf.fill(0, box.from, box.to); } }
    else if (box.type === 'stsd') {
      // A video track's description has a 32-byte slot naming the encoder.
      for (const entry of children(buf, box.from + 8, box.to)) {
        const slot = entry.at + 50;
        if (!VIDEO_ENTRY.test(entry.type) || slot + 32 > entry.to || !anySet(buf, slot, slot + 32)) continue;
        state.makers.push(tidy(latin.decode(buf.subarray(slot + 1, slot + 1 + Math.min(31, buf[slot])))));
        buf.fill(0, slot, slot + 32);
      }
    } else if (box.type === 'trak' || box.type === 'mdia' || box.type === 'minf' || box.type === 'stbl') cleanMovie(buf, box.from, box.to, items, state);
  }
}

const ZEROS = new Uint8Array(1 << 20);
function zeros(count, parts) { for (; count > 0; count -= ZEROS.length) parts.push(count >= ZEROS.length ? ZEROS : ZEROS.subarray(0, count)); }

// Reads the top-level boxes of an MP4 or MOV file. Returns what was found
// and the parts of a clean copy (slices of the original plus patched boxes).
export async function wipeMovie(file) {
  const items = [], parts = [], state = { dated: false, names: [], makers: [], leftover: 0 };
  const read = async (from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
  let at = 0, kept = 0, seen = 0;
  const flush = (upTo) => { if (upTo > kept) parts.push(file.slice(kept, upTo)); };
  while (at + 8 <= file.size && seen++ < 5000) {
    const head = await read(at, at + 32);
    let length = be32(head, 0), header = 8; const type = fourcc(head, 4);
    if (length === 1 && head.length >= 16) { length = be32(head, 8) * 4_294_967_296 + be32(head, 12); header = 16; }
    else if (length === 0) length = file.size - at;
    if (!/^[\x20-\x7e©]{4}$/.test(type) || length < header) { if (!seen || at === 0) throw new Error('This doesn’t look like a video or sound file Whitewash can read.'); break; }
    if (at + length > file.size) { if (type !== 'mdat') throw damaged('video'); length = file.size - at; }
    if (type === 'ftyp' && STILL_BRAND.test(fourcc(head, 8))) throw new Error('This is a picture, not a video. Convert it to JPG first, then wipe that.');
    if (type === 'moov') {
      if (length > 300_000_000) throw new Error('This video’s index is too big to clean in a browser tab.');
      const buf = await read(at, at + length);
      cleanMovie(buf, header, buf.length, items, state);
      flush(at); parts.push(buf); kept = at + length;
    } else if (type === 'udta' || type === 'meta' || type === 'uuid') {
      const small = length <= 64_000_000, buf = small ? await read(at, at + length) : head;
      if (type === 'uuid') items.push(item(XMP_UUID.every((byte, i) => head[header + i] === byte) ? 'Editing history' : 'Extra data', (XMP_UUID.every((byte, i) => head[header + i] === byte) ? '' : 'from the camera or app, ') + sizeOf(length)));
      else if (!small) items.push(item('Extra data', sizeOf(length)));
      else if (type === 'udta') udtaItems(buf, header, buf.length, items);
      else metaItems(buf, header, buf.length, items);
      const start = head.slice(0, header); start.set([0x66, 0x72, 0x65, 0x65], 4);
      flush(at); parts.push(start); zeros(length - header, parts); kept = at + length;
    } else if ((type === 'free' || type === 'skip') && length > header && length <= 16_000_000) {
      const buf = await read(at, at + length);
      if (anySet(buf, header, buf.length)) { state.leftover += length - header; buf.fill(0, header); flush(at); parts.push(buf); kept = at + length; }
    }
    at += length;
  }
  flush(file.size);
  if (state.names.length) items.push(item('Track names', [...new Set(state.names)].join(', ')));
  if (state.makers.length) items.push(item('Made with', [...new Set(state.makers)].filter(Boolean).join(', ')));
  if (state.leftover) items.push(item('Leftover data', sizeOf(state.leftover)));
  return { items, parts };
}

const MOVIE_START = new Set(['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip', 'pnot', 'styp']);

const unique = (items) => { const seen = new Set(); return items.filter((found) => { const key = found.label + '\n' + found.detail; return !seen.has(key) && seen.add(key); }); };

// file → { found, remaining, bytes }. The clean copy is read again to check it.
export async function wipeMedia(file) {
  if (!file.size) throw new Error('This file is empty.');
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const extension = (file.name || '').split('.').pop().toLowerCase(), type = MEDIA_TYPE[extension] || file.type || 'application/octet-stream';
  if (MOVIE_START.has(fourcc(head, 4))) {
    if (file.size > MAX_VIDEO) throw new Error('Videos up to 4 GB only.');
    const first = await wipeMovie(file), blob = new Blob(first.parts, { type });
    return { found: unique(first.items), remaining: (await wipeMovie(blob)).items, bytes: blob, type };
  }
  if (file.size > MAX_SOUND) throw new Error('Sound files up to 300 MB only.');
  const result = wipeSound(new Uint8Array(await file.arrayBuffer()));
  return { found: unique(result.items), remaining: wipeSound(result.bytes).items, bytes: result.bytes, type };
}
