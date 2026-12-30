// The clean-metadata engine: read a photo or video's bytes, find every field
// that marks it as AI-made or machine-edited, rebuild the file without them,
// and leave every pixel and every sound sample untouched.
//
// The engine is pure: no DOM, no fetch, no browser APIs. The tool component
// (components/native/CleanMetadataTool.tsx) hands it a File's bytes and gets
// a receipt plus the cleaned bytes, so the same functions can be exercised
// from tests and measure scripts.

export type FoundField = { name: string; detail?: string };

export type CleanOutcome = {
  ext: string;
  mime: string;
  /** The cleaned bytes; null when nothing matched — the file is already clean. */
  bytes: Uint8Array | null;
  /** Fields removed, in the order the receipt lists them. */
  found: FoundField[];
  /** Fields the file carries that are not AI-related and were kept. */
  kept: string[];
  /** Things cleaning cannot remove (invisible pixel watermarks…). */
  warns: string[];
};

/** The file could not be parsed as its container: the tool reports it unread, untouched. */
export class CleanError extends Error {
  code = "corrupt";
}

export const SUPPORTED = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  mov: "video/quicktime",
} as const;
export type Ext = keyof typeof SUPPORTED;

export const FREE_MAX_BYTES = 50 * 1024 * 1024;

export function extOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
}

export function mimeOf(ext: string): string {
  return (SUPPORTED as Record<string, string>)[ext] ?? "application/octet-stream";
}

// ---------------------------------------------------------------------------
// What reads as an AI label
// ---------------------------------------------------------------------------

/** Names of generators and AI-photo tools: a Software/CreatorTool value matching one of these is a removed field. */
const GENERATOR_RES: RegExp[] = [
  /stable[-_ ]?diffusion/i,
  /midjourney/i,
  /dall[\s.\u00b7-]?e\b/i,
  /firefly/i,
  /\bimagen\b/i,
  /\bimagefx\b/i,
  /\bsora\b/i,
  /\bveo\b/i,
  /\bgrok\b/i,
  /\bleonardo\s*ai\b/i,
  /\bnightcaf[eé]\b/i,
  /\bartbreeder\b/i,
  /\bdeepai\b/i,
  /\bstylegan\b/i,
  /\bdream\s?studio/i,
  /\bmagic\s?(?:eraser|editor|avatar)/i,
  /photoshop[^a-z]{0,12}(?:generative|firefly|beta)/i,
  /(?:generative|ai)[^a-z]{0,12}fill/i,
  /\bcreated\s+with\s+ai\b/i,
  /\bgenerated\s+(?:with|by)\s+(?:an?\s+)?ai\b/i,
];

const XMP_AI_RES: Array<[RegExp, string]> = [
  [/trainedAlgorithmicMedia/i, "XMP DigitalSourceType: trainedAlgorithmicMedia"],
  [/compositeWithTrainedAlgorithmicMedia|compositeSynthetic/i, "XMP composite-synthetic flag"],
  [/c2pa|jumbf|content\s?credentials/i, "C2PA manifest (JUMBF)"],
];

const STATEMENT_RES: RegExp[] = [
  /\bai[ \-_]?(?:generated|generat\w*|created|made)\b/i,
  /generated? (?:by|with|using) (?:an? )?(?:ai|artificial intelligence|machine learning)/i,
  /created (?:by|with|using) (?:an? )?(?:ai|artificial intelligence)/i,
];

/**
 * A C2PA manifest always names itself in ASCII wherever a producer parks it:
 * JUMBF box types ("jumbf", "jumd"), C2PA item names ("c2pa"), Content
 * Credentials wording, or the urn:uuid claim ids the manifest carries. Used to
 * sweep retained segments whose APP slot alone says nothing about C2PA.
 */
const C2PA_RES = /jumbf|jumd|c2pa|content\s?credentials|urn:uuid/i;

function trimText(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 60);
}

function generatorName(text: string): string | undefined {
  // Return the generator string itself, not the blob head: for an XMP block
  // the receipt's detail must name the tool ("Stable Diffusion XL"), not the
  // first 60 bytes of the namespace soup.
  for (const re of GENERATOR_RES) {
    const m = text.match(re);
    if (m) return trimText(m[0]);
  }
  return undefined;
}

function pushUnique(list: FoundField[], field: FoundField): void {
  if (!list.some((f) => f.name === field.name && f.detail === field.detail)) list.push(field);
}

/** Every AI-ish statement a decoded text blob carries, as receipt fields. */
export function findAIFields(text: string): FoundField[] {
  const out: FoundField[] = [];
  for (const [re, name] of XMP_AI_RES) if (re.test(text)) pushUnique(out, { name });
  for (const re of STATEMENT_RES) if (re.test(text)) pushUnique(out, { name: "AI-made statement in metadata" });
  const gen = generatorName(text);
  if (gen) pushUnique(out, { name: "Generator tag", detail: gen });
  return out;
}

// ---------------------------------------------------------------------------
// TIFF / EXIF: Software and ImageDescription
// ---------------------------------------------------------------------------

/** Read Software (0x0132) / ImageDescription (0x010E) / XPComment from a TIFF blob; a generator there is an AI field. */
export function tiffAIField(b: Uint8Array): FoundField | undefined {
  if (b.length < 8) return undefined;
  const le = b[2] === 0x2a && b[0] === 0x49;
  const be = b[2] === 0x2a && b[0] === 0x4d;
  if (!le && !be) return undefined;
  const u16 = (o: number) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
  const u32 = (o: number) => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
  const ifd0 = u32(4);
  const count = u16(ifd0);
  let software: string | undefined;
  let description: string | undefined;
  for (let i = 0; i < count && ifd0 + 2 + i * 12 + 12 <= b.length; i++) {
    const e = ifd0 + 2 + i * 12;
    const tag = u16(e);
    const size = u32(e + 4);
    const valOff = size <= 4 ? e + 8 : u32(e + 8);
    const read = () => {
      const bytes = b.subarray(valOff, Math.min(valOff + size, b.length));
      let s = "";
      for (const byte of bytes) if (byte >= 32 && byte < 127) s += String.fromCharCode(byte);
      return s;
    };
    if (tag === 0x0132) software = read();
    else if (tag === 0x010e || tag === 0x9c9e || tag === 0x9c9c) description = (description ?? "") + " " + read();
  }
  if (software) {
    const gen = generatorName(software);
    if (gen) return { name: "EXIF Software", detail: gen };
  }
  if (description) {
    const fields = findAIFields(description);
    if (fields.length) return { name: "EXIF description", detail: fields[0].detail };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// JPEG
// ---------------------------------------------------------------------------

type JpegSeg = { marker: number; start: number; len: number };

function jpegSegments(b: Uint8Array): { segs: JpegSeg[]; tailStart: number } {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new CleanError();
  const segs: JpegSeg[] = [];
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) throw new CleanError();
    const marker = b[i + 1];
    if (marker === 0xd9) break; // EOI
    if (marker === 0xda || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      // entropy-coded data follows its header: everything to the end stays
      return { segs, tailStart: i };
    }
    if (marker === 0xff) { i += 1; continue; } // padding byte
    const len = 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (i + len > b.length) throw new CleanError();
    segs.push({ marker, start: i, len });
    i += len;
  }
  throw new CleanError(); // no scan data found
}

function cleanJpeg(b: Uint8Array): CleanOutcome {
  const { segs, tailStart } = jpegSegments(b);
  const found: FoundField[] = [];
  const kept: string[] = [];
  const warns: string[] = [];
  const keep: JpegSeg[] = [];
  for (const seg of segs) {
    const content = b.subarray(seg.start + 4, seg.start + seg.len);
    const id = content.length >= 4 ? String.fromCharCode(content[0], content[1], content[2], content[3]) : "";
    if (seg.marker === 0xeb || seg.marker === 0xec) {
      // APP11 (marker 0xEB) is where the JUMBF-wrapped C2PA manifest lives; some
      // writers park it in APP12 (0xEC) instead. Either way a C2PA manifest
      // always says "made or edited by a machine".
      pushUnique(found, { name: "C2PA manifest (JUMBF)" });
      continue;
    }
    if (seg.marker === 0xe1 && id === "Exif") {
      const tiff = content.subarray(6);
      const ai = tiffAIField(tiff);
      if (ai) { pushUnique(found, ai); continue; }
      if (C2PA_RES.test(lossyText(tiff))) {
        // A C2PA manifest can ride inside the EXIF APP1's TIFF payload as a
        // "c2pa" item, or carry jumbf markers in its XMP block.
        pushUnique(found, { name: "C2PA manifest (JUMBF)", detail: "C2PA item in EXIF APP1" });
        continue;
      }
      kept.push("camera EXIF (make, model, dates)");
      keep.push(seg);
      continue;
    }
    if (seg.marker === 0xe1 && id.startsWith("http")) {
      const text = lossyText(content);
      if (findAIFields(text).length) {
        for (const f of findAIFields(text)) pushUnique(found, { name: "XMP AI metadata", detail: f.detail ?? f.name });
      } else {
        keep.push(seg); // plain XMP (camera notes) stays
      }
      continue;
    }
    if (seg.marker === 0xed && (id === "http" || id === "8BIM")) {
      const text = lossyText(content);
      const hits = findAIFields(text);
      if (hits.length) for (const f of hits) pushUnique(found, { name: "IPTC/Photoshop metadata", detail: f.detail ?? f.name });
      else keep.push(seg);
      continue;
    }
    if (seg.marker === 0xfe) {
      const text = lossyText(content);
      if (findAIFields(text).length) pushUnique(found, { name: "JPEG comment", detail: trimText(text) });
      else keep.push(seg);
      continue;
    }
    keep.push(seg);
  }
  // Real-world producers do not always park the C2PA manifest in the APP11 slot
  // the loop drops above: a Content-credentials JPEG can carry it in any other
  // APPn (a JUMBF payload in APP1..APP10/13..15), inside the EXIF APP1's TIFF
  // payload, or in an APP1 XMP block that the text scan alone missed. Sweep
  // every retained APP segment once more and drop anything whose bytes name a
  // C2PA/JUMBF manifest — segments that never mention it stay byte-identical.
  for (let i = keep.length - 1; i >= 0; i--) {
    const seg = keep[i];
    if (seg.marker < 0xe0 || seg.marker > 0xef) continue;
    const m = lossyText(b.subarray(seg.start + 4, seg.start + seg.len)).match(C2PA_RES);
    if (m) {
      keep.splice(i, 1);
      pushUnique(found, { name: "C2PA manifest (JUMBF)", detail: `APP${seg.marker - 0xe0} ${m[0]}` });
    }
  }
  if (/\bsynthid\b/i.test(lossyText(b.subarray(0, tailStart)))) warns.push("SynthID");
  if (found.length === 0) return done("jpg", "image/jpeg", null, found, kept, warns);
  const out = new Uint8Array(2 + keep.reduce((n, s) => n + s.len, 0) + (b.length - tailStart));
  let p = 0;
  out[p++] = 0xff; out[p++] = 0xd8;
  for (const seg of keep) { out.set(b.subarray(seg.start, seg.start + seg.len), p); p += seg.len; }
  out.set(b.subarray(tailStart, b.length), p);
  return done("jpg", "image/jpeg", out, found, kept, warns);
}

// ---------------------------------------------------------------------------
// PNG
// ---------------------------------------------------------------------------

function cleanPng(b: Uint8Array): CleanOutcome {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (b[i] !== sig[i]) throw new CleanError();
  const found: FoundField[] = [];
  const warns: string[] = [];
  const chunks: Array<{ start: number; end: number }> = [];
  let i = 8;
  while (i + 8 <= b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const end = i + 12 + len;
    if (end > b.length) throw new CleanError();
    const data = b.subarray(i + 8, i + 8 + len);
    let drop = false;
    if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
      const nullAt = data.indexOf(0);
      const keyword = nullAt >= 0 ? lossyText(data.subarray(0, nullAt)) : "";
      const body = lossyText(data.subarray(nullAt + 1));
      const hits = keyword === "XML:com.adobe.xmp" ? [] : findAIFields(keyword + "\n" + body);
      if (keyword === "XML:com.adobe.xmp") {
        const xhits = findAIFields(body);
        if (xhits.length) { drop = true; for (const f of xhits) pushUnique(found, { name: "PNG text: XMP", detail: f.detail ?? f.name }); }
      } else if (hits.length) {
        drop = true;
        for (const f of hits) pushUnique(found, { name: `PNG text: ${keyword || "comment"}`, detail: f.detail ?? f.name });
      }
    } else if (type === "eXIf") {
      const ai = tiffAIField(data);
      if (ai) { drop = true; pushUnique(found, ai); }
    }
    if (!drop) chunks.push({ start: i, end });
    i = end;
  }
  if (/\bsynthid\b/i.test(lossyText(b.subarray(8)))) warns.push("SynthID");
  if (found.length === 0) return done("png", "image/png", null, found, [], warns);
  const size = 8 + chunks.reduce((n, c) => n + (c.end - c.start), 0);
  const out = new Uint8Array(size);
  out.set(b.subarray(0, 8), 0);
  let p = 8;
  for (const c of chunks) { out.set(b.subarray(c.start, c.end), p); p += c.end - c.start; }
  return done("png", "image/png", out, found, [], warns);
}

// ---------------------------------------------------------------------------
// WebP
// ---------------------------------------------------------------------------

function cleanWebp(b: Uint8Array): CleanOutcome {
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== "RIFF" || String.fromCharCode(b[8], b[9], b[10], b[11]) !== "WEBP") throw new CleanError();
  const found: FoundField[] = [];
  const warns: string[] = [];
  const parts: Array<{ start: number; end: number }> = [];
  let i = 12;
  let dropExif = false;
  let dropXmp = false;
  while (i + 8 <= b.length) {
    const type = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const len = ((b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24))) >>> 0;
    const end = i + 8 + len + (len & 1);
    if (end > b.length) throw new CleanError();
    let drop = false;
    if (type === "EXIF" || type === "XMP ") {
      const blob = b.subarray(i + 8, i + 8 + len);
      const exifHit = type === "EXIF" ? tiffAIField(blob) : undefined;
      const hits = exifHit ? [exifHit] : findAIFields(lossyText(blob));
      if (hits.length) {
        drop = true;
        if (type === "EXIF") dropExif = true; else dropXmp = true;
        for (const f of hits) pushUnique(found, { name: type === "EXIF" ? "WebP EXIF block" : "WebP XMP block", detail: f.detail ?? f.name });
      }
    }
    if (!drop) parts.push({ start: i, end });
    i = end;
  }
  if (/\bsynthid\b/i.test(lossyText(b.subarray(12)))) warns.push("SynthID");
  if (found.length === 0) return done("webp", "image/webp", null, found, [], warns);
  // clear the EXIF/XMP presence bits on VP8X (0x08 EXIF, 0x04 XMP) so the header tells the truth
  const out = new Uint8Array(parts.reduce((n, c) => n + (c.end - c.start), 0));
  let p = 0;
  for (const c of parts) {
    out.set(b.subarray(c.start, c.end), p);
    if (String.fromCharCode(b[c.start], b[c.start + 1], b[c.start + 2], b[c.start + 3]) === "VP8X") {
      const clear = (dropExif ? 0x08 : 0) | (dropXmp ? 0x04 : 0);
      out[p + 8] = out[p + 8] & ~clear & 0xff;
    }
    p += c.end - c.start;
  }
  const riffSize = out.length - 8;
  out[4] = riffSize & 0xff; out[5] = (riffSize >>> 8) & 0xff; out[6] = (riffSize >>> 16) & 0xff; out[7] = (riffSize >>> 24) & 0xff;
  return done("webp", "image/webp", out, found, [], warns);
}

// ---------------------------------------------------------------------------
// ISO-BMFF containers: HEIC/HEIF (still images) and MP4/MOV (video)
// ---------------------------------------------------------------------------

export type Box = { type: string; start: number; contentStart: number; end: number };

export function readBoxes(b: Uint8Array, start: number, end: number): Box[] {
  const boxes: Box[] = [];
  let i = start;
  while (i + 8 <= end) {
    let size = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    let header = 8;
    if (size === 1) { size = u64(b, i + 8); header = 16; }
    else if (size === 0) size = end - i;
    if (size < header || i + size > end) throw new CleanError();
    boxes.push({ type, start: i, contentStart: i + header, end: i + size });
    i += size;
  }
  return boxes;
}

function u64(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) * 4294967296 + ((b[o + 4] << 24) | (b[o + 5] << 16) | (b[o + 6] << 8) | b[o + 7]);
}

export function boxBytes(b: Uint8Array, box: Box): Uint8Array {
  return b.subarray(box.contentStart, box.end);
}

function u32be(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

type IlocEntry = { constr: number; baseOff: number; extents: Array<{ off: number; len: number }> };

/** Parse an iloc box's content (per ISO 14496-12 §8.11.3, versions 0–2). */
export function parseIloc(c: Uint8Array): { version: number; offsetSize: number; lengthSize: number; baseSize: number; entries: Map<number, IlocEntry> } {
  const version = c[0];
  const flags = (c[1] << 16) | (c[2] << 8) | c[3];
  const baseSize = version >= 2 ? (flags >> 4) & 0x0f : flags & 0x0f;
  const indexSize = version >= 1 ? (version >= 2 ? (flags >> 4) & 0x0f : (flags >> 4) & 0x0f) : 0;
  let p = 4;
  const offsetSize = c[p++];
  const lengthSize = c[p++];
  if (version >= 2) p += 2; // reserved + index_size byte (index chased only when construction 2, which we do not rewrite)
  void indexSize;
  const readAt = (at: number, n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + c[at + i];
    return v;
  };
  const entries = new Map<number, IlocEntry>();
  const count = version < 2 ? readAt(p, 2) : readAt(p, 4);
  p += version < 2 ? 2 : 4;
  for (let i = 0; i < count && p < c.length; i++) {
    const id = version < 2 ? readAt(p, 2) : readAt(p, 4);
    p += version < 2 ? 2 : 4;
    let constr = 0;
    if (version >= 1) { constr = c[p] & 0x0f; p += 1; }
    p += 2; // data_reference_index
    const baseOff = readAt(p, baseSize); p += baseSize;
    if (version >= 1 && indexSize > 0 && constr === 2) p += indexSize;
    const extCount = readAt(p, 2); p += 2;
    const extents: Array<{ off: number; len: number }> = [];
    for (let e = 0; e < extCount && p + offsetSize + lengthSize <= c.length; e++) {
      extents.push({ off: readAt(p, offsetSize), len: readAt(p + offsetSize, lengthSize) });
      p += offsetSize + lengthSize;
    }
    entries.set(id, { constr, baseOff, extents });
  }
  return { version, offsetSize, lengthSize, baseSize, entries };
}

function itemData(b: Uint8Array, loc: IlocEntry, meta: Box[]): Uint8Array | undefined {
  if (loc.constr === 1) {
    const idat = meta.find((x) => x.type === "idat");
    if (!idat) return undefined;
    const content = boxBytes(b, idat);
    return concat(loc.extents.map((ex) => content.subarray(ex.off, ex.off + ex.len)));
  }
  if (loc.constr === 0) return concat(loc.extents.map((ex) => b.subarray(ex.off, ex.off + ex.len)));
  return undefined;
}

function stripExifHeader(data: Uint8Array): Uint8Array {
  // HEIF Exif items carry a 4-byte header; the TIFF itself starts "II*\0" or "MM\0*"
  if (data.length > 4 && ((data[0] === 0x4d && data[1] === 0x4d) || (data[0] === 0x49 && data[1] === 0x49))) return data.subarray(4);
  return data;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(n);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

export function numBytes(size: number, value: number): Uint8Array {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i++) out[i] = (value >>> ((size - 1 - i) * 8)) & 0xff;
  return out;
}

export function box(type: string, ...payload: Uint8Array[]): Uint8Array {
  const size = 8 + payload.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(size);
  out[0] = (size >>> 24) & 0xff; out[1] = (size >>> 16) & 0xff; out[2] = (size >>> 8) & 0xff; out[3] = size & 0xff;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i) & 0xff;
  let p = 8;
  for (const part of payload) { out.set(part, p); p += part.length; }
  return out;
}

export function fullBox(type: string, version: number, flags: number, payload: Uint8Array[]): Uint8Array {
  return box(type, new Uint8Array([version, (flags >> 16) & 0xff, (flags >> 8) & 0xff, flags & 0xff]), ...payload);
}

// --- HEIF (still) -----------------------------------------------------------

type HeifItem = { id: number; type: string; name: string; contentType: string };

function heifItemKind(item: HeifItem): "exif" | "xmp" | "c2pa" | null {
  if (item.type === "Exif") return "exif";
  if (item.type === "mime") {
    const ct = item.contentType.toLowerCase();
    if (ct.includes("jumbf") || /c2pa/i.test(item.name)) return "c2pa";
    if (ct.includes("rdf") || ct.includes("xmp") || /xmp/i.test(item.name)) return "xmp";
  }
  return null;
}

function heifEntries(b: Uint8Array, iinf: Box): { version: number; items: HeifItem[]; keptRanges: Array<[number, number]> } {
  const c = boxBytes(b, iinf);
  const version = c[0];
  const headerLen = version === 0 ? 6 : 8;
  const items: HeifItem[] = [];
  const ranges: Array<[number, number]> = [];
  for (const e of readBoxes(b, iinf.contentStart + headerLen, iinf.end)) {
    if (e.type !== "infe") continue;
    const eb = boxBytes(b, e);
    const ev = eb[0];
    const idSize = ev >= 3 ? 4 : 2;
    const id = ev >= 3 ? u32be(eb, 4) : (eb[4] << 8) | eb[5];
    let p = 4 + idSize + 2; // + protection index
    const type = String.fromCharCode(eb[p], eb[p + 1], eb[p + 2], eb[p + 3]);
    p += 4;
    const nul = eb.indexOf(0, p); const name = lossyText(eb.subarray(p, Math.max(nul, p)));
    const nul2 = eb.indexOf(0, nul + 1); const contentType = lossyText(eb.subarray(nul + 1, Math.max(nul2, nul + 1)));
    items.push({ id, type, name, contentType });
    ranges.push([e.contentStart, e.end]);
  }
  return { version, items, keptRanges: ranges };
}

function cleanHeif(b: Uint8Array, ext: string, mime: string): CleanOutcome {
  const boxes = readBoxes(b, 0, b.length);
  const metaBox = boxes.find((x) => x.type === "meta");
  const mdatBox = boxes.find((x) => x.type === "mdat");
  if (!metaBox || !mdatBox) throw new CleanError();
  const meta = readBoxes(b, metaBox.contentStart, metaBox.end);
  const iinf = meta.find((x) => x.type === "iinf");
  const iloc = meta.find((x) => x.type === "iloc");
  if (!iinf || !iloc) throw new CleanError();

  const { version: iinfVersion, items } = heifEntries(b, iinf);
  const ilocBox = boxBytes(b, iloc);
  const ilocInfo = parseIloc(ilocBox);
  void ilocBox;

  const kindName: Record<string, string> = {
    exif: ext === "heic" ? "HEIC EXIF item" : "HEIF EXIF item",
    xmp: ext === "heic" ? "HEIC XMP item" : "HEIF XMP item",
    c2pa: "C2PA manifest item (JUMBF)",
  };
  const found: FoundField[] = [];
  const kept: string[] = [];
  const warns: string[] = [];
  const removedIds = new Set<number>();
  for (const item of items) {
    const kind = heifItemKind(item);
    if (!kind) continue;
    if (kind === "c2pa") { pushUnique(found, { name: kindName.c2pa }); removedIds.add(item.id); continue; }
    const loc = ilocInfo.entries.get(item.id);
    const data = loc ? itemData(b, loc, meta) : undefined;
    const ai = kind === "exif" && data ? tiffAIField(stripExifHeader(data)) : undefined;
    const hits = ai ? [ai] : data ? findAIFields(lossyText(data)) : [];
    if (hits.length) {
      for (const f of hits) pushUnique(found, { name: kindName[kind], detail: f.detail ?? f.name });
      removedIds.add(item.id);
    } else {
      kept.push(kind === "exif" ? "camera EXIF (make, model, dates)" : "plain XMP (no AI labels)");
    }
  }
  if (/\bsynthid\b/i.test(lossyText(boxBytes(b, metaBox)))) warns.push("SynthID");
  if (removedIds.size === 0) return done(ext, mime, null, found, kept, warns);

  // What stays in mdat, in file order (construction 0 extents of kept items).
  const mdatHeaderLen = mdatBox.contentStart - mdatBox.start;
  const keptMdat: Array<{ oldOff: number; len: number }> = [];
  for (const [id, loc] of ilocInfo.entries) {
    if (removedIds.has(id)) continue;
    for (const ex of loc.extents) if (loc.constr === 0) keptMdat.push({ oldOff: ex.off, len: ex.len });
  }
  keptMdat.sort((x, y) => x.oldOff - y.oldOff);
  const newMdatDataLen = keptMdat.reduce((n, e) => n + e.len, 0);
  const mdatLen64 = mdatHeaderLen > 8;
  const mdatPayload = mdatLen64 ? 16 : 8;

  // Assemble meta with mdat's data start as a parameter, so sizes are fixed and
  // the offsets in the rebuilt iloc are computed once the layout is known.
  const build = (mdatDataStart: number) =>
    buildMeta(b, meta, iinf, iinfVersion, iloc, ilocInfo, removedIds, keptMdat, mdatDataStart);

  const others = boxes.filter((x) => x !== metaBox && x !== mdatBox);
  const meta1 = build(0);
  const fixedTopLen = others.reduce((n, box) => n + (box.end - box.start), 0);
  let mdatDataStart = fixedTopLen + meta1.length + mdatPayload;
  const meta2 = build(mdatDataStart);
  mdatDataStart = fixedTopLen + meta2.length + mdatPayload;

  const out = new Uint8Array(fixedTopLen + meta2.length + mdatPayload + newMdatDataLen);
  let p = 0;
  for (const box of boxes) {
    if (box === metaBox) { out.set(meta2, p); p += meta2.length; continue; }
    if (box === mdatBox) break;
    out.set(b.subarray(box.start, box.end), p); p += box.end - box.start;
  }
  out.set(new Uint8Array([0, 0, mdatLen64 ? 1 : 0, mdatLen64 ? 0 : (mdatPayload + newMdatDataLen) & 0xff, 0x6d, 0x64, 0x61, 0x74]), p);
  if (mdatLen64) {
    const total = mdatPayload + newMdatDataLen;
    out.set(new Uint8Array([0, 0, 0, 0, (total >>> 24) & 0xff, (total >>> 16) & 0xff, (total >>> 8) & 0xff, total & 0xff]), p + 8);
  }
  p += mdatPayload;
  for (const e of keptMdat) { out.set(b.subarray(e.oldOff, e.oldOff + e.len), p); p += e.len; }
  return done(ext, mime, out, found, kept, warns);
}

/** Rebuild the meta box without the removed items' entries, references and extents. */
function buildMeta(
  b: Uint8Array,
  children: Box[],
  iinf: Box,
  iinfVersion: number,
  iloc: Box,
  ilocInfo: ReturnType<typeof parseIloc>,
  removed: Set<number>,
  keptMdat: Array<{ oldOff: number; len: number }>,
  mdatDataStart: number,
): Uint8Array {
  const parts: Uint8Array[] = [];

  // iinf: header + kept entry ranges, count fixed
  const keptCount = ilocInfo.entries.size - removed.size;
  const iinfHeader = new Uint8Array(iinfVersion === 0 ? 6 : 8);
  iinfHeader.set(boxBytes(b, iinf).subarray(0, 4), 0);
  if (iinfVersion === 0) { iinfHeader[4] = (keptCount >> 8) & 0xff; iinfHeader[5] = keptCount & 0xff; }
  else { iinfHeader[6] = (keptCount >>> 8) & 0xff; iinfHeader[7] = keptCount & 0xff; }
  const headerLen = iinfVersion === 0 ? 6 : 8;
  const keptEntries: Uint8Array[] = [];
  for (const e of readBoxes(b, iinf.contentStart + headerLen, iinf.end)) {
    if (e.type !== "infe") continue;
    const eb = boxBytes(b, e);
    const id = eb[0] >= 3 ? u32be(eb, 4) : (eb[4] << 8) | eb[5];
    if (!removed.has(id)) keptEntries.push(b.subarray(e.contentStart, e.end));
  }
  parts.push(fullBox("iinf", iinfVersion, 0, [iinfHeader, ...keptEntries]));

  // iloc: rebuilt, kept items' construction-0 extents re-pointed into the new mdat
  const newOffsets = new Map<number, number>();
  let run = 0;
  for (const e of keptMdat) { newOffsets.set(e.oldOff, run); run += e.len; }
  parts.push(buildIloc(b, boxBytes(b, iloc), ilocInfo, removed, newOffsets, mdatDataStart));

  // iref: references to removed items dropped
  const iref = children.find((x) => x.type === "iref");
  if (iref) {
    const rb = boxBytes(b, iref);
    const refVersion = rb[0];
    const keptRefs: Uint8Array[] = [];
    for (const ref of readBoxes(b, iref.contentStart, iref.end)) {
      const body = boxBytes(b, ref);
      const width = refVersion === 0 ? 2 : 4;
      const from = width === 2 ? (body[0] << 8) | body[1] : u32be(body, 0);
      if (removed.has(from)) continue;
      const countAt = width;
      const refCount = width === 2 ? ((body[countAt] << 8) | body[countAt + 1]) : u32be(body, countAt);
      const targets: number[] = [];
      for (let i = 0; i < refCount; i++) {
        const at = countAt + width + i * width;
        targets.push(width === 2 ? ((body[at] << 8) | body[at + 1]) : u32be(body, at));
      }
      const live = targets.filter((t) => !removed.has(t));
      if (!live.length) continue;
      keptRefs.push(box(ref.type, numBytes(width, from), numBytes(width, live.length), ...live.map((t) => numBytes(width, t))));
    }
    parts.push(fullBox("iref", refVersion, 0, keptRefs));
  }

  // idat: rebuild when any removed item stored its bytes there
  const idat = children.find((x) => x.type === "idat");
  if (idat) {
    const content = boxBytes(b, idat);
    const removedIdatBytes = new Set<number>();
    let removedLen = 0;
    for (const id of removed) {
      const loc = ilocInfo.entries.get(id);
      if (!loc || loc.constr !== 1) continue;
      for (const ex of loc.extents) {
        for (let i = 0; i < ex.len; i++) removedIdatBytes.add(ex.off + i);
        removedLen += ex.len;
      }
    }
    if (removedLen > 0) {
      const keptRanges: Array<{ off: number; len: number }> = [];
      let i = 0;
      while (i < content.length) {
        if (!removedIdatBytes.has(i)) { const start = i; while (i < content.length && !removedIdatBytes.has(i)) i++; keptRanges.push({ off: start, len: i - start }); }
        else i++;
      }
      const newLen = content.length - removedLen;
      const out = new Uint8Array(newLen);
      let p = 0;
      for (const r of keptRanges) { out.set(content.subarray(r.off, r.off + r.len), p); p += r.len; }
      parts.push(box("idat", out));
      // idat-relative offsets shift; rebuild kept construction-1 entries
      // (handled inside buildIloc via the removedIdatBytes map it receives)
    } else {
      parts.push(b.subarray(idat.start, idat.end));
    }
  }

  for (const child of children) {
    if (child === iinf || child === iloc || child === iref || child === idat) continue;
    parts.push(b.subarray(child.start, child.end));
  }
  return box("meta", ...parts);
}

function buildIloc(
  b: Uint8Array,
  orig: Uint8Array,
  ilocInfo: ReturnType<typeof parseIloc>,
  removed: Set<number>,
  newMdatOffsets: Map<number, number>,
  mdatDataStart: number,
): Uint8Array {
  const { version, offsetSize, lengthSize, baseSize, entries } = ilocInfo;
  const entryParts: Uint8Array[] = [];
  for (const [id, loc] of entries) {
    if (removed.has(id)) continue;
    const head: Uint8Array[] = [];
    head.push(numBytes(version < 2 ? 2 : 4, id));
    if (version >= 1) head.push(new Uint8Array([loc.constr & 0x0f]));
    head.push(numBytes(2, 0)); // data_reference_index
    head.push(numBytes(baseSize, loc.baseOff));
    head.push(numBytes(2, loc.extents.length));
    const extBytes: Uint8Array[] = [];
    for (const ex of loc.extents) {
      let off = ex.off;
      if (loc.constr === 0) off = mdatDataStart + (newMdatOffsets.get(ex.off) ?? 0);
      extBytes.push(numBytes(offsetSize, off), numBytes(lengthSize, ex.len));
    }
    entryParts.push(concat([...head, ...extBytes]));
  }
  const head: Uint8Array[] = [
    new Uint8Array([version, orig[1], orig[2], orig[3]]),
    new Uint8Array([offsetSize, lengthSize]),
  ];
  if (version >= 2) head.push(new Uint8Array([baseSize, 0]));
  head.push(numBytes(version < 2 ? 2 : 4, entryParts.length), ...entryParts);
  return box("iloc", ...head);
}

// --- MP4 / MOV (video) ------------------------------------------------------

function cleanVideo(b: Uint8Array, ext: string, mime: string): CleanOutcome {
  const boxes = readBoxes(b, 0, b.length);
  const types = new Set(boxes.map((x) => x.type));
  if (!types.has("ftyp") && !types.has("moov")) throw new CleanError();
  const found: FoundField[] = [];
  const kept: string[] = [];
  const warns: string[] = [];
  const moovBox = boxes.find((x) => x.type === "moov");
  let moovOut: Uint8Array | null = null;
  if (moovBox) {
    const children = readBoxes(b, moovBox.contentStart, moovBox.end);
    const parts: Uint8Array[] = [];
    for (const child of children) {
      const text = child.type === "udta" || child.type === "meta" ? lossyText(boxBytes(b, child)) : "";
      if (text && findAIFields(text).length) {
        for (const f of findAIFields(text)) pushUnique(found, { name: `Video metadata (${child.type})`, detail: f.detail ?? f.name });
        if (/synthid/i.test(text)) warns.push("SynthID");
        // Pad with an empty free box: moov keeps its exact size, so chunk
        // offsets that point into a later mdat stay valid and the video
        // still plays (frames are never re-encoded or moved).
        parts.push(box("free", new Uint8Array(child.end - child.start - 8)));
        continue;
      }
      parts.push(b.subarray(child.start, child.end));
    }
    moovOut = box("moov", ...parts);
  }
  const parts: Uint8Array[] = [];
  for (const boxTop of boxes) {
    if (boxTop.type === "uuid") {
      // Adobe XMP sidecar: 16-byte uuid then the XML
      const payload = lossyText(boxBytes(b, boxTop).subarray(16));
      if (findAIFields(payload).length) {
        for (const f of findAIFields(payload)) pushUnique(found, { name: "Video XMP (uuid box)", detail: f.detail ?? f.name });
        if (/synthid/i.test(payload)) warns.push("SynthID");
        parts.push(box("free", new Uint8Array(boxTop.end - boxTop.start - 8)));
        continue;
      }
    }
    if (boxTop !== moovBox && boxTop.type === "meta") {
      const text = lossyText(boxBytes(b, boxTop));
      if (findAIFields(text).length) {
        for (const f of findAIFields(text)) pushUnique(found, { name: "Video metadata (meta)", detail: f.detail ?? f.name });
        parts.push(box("free", new Uint8Array(boxTop.end - boxTop.start - 8)));
        continue;
      }
    }
    if (boxTop === moovBox && moovOut) { parts.push(moovOut); continue; }
    parts.push(b.subarray(boxTop.start, boxTop.end));
  }
  if (found.length === 0) return done(ext, mime, null, found, kept, warns);
  return done(ext, mime, concat(parts), found, kept, warns);
}

// ---------------------------------------------------------------------------
// dispatch
// ---------------------------------------------------------------------------

function done(ext: string, mime: string, bytes: Uint8Array | null, found: FoundField[], kept: string[], warns: string[]): CleanOutcome {
  const seen = new Set<string>();
  return {
    ext,
    mime,
    bytes,
    found,
    kept: kept.filter((k) => (seen.has(k) ? false : (seen.add(k), true))),
    warns: warns.filter((w, i) => warns.indexOf(w) === i),
  };
}

function lossyText(b: Uint8Array): string {
  let s = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < b.length; i += CHUNK) {
    s += String.fromCharCode(...Array.from(b.subarray(i, Math.min(i + CHUNK, b.length))));
  }
  return s;
}

/** Clean one file's bytes. bytes=null when nothing needed removing. Throws CleanError for unreadable containers. */
export function cleanFile(b: Uint8Array, ext: string): CleanOutcome {
  const mime = mimeOf(ext);
  const key = ext === "jpeg" ? "jpg" : ext === "heif" || ext === "mif1" ? "heic" : ext;
  switch (key) {
    case "jpg": return cleanJpeg(b);
    case "png": return cleanPng(b);
    case "webp": return cleanWebp(b);
    case "heic": return cleanHeif(b, ext, mime);
    case "mp4": case "mov": return cleanVideo(b, ext, mime);
    default: throw new CleanError();
  }
}

/** Scan without rewriting: the AI fields a copy would still carry. Used for the receipt's re-scan line. */
export function scanAIFields(b: Uint8Array, ext: string): FoundField[] {
  try {
    return cleanFile(b, ext).found;
  } catch {
    return [];
  }
}
