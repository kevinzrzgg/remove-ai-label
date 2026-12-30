// Remove AI Label — the site's own live-verification script (the functional gate).
// Runs against SHIPSITE_URL (deployed preview or a local dist server) in Chromium and
// in WebKit. Real fixture input first, then the built-in samples, every control both
// ways, downloads opened and checked, phone-width run without WebGPU, overflow and
// console checks on every route. One VERIFY_LIVE line at the end; exit 0 only if all passed.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];
const OUT = ".cache/live-out";
const isLocal = /localhost|127\.0\.0\.1/.test(new URL(BASE).hostname);

const results = { controls: [], downloads: [], realInput: [], overflow: [], consoleErrors: [], failedRequests: [] };
let failed = false;
const fail = (m) => { failed = true; console.error("FAIL: " + m); };
const ctrl = (name, ok, detail) => {
  results.controls.push({ name, ok, detail: String(detail).slice(0, 150) });
  if (!ok) fail(`control ${name}: ${detail}`);
};

// --- fixtures ---------------------------------------------------------------
function fixture() {
  try {
    const mf = process.env.SHIPSITE_FIXTURES;
    if (!mf) return null;
    const m = JSON.parse(fs.readFileSync(mf, "utf8"));
    const a = (m.assignments || []).find((x) => x.tool === "clean-metadata");
    const id = a ? a.fixture : Object.keys(m.fixtures || {})[0];
    const fx = id && (m.fixtures || {})[id];
    if (!fx) return null;
    const p = path.join(process.cwd(), m.dir, fx.file);
    return { id, path: p, mime: fx.mimeType, bytes: fs.statSync(p).size, truth: fx.truth || {} };
  } catch (e) {
    console.error("fixture load failed: " + e.message);
    return null;
  }
}

// --- page helpers -----------------------------------------------------------
const sameOrigin = (u) => u.startsWith("/") || u.startsWith(BASE + "/");
const noise = (u) => /favicon\.ico/.test(u) || /\[Report Only\]|delivered in report-only/i.test(u);

function wire(page) {
  page.on("console", (m) => {
    if (m.type() === "error" && !noise(m.text())) results.consoleErrors.push(m.text().slice(0, 160));
  });
  page.on("requestfailed", (r) => {
    if (sameOrigin(r.url()) && !noise(r.url()) && !isLocal) results.failedRequests.push(`${r.url()} :: ${r.failure()?.errortext || "failed"}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && sameOrigin(res.url()) && !noise(res.url()) && !isLocal) results.failedRequests.push(`${res.status()} ${res.url()}`);
  });
}

const AI_MARKERS = ["Stable Diffusion", "Midjourney", "trainedAlgorithmicMedia", "compositeSynthetic", "c2pa", "jumbf", "contentcredentials", "SynthID", "Veo", "urn:uuid"];
const latin = (buf) => buf.toString("latin1");
const aiHits = (buf) => AI_MARKERS.filter((m) => latin(buf).includes(m));

function typeOf(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "JPEG";
  if (buf[0] === 0x89 && latin(buf.subarray(1, 4)) === "PNG") return "PNG";
  if (latin(buf.subarray(4, 8)) === "ftyp") return `ISOBMFF/${latin(buf.subarray(8, 12)).trim()}`;
  if (latin(buf.subarray(0, 4)) === "RIFF" && latin(buf.subarray(8, 12)) === "WEBP") return "WebP";
  return "unknown";
}

// SOF0/1/2 walk for JPEG dimensions (independent recompute, no library).
function jpegDims(buf) {
  let i = 2;
  while (i + 3 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
    if (m === 0xda) return null;
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { h: (buf[i + 5] << 8) | buf[i + 6], w: (buf[i + 7] << 8) | buf[i + 8] };
    i += 2 + len;
  }
  return null;
}

async function newPage(browser, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  wire(page);
  return { ctx, page };
}

async function choose(page, filePath) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#tool .btn.sec")]);
  await chooser.setFiles(filePath);
  await page.waitForSelector('#tool[data-state="ready"]', { timeout: 30000 });
}

async function run(page, how = "click") {
  const primary = page.locator("#tool [data-tool-primary]");
  if ((await primary.getAttribute("aria-disabled")) !== null) throw new Error("primary not ready (aria-disabled set)");
  if (how === "keyboard") { await primary.focus(); await page.keyboard.press("Enter"); }
  else await primary.click();
  await page.waitForSelector('#tool[data-state="success"]', { timeout: 60000 });
  await page.waitForSelector('[data-tool-report][data-state="done"]', { timeout: 10000 });
}

async function take(page, trigger, name) {
  const [dl] = await Promise.all([page.waitForEvent("download"), trigger()]);
  const file = path.join(OUT, name || dl.suggestedFilename() || "out.bin");
  await dl.saveAs(file);
  return { name: dl.suggestedFilename(), file, bytes: fs.statSync(file).size, buf: fs.readFileSync(file) };
}

const rects = (page) => page.evaluate(() => {
  const pick = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
  return {
    vh: window.innerHeight,
    drop: pick("#tool .drop, #tool .file"),
    primary: pick("#tool [data-tool-primary]"),
    res: pick("#tool .res"),
    take: pick("#tool .res .take"),
  };
});

async function loadAndRun(page, filePath, how) {
  await choose(page, filePath);
  await run(page, how);
}

async function downloadFromTake(page, name) {
  const link = page.locator("#tool .res .take a");
  if ((await link.count()) === 0) return null;
  if ((await link.getAttribute("download")) === null) fail("download link lacks the download attribute");
  return take(page, async () => { await link.focus(); await page.keyboard.press("Enter"); }, name);
}

// One full job on the tool page with a chosen input; returns the downloaded file.
async function fullJob(page, filePath, { how = "click", dlName } = {}) {
  await loadAndRun(page, filePath, how);
  const report = await page.locator("#tool [data-tool-report]").innerText();
  if (!report || report.trim().length < 10) fail("report block empty after run");
  return downloadFromTake(page, dlName);
}

// --- main -------------------------------------------------------------------
async function chromiumRun(browser) {
  const fx = fixture();
  const { ctx, page } = await newPage(browser, { width: 1440, height: 900 });
  fs.mkdirSync(OUT, { recursive: true });

  // -- every route: h1, title, header/footer, internal links
  const seen = new Set();
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 });
    const h1s = await page.locator("h1").count();
    const h1 = h1s === 1 ? (await page.locator("h1").innerText()).trim() : "";
    ctrl(`h1 ${route}`, h1s === 1 && h1.length > 3, h1s === 1 ? h1.slice(0, 60) : `${h1s} h1 elements`);
    const headerOk = await page.locator("header a").first().isVisible();
    const footerEmail = await page.evaluate(() => !!document.querySelector('footer a[href^="mailto:"]'));
    ctrl(`chrome ${route}`, headerOk && footerEmail, `header ${headerOk}, footer email ${footerEmail}`);
    for (const href of await page.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute("href")))) {
      if (href.startsWith("/#") || seen.has(href)) continue;
      seen.add(href);
      const target = href.split("#")[0] || "/";
      if (!ROUTES.includes(target) && target !== "/" && !/^\/(robots\.txt|sitemap\.xml|indexnow-key\.txt|favicon\.ico)$/.test(target))
        fail(`internal link to unknown route on ${route}: ${href}`);
    }
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 1441) results.overflow.push({ route, width: "1440", scrollWidth: sw });
  }

  // -- home: idle first screen
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForSelector('#tool[data-state="idle"]');
  const idle = await rects(page);
  ctrl("first screen idle at 1440x900", !!(idle.drop && idle.primary) && idle.drop.bottom <= idle.vh && idle.primary.bottom <= idle.vh,
    `drop bottom ${idle.drop?.bottom}, primary bottom ${idle.primary?.bottom}, vh ${idle.vh}`);

  // -- real fixture first
  if (fx) {
    const t0 = Date.now();
    let dl = null;
    try {
      dl = await fullJob(page, fx.path, { dlName: "fixture-output.jpg" });
    } catch (e) {
      ctrl("real input run", false, e.message);
    }
    const seconds = Math.round((Date.now() - t0) / 1000);
    if (dl) {
      const inBuf = fs.readFileSync(fx.path);
      const outType = typeOf(dl.buf);
      const dimsIn = jpegDims(inBuf), dimsOut = jpegDims(dl.buf);
      let ok = outType === "JPEG" && dl.bytes > 0 && dl.bytes <= fx.bytes;
      let detail = `${outType} ${(dl.bytes / 1e6).toFixed(1)}MB <= input ${(fx.bytes / 1e6).toFixed(1)}MB`;
      if (!dimsIn || !dimsOut || dimsIn.w !== dimsOut.w || dimsIn.h !== dimsOut.h) { ok = false; detail += `, dims in ${JSON.stringify(dimsIn)} vs out ${JSON.stringify(dimsOut)}`; }
      else detail += `, dims ${dimsOut.w}x${dimsOut.h} kept`;
      if (fx.truth && fx.truth.width && (dimsOut?.w !== fx.truth.width || dimsOut?.h !== fx.truth.height)) { ok = false; detail += `, truth wants ${fx.truth.width}x${fx.truth.height}`; }
      // The strong AI-label markers must be gone; "urn:uuid" alone can be an ordinary
      // EXIF GUID in a camera photo, so it is reported, not failed, on the real fixture.
      const hits = aiHits(dl.buf).filter((h) => h !== "urn:uuid");
      const weak = aiHits(dl.buf).filter((h) => h === "urn:uuid");
      if (hits.length) { ok = false; detail += `, AI markers left: ${hits.join(",")}`; }
      else if (weak.length) detail += `, ${weak.join(",")} tolerated (ordinary EXIF GUID)`;
      ctrl("real input result", ok, detail);
      results.downloads.push({ name: "fixture cleaned jpeg", ok, type: outType, bytes: dl.bytes });
      results.realInput.push({ tool: "clean-metadata", fixtures: [fx.id], ok, finished: true, seconds, detail });
    } else {
      results.realInput.push({ tool: "clean-metadata", fixtures: [fx.id], ok: false, finished: false, seconds, detail: "no download" });
    }
    const after = await rects(page);
    ctrl("first screen holds result at 1440x900",
      after.res && after.take && after.res.bottom <= after.vh + 2 && after.take.bottom <= after.vh + 2,
      `res bottom ${after.res?.bottom}, take bottom ${after.take?.bottom}, vh ${after.vh}`);
  }

  // -- three built-in samples, one-click load; the mp4 run via keyboard
  const sampleChecks = [
    ["jpeg", (b) => typeOf(b) === "JPEG" && aiHits(b).length === 0 && latin(b).includes("JFIF")],
    ["heic", (b) => latin(b.subarray(4, 8)) === "ftyp" && ["heic", "heix", "mif1", "msf1"].includes(latin(b.subarray(8, 12)).trim()) && aiHits(b).length === 0],
    ["mp4", (b) => latin(b.subarray(4, 8)) === "ftyp" && aiHits(b).length === 0],
  ];
  for (const [key, check] of sampleChecks) {
    const how = key === "mp4" ? "keyboard" : "click";
    const prevHref = await page.evaluate(() => document.querySelector("#tool .res .take a")?.href || "");
    try {
      if (how === "keyboard") { await page.locator(`#tool .samples button[data-sample="${key}"]`).focus(); await page.keyboard.press("Enter"); }
      else await page.locator(`#tool .samples button[data-sample="${key}"]`).click();
      await page.waitForFunction((prev) => {
        const s = document.querySelector("#tool");
        const a = document.querySelector("#tool .res .take a");
        return s && s.dataset.state === "success" && a && a.href !== prev;
      }, prevHref, { timeout: 60000 });
      let dl = null;
      dl = await downloadFromTake(page, `sample-${key}.out`);
      if (dl) {
        const ok = check(dl.buf) && dl.bytes > 0;
        ctrl(`sample ${key} cleaned`, ok, `${typeOf(dl.buf)} ${dl.bytes}B, AI markers: ${aiHits(dl.buf).join(",") || "none"}`);
        results.downloads.push({ name: `sample ${key}`, ok, type: typeOf(dl.buf), bytes: dl.bytes });
      }
      if (how === "keyboard") ctrl("run via keyboard (Enter on primary)", true, "mp4 sample ran from keyboard activation");
    } catch (e) { ctrl(`sample ${key}`, false, e.message); }
  }

  // -- remove file control
  await page.locator("#tool .file .rm").click();
  await page.waitForSelector('#tool[data-state="idle"]', { timeout: 10000 });
  ctrl("remove file control", true, "back to idle, drop zone visible");

  // -- unsupported input shows an error by the tool, file kept for retry
  const badFile = path.join(OUT, "not-a-photo.txt");
  fs.writeFileSync(badFile, "this is not a photo\n");
  await page.setInputFiles('#tool input[data-tool-input="source"]', badFile);
  await page.waitForSelector('#tool[data-state="error"]', { timeout: 15000 });
  const errText = (await page.locator("#tool [data-tool-error]").innerText()).trim();
  ctrl("unsupported file error", errText.length > 10, errText.slice(0, 90));
  await page.locator("#tool .file .rm").click();
  await page.waitForSelector('#tool[data-state="idle"]', { timeout: 10000 });

  // -- pricing: per-card Monthly/Yearly toggles, default monthly, paid CTAs live
  await page.goto(BASE + "/pricing/", { waitUntil: "load" });
  const checkoutHooks = await page.evaluate(() => document.querySelectorAll("[data-shipsite-checkout]").length);
  ctrl("paid plan checkout controls present", checkoutHooks >= 5, `${checkoutHooks} checkout hooks (pro/studio monthly+yearly, pack)`);
  await page.locator(".toggle-btn").first().click(); // Pro monthly (default)
  const monthly = await page.evaluate(() => document.body.innerText);
  await page.locator(".toggle-btn").first().locator("xpath=../button").nth(1).click(); // Pro yearly
  const yearly = await page.evaluate(() => document.body.innerText);
  const monthlyOk = monthly.includes("$7") && monthly.includes("$14") && monthly.includes("$5") && monthly.includes("first month");
  const yearlyOk = yearly.includes("$70") && yearly.includes("$140") && yearly.includes("$5.83") && yearly.includes("$11.67");
  ctrl("pricing monthly view", monthlyOk, "needs $7/$14/$5 + first-month intro");
  ctrl("pricing yearly view", yearlyOk, "needs $70/$140 + $5.83/$11.67 per-month equivalents");
  const noComingSoon = await page.evaluate(() => !document.body.innerText.includes("Coming soon"));
  ctrl("no stale Coming soon on pricing", noComingSoon, "four live tiers");

  // -- contact form stores a message (deployed Worker only)
  if (!isLocal) {
    await page.goto(BASE + "/contact/", { waitUntil: "load" });
    await page.fill('[data-shipsite-contact] textarea[name="message"]', "verify-live functional check " + new Date().toISOString());
    await page.fill('[data-shipsite-contact] input[name="email"]', "verify-live@example.com");
    await page.locator('[data-shipsite-contact] button[type="submit"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-shipsite-status]');
      return el && el.textContent && el.textContent.trim().length > 0;
    }, { timeout: 20000 });
    const status = (await page.locator('[data-shipsite-status]').innerText()).trim();
    ctrl("contact form stores message", /stored|received|sent|thank/i.test(status), status.slice(0, 90));
  }

  // -- phone context: core job without WebGPU, first screen, overflow on every route
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const ppage = await pctx.newPage();
  wire(ppage);
  await ppage.addInitScript(() => { delete Navigator.prototype.gpu; });
  await ppage.goto(BASE + "/", { waitUntil: "load" });
  await ppage.waitForSelector('#tool[data-state="idle"]');
  const phoneIdle = await rects(ppage);
  ctrl("phone first screen shows tool", !!(phoneIdle.drop && phoneIdle.primary) && phoneIdle.drop.bottom <= phoneIdle.vh && phoneIdle.primary.bottom <= phoneIdle.vh,
    `drop bottom ${phoneIdle.drop?.bottom}, vh ${phoneIdle.vh}`);
  const phoneInput = fx ? fx.path : path.join(OUT, "sample-phone.jpg");
  if (!fx) {
    // rebuild the jpeg sample via the UI, then reload it as the phone's input is not needed — use sample button instead
    await ppage.locator('#tool .samples button[data-sample="jpeg"]').click();
  } else {
    const t0 = Date.now();
    const [chooser] = await Promise.all([ppage.waitForEvent("filechooser"), ppage.click("#tool .btn.sec")]);
    await chooser.setFiles(phoneInput);
    await ppage.waitForSelector('#tool[data-state="ready"]', { timeout: 30000 });
    const r = await rects(ppage);
    ctrl("phone ready state on first screen", r.primary.bottom <= r.vh + 2 && (r.res ? r.res.top <= r.vh : true),
      `primary bottom ${r.primary.bottom}, res top ${r.res?.top}, vh ${r.vh}`);
    await run(ppage, "click");
    const pdl = await downloadFromTake(ppage, "phone-output.jpg");
    const okPhone = pdl && typeOf(pdl.buf) === "JPEG" && aiHits(pdl.buf).length === 0;
    ctrl("phone core job + download", !!okPhone, pdl ? `${typeOf(pdl.buf)} ${pdl.bytes}B in ${Math.round((Date.now() - t0) / 1000)}s` : "no download");
    results.realInput.push({ tool: "clean-metadata (phone, no WebGPU)", fixtures: fx ? [fx.id] : [], ok: !!okPhone, finished: true, seconds: Math.round((Date.now() - t0) / 1000), detail: "390x844 mobile context" });
    results.downloads.push({ name: "phone cleaned jpeg", ok: !!okPhone, type: pdl ? typeOf(pdl.buf) : "none", bytes: pdl ? pdl.bytes : 0 });
  }
  for (const route of ROUTES) {
    await ppage.goto(BASE + route, { waitUntil: "load", timeout: 30000 });
    const sw = await ppage.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 391) results.overflow.push({ route, width: "390", scrollWidth: sw });
  }
  await pctx.close();
  await ctx.close();
}

async function webkitRun(browser) {
  const fx = fixture();
  const { ctx, page } = await newPage(browser, { width: 1440, height: 900 });
  fs.mkdirSync(OUT, { recursive: true });
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForSelector('#tool[data-state="idle"]');
  let dl = null;
  try {
    if (fx) dl = await fullJob(page, fx.path, { dlName: "webkit-fixture.jpg" });
    else {
      await page.locator('#tool .samples button[data-sample="jpeg"]').click();
      await page.waitForSelector('#tool[data-state="success"]', { timeout: 60000 });
      dl = await downloadFromTake(page, "webkit-sample.jpg");
    }
  } catch (e) { ctrl("webkit core job", false, e.message); }
  if (dl) {
    const ok = typeOf(dl.buf) === "JPEG" && aiHits(dl.buf).length === 0 && dl.bytes > 0;
    ctrl("webkit core job + download", ok, `${typeOf(dl.buf)} ${dl.bytes}B, markers: ${aiHits(dl.buf).join(",") || "none"}`);
    results.downloads.push({ name: "webkit cleaned jpeg", ok, type: typeOf(dl.buf), bytes: dl.bytes });
  }
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 });
    const h1 = await page.locator("h1").count();
    if (h1 !== 1) fail(`webkit ${route}: ${h1} h1 elements`);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 1441) results.overflow.push({ route, width: "1440", scrollWidth: sw });
  }
  await ctx.close();
}

// --- entry ------------------------------------------------------------------
const browserType = BROWSER === "webkit" ? webkit : chromium;
const browser = await browserType.launch();
try {
  if (BROWSER === "webkit") await webkitRun(browser);
  else await chromiumRun(browser);
} finally {
  await browser.close();
}
for (const o of results.overflow) fail(`overflow at ${o.width}: ${o.route} scrollWidth ${o.scrollWidth}`);
results.overflow = results.overflow.map((o) => `${o.route}@${o.width}:${o.scrollWidth}px`);

const passed = !failed && results.consoleErrors.length === 0 && results.failedRequests.length === 0 && results.overflow.length === 0;
console.log("VERIFY_LIVE " + JSON.stringify({
  controls: results.controls,
  downloads: results.downloads,
  realInput: results.realInput,
  overflow: results.overflow,
  consoleErrors: results.consoleErrors.slice(0, 10),
  failedRequests: results.failedRequests.slice(0, 10),
}));
process.exit(passed ? 0 : 1);
