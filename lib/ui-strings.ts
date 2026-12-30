// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // ---- the chrome -------------------------------------------------------
  skipToContent: "Skip to content",
  menu: "Menu",
  menuClose: "Close menu",
  navAria: "Main navigation",
  navMoreLabel: "More",
  brandHomeAria: "Remove AI Label — home",
  contactEmailLabel: "Write to us",
  contactEmailValue: "hello@remove-ai-label.space",
  emailPrefer: "Prefer email? Write to",
  faqTitle: "Frequently asked questions",
  formNameOptional: "optional",
  formMessageRequired: "Write your message first.",
  formRateLimited: "The form allows five messages an hour. Please write to hello@remove-ai-label.space instead.",
  rightsLine: "© {year} Remove AI Label. All rights reserved.",

  // ---- the pricing page ----------------------------------------------------
  pricingMonthly: "Monthly",
  pricingYearly: "Yearly",
  planRecommended: "Recommended",
  planProCta: "Get Pro",
  planProAnnualCta: "Get Pro yearly",
  planStudioCta: "Get Studio",
  planStudioAnnualCta: "Get Studio yearly",
  planPackCta: "Buy 100 files",
  planFreeCta: "Start free",
  planBillingToggle: "Billing period",
  planPerMonth: "a month",
  planOnce: "once",
  planIntroTag: "First-month offer",
  planIntroPro: "$2 for your first month, new customers only, then $7 a month. Cancel anytime.",
  planProYearly: "$5.83 a month, save 17%",
  planProYearlyTerms: "Billed $70 yearly",
  planStudioYearly: "$11.67 a month, save 17%",
  planStudioYearlyTerms: "Billed $140 yearly",
  planBackToTool: "Clean a file free",

  // ---- the tool: giving it a file ---------------------------------------
  toolLabel: "AI label remover",
  dropHead: "Drop a photo or video. Nothing is uploaded.",
  dropSub: "JPG, PNG, WebP, HEIC, MP4 or MOV · up to 50 MB free.",
  chooseFile: "Choose file",
  chooseFileFirst: "Choose a file first",
  removeNow: "Remove AI label now",
  removeFile: "Remove file",
  changeFile: "Choose a different file",
  fileLoaded: "Ready to clean:",
  nothingToRemove: "Nothing to remove",

  // ---- the tool: working -------------------------------------------------
  progressLabel: "Cleaning progress",
  stageRead: "Read",
  stageClean: "Clean",
  stageRescan: "Re-scan",
  stageDone: "Done",
  stageReadDetail: "Reading the file's metadata",
  stageCleanDetail: "Removing AI, provenance and edited-here fields",
  stageRescanDetail: "Scanning the clean copy for anything left",
  stageDoneDetail: "Finished — pixels untouched",

  // ---- the tool: the receipt --------------------------------------------
  reportTitle: "Cleaning receipt",
  beforeCount: "{n} AI fields",
  platformMayRelabel: "A platform may still label the file by its own checks.",
  beforeCol: "Before",
  afterCol: "After",
  rescanLine: "Re-scan: {n} AI fields left",
  pixelsUnchanged: "Pixels unchanged",
  download: "Download clean file",
  downloadMeta: "{format} · {size}",
  removedCount: "{n} fields removed",
  keptLine: "Kept: {fields}",
  notRemovedTitle: "Not removed",
  warnSynthid: "SynthID — an invisible watermark inside the pixels. Metadata cleaning cannot reach it.",
  warnVisibleWatermark: "A visible watermark is part of the picture itself and stays.",
  fixedPixelNote: "Cleaning rewrites metadata only: the picture and its colours are byte-for-byte the same, and an invisible watermark like SynthID or a visible label stays.",
  wholeSetHint: "Cleaning a whole set of files needs a paid plan.",
  wholeSetLink: "Clean a whole set",
  samplesTitle: "No file handy? Run a sample:",
  sampleJpeg: "a JPEG with a C2PA label",
  sampleHeic: "an iPhone HEIC",
  sampleMp4: "an AI-labelled MP4",
  samplesNote: "The samples are small synthetic files, built in this tab.",

  // ---- the tool: errors ---------------------------------------------------
  errUnsupported: "This file type is not supported. Drop a JPG, PNG, WebP, HEIC, MP4 or MOV.",
  errUnsupportedShort: "Not supported",
  errTooLarge: "This file is over the free tool's 50 MB limit. Smaller files clean the same way.",
  errTooLargeShort: "Too large",
  errCorrupt: "This file could not be read as a {label}, so it was left untouched. Try the original file.",
  errCorruptShort: "Could not read",
  errGeneric: "Something went wrong while cleaning. Your file is untouched — you can try again.",
  errGenericShort: "Try again",

  // ---- the receipt's field names -----------------------------------------
  fieldC2pa: "C2PA manifest (JUMBF)",
  fieldXmp: "XMP metadata",
  fieldXmpAi: "XMP AI history",
  fieldExifSoftware: "EXIF Software",
  fieldExifSoftwareDetail: "{value}",
  fieldExifDesc: "EXIF description",
  fieldPngText: "PNG text: {keyword}",
  fieldPngExif: "PNG EXIF block",
  fieldWebpExif: "WebP EXIF block",
  fieldWebpXmp: "WebP XMP block",
  fieldHeicExif: "HEIC EXIF item",
  fieldHeicXmp: "HEIC XMP item",
  fieldHeicC2pa: "HEIC C2PA manifest item",
  fieldMp4Xmp: "Video XMP (uuid box)",
  fieldMp4Udta: "Video metadata (udta)",
  fieldMp4Meta: "Video metadata (meta)",
  keptExif: "camera EXIF (make, model, dates)",
  keptMeta: "camera metadata (location, dates)",

  // ---- the contact form ---------------------------------------------------
  formName: "Your name",
  formEmail: "Your email",
  formMessage: "Your message",
  formSend: "Send message",
  formSending: "Sending…",
  formStored: "Thanks — your message reached us and we'll reply by email.",
  formError: "The message could not be sent. Please try again in a moment.",
  formEmailRequired: "Add your email so we can reply.",

  // ---- pricing: plans are not buyable in this first release ---------------
  planSoon: "Plans open for purchase soon. Until then the tool stays free, with no sign-up and no card.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
