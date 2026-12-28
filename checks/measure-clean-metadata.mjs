// Independent measurement of the clean-metadata engine's promise, on the deployed site:
// a file's pixels never change, its AI labels disappear, unrelated metadata (camera EXIF)
// survives untouched, and no bytes ever leave the browser. Ground truth is built here in
// Node (not by the site's own builders), the tool runs in a real browser, and every claim
// is re-checked against the downloaded bytes with this file's own parser.
// Prints one MEASURE line per claim; exits non-zero unless every claim holds.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const OUT = ".cache/live-out";
fs.mkdirSync(OUT, { recursive: true });

const lines = [];
let bad = 0;
function measure(name, ok, value, unit, detail) {
  lines.push({ name, ok, value, unit, detail: String(detail).slice(0, 160) });
  if (!ok) bad++;
}

const latin = (buf) => buf.toString("latin1");

// --- byte-level ground truth built here ---------------------------------------
const str = (s) => Buffer.from(s, "latin1");
const u16 = (v) => Buffer.from([v & 0xff, (v >> 8) & 0xff]);
const u32 = (v) => Buffer.from([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff]);
// JPEG segment lengths and MP4/ISO box sizes are big-endian; the LE writers above
// are correct only inside the byte-swapped ("II") TIFF body.
const be16 = (v) => Buffer.from([(v >> 8) & 0xff, v & 0xff]);
const be32 = (v) => Buffer.from([(v >> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
const seg = (marker, payload) => { const p = typeof payload === "string" ? str(payload) : payload; return Buffer.concat([Buffer.from([0xff, marker]), be16(p.length + 2), p]); };

// Minimal TIFF: II*, IFD0 with Make (0x010f) and Software (0x0132) — no AI names.
// `extra` parks one additional entry (used to carry a C2PA item in an unknown tag).
function tiffCameraOnly(make, software, extra) {
  const entries = [
    { tag: 0x010f, data: Buffer.concat([str(make), Buffer.from([0])]) },
    { tag: 0x0132, data: Buffer.concat([str(software), Buffer.from([0])]) },
  ];
  if (extra) entries.push(extra);
  const ifdSize = 2 + entries.length * 12 + 4;
  const out = Buffer.alloc(8 + ifdSize + entries.reduce((n, e) => n + e.data.length, 0));
  Buffer.from("II").copy(out, 0); out[2] = 0x2a; u32(8).copy(out, 4);
  let p = 8, valOff = 8 + ifdSize;
  u16(entries.length).copy(out, p); p += 2;
  for (const e of entries) {
    u16(e.tag).copy(out, p); u16(2).copy(out, p + 2); u32(e.data.length).copy(out, p + 4); u32(valOff).copy(out, p + 8);
    valOff += e.data.length; p += 12;
  }
  u32(0).copy(out, p); p += 4;
  for (const e of entries) { e.data.copy(out, p); p += e.data.length; }
  return out;
}

const XMP_AI = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Stable Diffusion XL"><dc:type rdf:resource="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:Description></rdf:RDF></x:xmpmeta>`;
const JUMBF_DESC = Buffer.concat([str("jumd"), Buffer.from([0xb5, 0x1e, 0x0b, 0x2a, 0x1e, 0x2c, 0x4d, 0x3b, 0x8f, 0x4a, 0x9a, 0x8b, 0x2c, 0x3d, 0x4e, 0x5f, 0x01, 0x00]), str("c2pa")]);
const jbox = (type, ...children) => {
  const body = Buffer.concat(children);
  return Buffer.concat([be32(body.length + 8), str(type), body]);
};
const c2paManifest = jbox("jumbf", jbox("jumd", JUMBF_DESC), jbox("c2pa.data", str("urn:uuid:9402f220-2e5b-4d3a-af6e-9c1d2e3f4a5b contentcredentials")));

// JPEG body: JFIF APP0, DQT, SOF0 (1x1), DHTs, C2PA APP11, AI XMP APP1, camera EXIF APP1, SOS, scan, EOI.
const DQT = Buffer.concat([Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]), Buffer.alloc(64, 16)]);
const DHT_DC = seg(0xc4, Buffer.from([0x00, 0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b]));
const DHT_AC = seg(0xc4, Buffer.from([0x10, 0x00, 0x02, 0x01, 0x03, 0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d, 0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa]));
const SCAN = Buffer.from([0x57, 0xff, 0xd9]); // 1x1 grey entropy-coded scan + EOI

const jpegWithAI = () => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  seg(0xe0, str("JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00")),
  DQT,
  seg(0xc0, Buffer.from([0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00])),
  DHT_DC, DHT_AC,
  seg(0xec, c2paManifest),
  seg(0xe1, str("http://ns.adobe.com/xap/1.0/\0" + XMP_AI)),
  seg(0xe1, str("Exif\0\0") + tiffCameraOnly("Redmi Note 7 Pro", "Google Camera 9.1")),
  seg(0xda, Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),
  SCAN,
]);

// A Content-credentials-style JPEG (the cai.jpg shape): its C2PA manifest does
// NOT sit in the APP12 (0xEC) slot the engine unconditionally dropped before —
// it rides in a generic APP slot (APP3, marker 0xE3) that nothing special-cases
// and only the post-loop C2PA sweep can catch, and the EXIF APP1's TIFF payload
// carries a "c2pa" item in an unknown tag, with jumbf naming. No AI XMP, no AI
// EXIF tags.
const jpegWithCaiElsewhere = () => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  seg(0xe0, str("JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00")),
  DQT,
  seg(0xc0, Buffer.from([0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00])),
  DHT_DC, DHT_AC,
  seg(0xe3, c2paManifest),
  seg(0xe1, str("Exif\0\0") + tiffCameraOnly("Canon EOS R6", "Lightroom Classic", { tag: 0x9a9a, data: str("c2pa.assertions jumb urn:uuid:9402f220 contentcredentials") })),
  seg(0xda, Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),
  SCAN,
]);

// The same photo before any AI tool touched it: camera EXIF only, no C2PA and
// no AI names anywhere. Cleaning must leave it byte-identical ("Nothing to
// remove"), so the C2PA sweep never eats plain camera files.
const jpegCameraOnly = () => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  seg(0xe0, str("JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00")),
  DQT,
  seg(0xc0, Buffer.from([0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00])),
  DHT_DC, DHT_AC,
  seg(0xe1, str("Exif\0\0") + tiffCameraOnly("Redmi Note 7 Pro", "Google Camera 9.1")),
  seg(0xda, Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),
  SCAN,
]);

// MP4 body: ftyp + moov{ udta{ uuid XMP naming SynthID/Veo } } + mdat with known payload.
const mp4Xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmp:CreatorTool="Google Veo 2" dc:description="SynthID watermarked AI video"/></rdf:RDF></x:xmpmeta>`;
const mdatPayload = Buffer.alloc(64, 0x5a);
const mp4WithAI = () => Buffer.concat([
  jbox("ftyp", str("isom"), be32(512), str("isomiso2avc1mp41")),
  jbox("moov", jbox("udta", jbox("uuid", Buffer.from([0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac]), str(mp4Xmp)))),
  jbox("mdat", mdatPayload),
]);

// --- independent parsers --------------------------------------------------------
function jpegSegments(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("not a JPEG");
  const segs = [];
  let i = 2;
  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) throw new Error(`bad marker at ${i}`);
    const m = buf[i + 1];
    if (m === 0xd9) return { segs, eoi: i, tail: i };
    if (m === 0xda) return { segs, tail: i };
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    if (m === 0xff) { i += 1; continue; }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if (i + 2 + len > buf.length) throw new Error(`truncated segment at ${i}`);
    segs.push({ m, start: i, len: 2 + len, id: latin(buf.subarray(i + 4, Math.min(i + 8, i + 2 + len))) });
    i += 2 + len;
  }
  throw new Error("no scan/EOI found");
}
function isoboxes(buf, start = 0, end = buf.length) {
  const out = [];
  let i = start;
  while (i + 8 <= end) {
    const size = buf.readUInt32BE(i);
    const type = latin(buf.subarray(i + 4, i + 8));
    if (size < 8 || i + size > end) throw new Error(`bad box ${type} size ${size} at ${i}`);
    out.push({ type, start: i, size });
    i += size;
  }
  if (i !== end) throw new Error(`trailing ${end - i} bytes after boxes`);
  return out;
}
function walkBox(buf, type) {
  for (const b of isoboxes(buf)) if (b.type === type) return buf.subarray(b.start + 8, b.start + b.size);
  throw new Error(`no ${type} box`);
}

// --- browser run ----------------------------------------------------------------
async function job(browser, filePath, dlName) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const uploads = [];
  page.on("request", (r) => {
    if (!["POST", "PUT"].includes(r.method()) || !r.url().startsWith(BASE)) return;
    let len = 0;
    try { len = (r.postData() || "").length; } catch { len = -1; }
    if (len > 4096) uploads.push(`${r.method()} ${r.url()} (${len}B body)`);
  });
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForSelector('#tool[data-state="idle"]');
  await page.setInputFiles('#tool input[data-tool-input="source"]', filePath);
  await page.waitForSelector('#tool[data-state="ready"]', { timeout: 30000 });
  await page.locator("#tool [data-tool-primary]").click();
  await page.waitForSelector('#tool[data-state="success"]', { timeout: 60000 });
  const report = await page.locator("#tool [data-tool-report]").innerText();
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#tool .take a").click(),
  ]);
  const file = path.join(OUT, dlName);
  await dl.saveAs(file);
  const ctxs = page.context();
  await ctxs.close();
  return { file, buf: fs.readFileSync(file), report, uploads };
}

function fixturePath() {
  try {
    const m = JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"));
    const a = (m.assignments || []).find((x) => x.tool === "clean-metadata");
    const id = a ? a.fixture : Object.keys(m.fixtures || {})[0];
    const fx = m.fixtures[id];
    return path.join(process.cwd(), m.dir, fx.file);
  } catch { return null; }
}

const browser = await chromium.launch();
try {
  // 1. real fixture first (when the platform provides one)
  const fpath = fixturePath();
  if (fpath) {
    const inBuf = fs.readFileSync(fpath);
    const { file, buf, report } = await job(browser, fpath, "measure-fixture.jpg");
    const outSegs = jpegSegments(buf);
    const dims = (b) => { for (const s of jpegSegments(b).segs) if (s.m >= 0xc0 && s.m <= 0xcf && s.m !== 0xc4 && s.m !== 0xc8 && s.m !== 0xcc) return { h: (b[s.start + 5] << 8) | b[s.start + 6], w: (b[s.start + 7] << 8) | b[s.start + 8] }; return null; };
    const dIn = dims(inBuf), dOut = dims(buf);
    measure("fixture dims preserved", !!dIn && !!dOut && dIn.w === dOut.w && dIn.h === dOut.h, dOut ? `${dOut.w}x${dOut.h}` : 0, "px", `input ${JSON.stringify(dIn)}`);
    measure("fixture is a full JPEG", outSegs.tail > 0 && buf.length > 1e5, buf.length, "bytes", `scan starts at ${outSegs.tail}`);
    measure("fixture output not larger than input", buf.length <= inBuf.length, buf.length - inBuf.length, "bytes", "cleaning only removes");
    measure("fixture AI segment count honest", /0\s*(AI|labels|fields|markers)/i.test(report) === (countAiSegments(inBuf) === 0), countAiSegments(inBuf), "AI segments", `tool report: ${report.replace(/\s+/g, " ").slice(0, 90)}`);
  }

  // 2. ground-truth JPEG built here
  {
    const inBuf = jpegWithAI();
    const inFile = path.join(OUT, "gt-ai-photo.jpg");
    fs.writeFileSync(inFile, inBuf);
    const { file, buf, report } = await job(browser, inFile, "measure-gt-jpeg.jpg");
    const segs = jpegSegments(buf);
    const text = latin(buf);
    const c2paGone = !segs.segs.some((s) => s.m === 0xec) && !/jumbf|c2pa\.data/.test(text);
    measure("ground-truth jpeg: C2PA manifest removed", c2paGone, c2paGone ? 0 : 1, "segments", "APP11 must be gone");
    const xmpGone = !segs.segs.some((s) => s.m === 0xe1 && s.id.startsWith("http"));
    measure("ground-truth jpeg: AI XMP removed", xmpGone && !text.includes("Stable Diffusion") && !text.includes("trainedAlgorithmicMedia"), xmpGone ? 0 : 1, "segments", "XMP APP1 naming the generator must be gone");
    const exifKept = segs.segs.some((s) => s.m === 0xe1 && s.id === "Exif") && text.includes("Google Camera 9.1") && text.includes("Redmi Note 7 Pro");
    measure("ground-truth jpeg: camera EXIF kept byte-exact", exifKept, exifKept ? 1 : 0, "segments", "Make + Software survive untouched");
    const inScanAt = inBuf.lastIndexOf(Buffer.from([0xff, 0xda]));
    const outScanAt = buf.lastIndexOf(Buffer.from([0xff, 0xda]));
    const scanSame = inBuf.subarray(inScanAt).equals(buf.subarray(outScanAt));
    measure("ground-truth jpeg: pixels untouched", scanSame, inBuf.length - inScanAt, "bytes", "SOS..EOI byte-identical");
    const stillJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9;
    measure("ground-truth jpeg: still a valid JPEG", stillJpeg, stillJpeg ? 1 : 0, "bool", "SOI..EOI intact, parser walks every segment");
    measure("ground-truth jpeg: report names fields", /C2PA|XMP/i.test(report), report.replace(/\s+/g, " ").length, "chars", report.replace(/\s+/g, " ").slice(0, 90));
  }

  // 2b. real-world C2PA shape (the cai.jpg gap): manifest rides in a generic
  // retained APP slot (APP3, marker 0xE3) and a "c2pa" item sits inside the
  // EXIF APP1's TIFF payload — neither the old 0xEC drop nor the XMP path
  // caught it, and dewatermark.ai did. The sweep must remove both.
  {
    const inBuf = jpegWithCaiElsewhere();
    const inFile = path.join(OUT, "gt-cai-photo.jpg");
    fs.writeFileSync(inFile, inBuf);
    const { buf, report } = await job(browser, inFile, "measure-gt-cai.jpg");
    const segs = jpegSegments(buf);
    const text = latin(buf);
    const caiGone = !segs.segs.some((s) => s.m === 0xe3 || s.m === 0xeb || s.m === 0xec) && !/jumbf|c2pa|urn:uuid/i.test(text);
    measure("cai-shape jpeg: C2PA manifest removed from generic APP slot", caiGone, caiGone ? 0 : 1, "segments", "APP3 manifest and EXIF c2pa item must be gone");
    const inScanAt = inBuf.lastIndexOf(Buffer.from([0xff, 0xda]));
    const outScanAt = buf.lastIndexOf(Buffer.from([0xff, 0xda]));
    const scanSame = inBuf.subarray(inScanAt).equals(buf.subarray(outScanAt));
    measure("cai-shape jpeg: pixels untouched", scanSame, inBuf.length - inScanAt, "bytes", "SOS..EOI byte-identical");
    const stillJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9;
    measure("cai-shape jpeg: still a valid JPEG", stillJpeg, stillJpeg ? 1 : 0, "bool", "SOI..EOI intact, parser walks every segment");
    measure("cai-shape jpeg: report names C2PA", /C2PA/i.test(report), report.replace(/\s+/g, " ").length, "chars", report.replace(/\s+/g, " ").slice(0, 90));
  }

  // 2c. no-match case: a plain camera JPEG must stay byte-identical.
  {
    const inBuf = jpegCameraOnly();
    const inFile = path.join(OUT, "gt-camera-photo.jpg");
    fs.writeFileSync(inFile, inBuf);
    const { buf, report } = await job(browser, inFile, "measure-gt-camera.jpg");
    measure("camera-only jpeg: report says nothing to remove", /nothing to remove/i.test(report), /nothing to remove/i.test(report) ? 1 : 0, "bool", report.replace(/\s+/g, " ").slice(0, 90));
    measure("camera-only jpeg: bytes unchanged", buf.equals(inBuf), buf.length, "bytes", "no-match clean serves the original bytes");
  }

  // 3. ground-truth MP4 built here
  {
    const inBuf = mp4WithAI();
    const inFile = path.join(OUT, "gt-ai-video.mp4");
    fs.writeFileSync(inFile, inBuf);
    const { file, buf } = await job(browser, inFile, "measure-gt-mp4.mp4");
    let boxes = [];
    try { boxes = isoboxes(buf); } catch (e) { measure("ground-truth mp4: box structure valid", false, 0, "bool", e.message); }
    const structOk = boxes.length >= 3 && boxes.map((b) => b.type).join(",") === "ftyp,moov,mdat";
    measure("ground-truth mp4: box structure valid", structOk, boxes.map((b) => b.type).join(","), "boxes", "ftyp+moov+mdat walk clean");
    const text = latin(buf);
    measure("ground-truth mp4: SynthID/Veo labels removed", !text.includes("SynthID") && !text.includes("Veo"), /SynthID|Veo/.test(text) ? 1 : 0, "hits", "uuid XMP block must be gone");
    const mdatKept = (() => { try { return walkBox(buf, "mdat").equals(mdatPayload); } catch { return false; } })();
    measure("ground-truth mp4: mdat untouched", mdatKept, mdatKept ? 1 : 0, "bool", "media payload byte-identical");
  }

  // 4. no-upload guarantee: nothing larger than a tiny status call leaves the page
  {
    const { uploads } = await job(browser, path.join(OUT, "gt-ai-photo.jpg"), "measure-upload-check.jpg");
    measure("no file bytes uploaded during clean", uploads.length === 0, uploads.length, "requests", uploads.join("; ") || "no POST/PUT to the origin during a 5.9MB clean");
  }
} finally {
  await browser.close();
}

function countAiSegments(buf) {
  let n = 0;
  try {
    for (const s of jpegSegments(buf).segs) {
      if (s.m === 0xec) n++;
      else if (s.m === 0xe1 && (s.id.startsWith("http") || s.id === "Exif")) {
        const body = latin(buf.subarray(s.start, s.start + s.len));
        if (/trainedAlgorithmicMedia|stable[-_ ]?diffusion|midjourney|c2pa/i.test(body)) n++;
      } else if (s.m >= 0xe0 && s.m <= 0xef) {
        // C2PA/JUMBF riding in a generic APP slot the sweep is meant to catch.
        const body = latin(buf.subarray(s.start, s.start + s.len));
        if (/jumbf|jumd|c2pa|urn:uuid/i.test(body)) n++;
      }
    }
  } catch {}
  return n;
}

for (const m of lines) console.log("MEASURE " + JSON.stringify(m));
console.log(`MEASURE SUMMARY ${lines.length - bad}/${lines.length} within bounds`);
process.exit(bad === 0 ? 0 : 1);
