// The tool's built-in samples: three tiny but real containers, built in the
// browser from byte arrays, each carrying the AI labels a visitor would meet —
// a JPEG with a C2PA manifest and AI XMP, a HEIC photo whose EXIF names the
// generator, an MP4 whose XMP names SynthID. No network, no fixtures.

import { box, fullBox, numBytes } from "./meta-clean";

const str = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

const u16 = (v: number): Uint8Array => numBytes(2, v);
const u32 = (v: number): Uint8Array => numBytes(4, v);

// --- a minimal valid 1×1 JPEG ----------------------------------------------

const DQT = (() => {
  const out = new Uint8Array(69);
  out[0] = 0xff; out[1] = 0xdb; out[2] = 0x00; out[3] = 0x43; out[4] = 0x00;
  out.fill(16, 5);
  return out;
})();

const DHT_DC = boxBytesOf(0xc4, 0x00, [
  0x00, // DC table 0
  0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
]);

const DHT_AC = boxBytesOf(0xc4, 0x00, [
  0x10, // AC table 0
  0x00, 0x02, 0x01, 0x03, 0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d,
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8,
  0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6,
  0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3,
  0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9,
  0xfa,
]);

function boxBytesOf(marker: number, _len: number, payload: number[]): Uint8Array {
  const len = payload.length + 2;
  const out = new Uint8Array(len + 2);
  out[0] = 0xff; out[1] = marker; out[2] = (len >> 8) & 0xff; out[3] = len & 0xff;
  out.set(payload, 4);
  return out;
}

function seg(marker: number, payload: Uint8Array): Uint8Array {
  const len = payload.length + 2;
  const out = new Uint8Array(len + 2);
  out[0] = 0xff; out[1] = marker; out[2] = (len >> 8) & 0xff; out[3] = len & 0xff;
  out.set(payload, 4);
  return out;
}

/** A 1×1 grey JPEG (SOI/APP0/DQT/SOF0/DHT/SOS/scan/EOI) — decodeable, 1 px. */
export function tinyJpegScan(): Uint8Array {
  const app0 = seg(0xe0, str("JFIF\0" + "\x01\x01\x00" + "\x00\x01" + "\x00\x01" + "\x00\x00"));
  const sof = seg(0xc0, new Uint8Array([0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00]));
  const sos = seg(0xda, new Uint8Array([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]));
  const scan = new Uint8Array([0x57, 0xff, 0xd9]);
  const parts = [new Uint8Array([0xff, 0xd8]), app0, DQT, sof, DHT_DC, DHT_AC, sos, scan];
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

// --- metadata blobs ---------------------------------------------------------

const XMP_AI = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Stable Diffusion XL" dc:description="AI generated artwork"><dc:type rdf:resource="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:Description></rdf:RDF></x:xmpmeta>`;

const XMP_VIDEO = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Google Veo 2" dc:description="SynthID watermarked AI video"><dc:type rdf:resource="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:Description></rdf:RDF></x:xmpmeta>`;

/** A smallest-possible JUMBF/C2PA superbox: description + label boxes. */
function jumbfSuperbox(): Uint8Array {
  const desc = concatBytes([
    str("jumd"),
    new Uint8Array([0xb5, 0x1e, 0x0b, 0x2a, 0x1e, 0x2c, 0x4d, 0x3b, 0x8f, 0x4a, 0x9a, 0x8b, 0x2c, 0x3d, 0x4e, 0x5f]),
    new Uint8Array([0x01, 0x00]),
    str("c2pa"),
  ]);
  return box("jumbf", box("jumd", desc), box("c2pa.data", str("urn:uuid:9402f220-2e5b-4d3a-af6e-9c1d2e3f4a5b contentcredentials")));
}

/** A TIFF blob whose Software tag names the generator. */
function tiffWithSoftware(software: string): Uint8Array {
  const ascii = str(software + "\0");
  const entries: Array<{ tag: number; data: Uint8Array }> = [
    { tag: 0x0132, data: ascii },
  ];
  const ifdSize = 2 + entries.length * 12 + 4;
  const valueArea = entries.reduce((n, e) => n + e.data.length, 0);
  const out = new Uint8Array(8 + ifdSize + valueArea);
  out.set(str("II"), 0); out[2] = 0x2a; out[3] = 0;
  out.set(u32(8), 4);
  let p = 8;
  out.set(u16(entries.length), p); p += 2;
  let valOff = 8 + ifdSize;
  for (const e of entries) {
    out.set(u16(e.tag), p);
    out.set(u16(2), p + 2); // ASCII
    out.set(u32(e.data.length), p + 4);
    out.set(u32(valOff), p + 8);
    valOff += e.data.length;
    p += 12;
  }
  out.set(u32(0), p); p += 4;
  for (const e of entries) { out.set(e.data, p); p += e.data.length; }
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

// --- the three samples ------------------------------------------------------

/** JPEG sample: real scan data + APP11 C2PA + APP1 XMP naming the generator. */
export function buildSampleJpeg(): Uint8Array {
  const xmpSeg = seg(0xe1, str("http://ns.adobe.com/xap/1.0/\0" + XMP_AI));
  const app11 = seg(0xec, jumbfSuperbox());
  return concatBytes([tinyJpegScan().subarray(0, 2), app0Seg(), app11, xmpSeg, tinyJpegScan().subarray(2)]);
}

function app0Seg(): Uint8Array {
  return seg(0xe0, str("JFIF\0" + "\x01\x01\x00" + "\x00\x01" + "\x00\x01" + "\x00\x00"));
}

/** HEIC sample: ftyp + meta (hvc1 + Exif items, iloc → mdat) + mdat carrying the EXIF. */
export function buildSampleHeic(): Uint8Array {
  const exif = tiffWithSoftware("Stable Diffusion XL 1.0");
  const hvc1Data = new Uint8Array(16); // placeholder tile bytes; the tool reads containers, not pixels

  const ftyp = box("ftyp", str("mif1"), u32(0), str("mif1heic"));
  const hdlr = fullBox("hdlr", 0, 0, [u32(0), str("pict"), u32(0), u32(0), u32(0), str("libmast\0")]);
  const pitm = fullBox("pitm", 0, 0, [u16(1)]);
  const infe1 = fullBox("infe", 2, 0, [u16(1), u16(0), str("hvc1"), str("primary\0")]);
  const infe2 = fullBox("infe", 2, 0, [u16(2), u16(0), str("Exif"), str("Exif\0")]);
  const iinf = fullBox("iinf", 0, 0, [u16(2), infe1, infe2]);
  const iref = fullBox("iref", 0, 0, [box("cdsc", u16(1), u16(1), u16(2))]);
  // iloc v0: offset_size 4, length_size 4, base_offset_size 0
  const ext1 = concatBytes([u32(0), u32(hvc1Data.length)]);
  const ext2 = concatBytes([u32(0), u32(exif.length)]);
  const ilocPayload = concatBytes([new Uint8Array([4, 4, 0]), u16(2),
    concatBytes([u16(1), u16(0), u16(1), ext1]),
    concatBytes([u16(2), u16(0), u16(1), ext2])]);
  const iloc = box("iloc", ilocPayload);

  const metaSize0 = placeholderMetaLen([hdlr, pitm, iinf, iref, iloc], 8 + hvc1Data.length + exif.length);
  const mdatDataStart = ftyp.length + metaSize0 + 8;
  const ext1b = concatBytes([u32(mdatDataStart), u32(hvc1Data.length)]);
  const ext2b = concatBytes([u32(mdatDataStart + hvc1Data.length), u32(exif.length)]);
  const ilocPayloadB = concatBytes([new Uint8Array([4, 4, 0]), u16(2),
    concatBytes([u16(1), u16(0), u16(1), ext1b]),
    concatBytes([u16(2), u16(0), u16(1), ext2b])]);
  const ilocB = box("iloc", ilocPayloadB);
  const meta = box("meta", hdlr, pitm, iinf, iref, ilocB);
  const mdat = box("mdat", hvc1Data, exif);
  return concatBytes([ftyp, meta, mdat]);
}

function placeholderMetaLen(children: Uint8Array[], _mdatLen: number): number {
  return 8 + children.reduce((n, c) => n + c.length, 0);
}

/** MP4 sample: ftyp + moov (mvhd/trak minimal + udta with XMP uuid naming SynthID) + mdat. */
export function buildSampleMp4(): Uint8Array {
  const ftyp = box("ftyp", str("isom"), u32(512), str("isomiso2avc1mp41"));
  const mvhd = fullBox("mvhd", 0, 0, [u32(0), u32(0), u32(0), u32(1000), u32(2000), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0),
    numBytes(36, 0x00010000), numBytes(32, 0), u32(6), u32(0), str("\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0")]);
  const tkhd = fullBox("tkhd", 0, 7, [u32(0), u32(0), u16(1), u32(0), u32(2000), u32(0), u32(0), u32(0), u32(0), numBytes(32, 0x00010000), u32(320), u32(240)]);
  const mdhd = fullBox("mdhd", 0, 0, [u32(0), u32(0), u32(600), u32(1200), u16(0x55c4), str("und\0")]);
  const hdlr = fullBox("hdlr", 0, 0, [u32(0), str("vide"), u32(0), u32(0), u32(0), str("VideoHandler\0")]);
  const stsd = fullBox("stsd", 0, 0, [u32(1), box("avc1", numBytes(6, 0), u16(1), u16(2), str("avc1mp4\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0"), u32(320), u32(240))]);
  const stts = fullBox("stts", 0, 0, [u32(0)]);
  const stsc = fullBox("stsc", 0, 0, [u32(0)]);
  const stsz = fullBox("stsz", 0, 0, [u32(0), u32(4), u32(100), u32(100), u32(100), u32(100)]);
  const stco = fullBox("stco", 0, 0, [u32(1), u32(0)]);
  const stbl = box("stbl", stsd, stts, stsc, stsz, stco);
  const minf = box("minf", box("vmhd", new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0])), box("dinf", fullBox("dref", 0, 0, [u32(1), fullBox("url ", 0, 1, [])])), stbl);
  const mdia = box("mdia", mdhd, hdlr, minf);
  const trak = box("trak", tkhd, mdia);
  // udta: ©xyz placeholder + an XMP uuid box naming SynthID
  const xmpUuid = concatBytes([new Uint8Array([0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac]), str(XMP_VIDEO)]);
  const udta = box("udta", box("uuid", xmpUuid));
  const moov = box("moov", mvhd, trak, udta);
  const mdat = box("mdat", new Uint8Array(24));
  // fix stco to point into mdat
  return concatBytes([ftyp, moov, mdat]);
}
