"use client";

// ─────────────────────────────────────────────────────────────
// ساخت PDF فاکتور — برگ فاکتور هم‌پهنای کامل صفحهٔ A4
// برگِ کوتاه‌تر از A4: کل عرض صفحه را می‌گیرد (بدون حاشیهٔ سفید کناری)
// برگِ بلندتر از A4: کوچک نمی‌شود؛ با همان اندازهٔ پیش‌نمایش در
// چند صفحهٔ A4 به‌ترتیب برش می‌خورد و نقاط برش تا حد امکان در
// فاصله‌های سفید بین بخش‌ها می‌افتند تا محتوا وسط بریده نشود.
// صفحهٔ اول: برگ فاکتور؛ صفحات بعدی: پیوست تصاویر (خروجی داخلی)
// ذخیره: پل اندروید (Downloads) یا دانلود مرورگر
// ─────────────────────────────────────────────────────────────

export type PdfSaveResult = "browser" | "android" | "permission" | "failed";

/** اندازهٔ صفحهٔ A4 عمودی — میلی‌متر */
export const PAGE_W_MM = 210;
export const PAGE_H_MM = 297;

/** تلورانس جا شدن در یک صفحه — محتوای تا ۰٫۲٪ بلندتر از A4، یک صفحه کامل حساب می‌شود */
const FIT_EPS = 0.002;
/** اگر سهم صفحهٔ آخر کمتر از این نسبت باشد، محتوا بین همهٔ صفحات بالانس می‌شود */
const MIN_LAST_SHARE = 0.25;
/** پنجرهٔ جست‌وجوی فاصلهٔ سفید قبل از نقطهٔ برش ایده‌آل — نسبت به ارتفاع هر تکه */
const SNAP_LOOKBACK = 0.05;
/** آستانهٔ «نزدیک سفید» — هر سه کانال RGB بالاتر از این */
const WHITE_T = 246;
/** حداقل نسبت پیکسل‌های سفیدِ یک ردیف تا آن ردیف «فاصلهٔ سفید» حساب شود */
const WHITE_ROW_SHARE = 0.92;
/** کمترین ارتفاع مجاز هر تکه پس از جابه‌جایی نقطهٔ برش — پیکسل کانواس */
const MIN_SLICE_PX = 80;
/** بیشترین ردیفِ جست‌وجو در هر پنجرهٔ برش — محدودیت حافظه */
const MAX_WIN_ROWS = 400;

/**
 * مرزهای برش تصویر کانواس (به پیکسل، از صفر تا ارتفاع کامل).
 * تابع خالص و تست‌پذیر: هیچ دسترسی به DOM ندارد.
 * - کوتاه‌تر از A4 → [۰، ارتفاع] (یک صفحه)
 * - بلندتر از A4 → چند تکه با ارتفاع یک صفحهٔ کامل؛ اگر صفحهٔ آخر
 *   خیلی باریک شود، ارتفاع تکه‌ها طوری کم می‌شود که صفحات متوازن بمانند
 */
export function sliceBoundaries(canvasW: number, canvasH: number): number[] {
  if (!(canvasW > 0) || !(canvasH > 0)) return [];
  const pageHpx = (canvasW * PAGE_H_MM) / PAGE_W_MM;
  // در یک صفحه جا می‌شود؟ (با تلورانس جزئی برای نودهای دقیقاً هم‌اندازهٔ A4)
  if (canvasH <= pageHpx * (1 + FIT_EPS)) return [0, canvasH];
  const n = Math.ceil(canvasH / pageHpx);
  const lastShare = (canvasH - (n - 1) * pageHpx) / pageHpx;
  const step =
    lastShare < MIN_LAST_SHARE
      ? Math.ceil(canvasH / n) // بالانس — هر تکه کوتاه‌تر از یک صفحهٔ کامل
      : Math.round(pageHpx); // صفحات کامل + صفحهٔ آخر با باقیمانده
  const bounds: number[] = [];
  for (let k = 0; k < n; k++) bounds.push(k * step);
  bounds.push(canvasH);
  return bounds;
}

/** نسبت پیکسل‌های نزدیک‌سفید هر ردیف تصویر — برای یافتن جای برش تمیز */
function whitenessRows(
  ctx: CanvasRenderingContext2D,
  w: number,
  from: number,
  to: number
): number[] {
  const rows: number[] = [];
  const height = to - from + 1;
  if (height <= 0 || from < 0 || to >= ctx.canvas.height) return rows;
  try {
    const img = ctx.getImageData(0, from, w, height);
    const data = img.data;
    const colStep = Math.max(1, Math.floor(w / 80));
    for (let r = 0; r < height; r++) {
      let white = 0;
      let total = 0;
      const rowStart = r * w;
      for (let x = 0; x < w; x += colStep) {
        const i = (rowStart + x) * 4;
        total++;
        if (
          data[i] >= WHITE_T &&
          data[i + 1] >= WHITE_T &&
          data[i + 2] >= WHITE_T
        ) {
          white++;
        }
      }
      rows.push(total > 0 ? white / total : 1);
    }
  } catch {
    // کانواس آلوده (cross-origin) — برش ایده‌آل بدون جابه‌جایی
  }
  return rows;
}

/**
 * جابه‌جایی نقاط برش به نزدیک‌ترین فاصلهٔ سفید قبل از نقطهٔ ایده‌آل —
 * تا جدول‌ها و متن‌ها وسط بریده نشوند. هر مرز جدید باید داخل ظرفیت
 * یک صفحهٔ A4 بماند (برش فقط به عقب/بالا جابه‌جا می‌شود).
 */
function snapBoundaries(canvas: HTMLCanvasElement, bounds: number[]): number[] {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || bounds.length <= 2) return bounds;
  const w = canvas.width;
  const pageHpx = (w * PAGE_H_MM) / PAGE_W_MM;
  const maxSeg = Math.floor(pageHpx); // سقف ارتفاع هر تکه — ظرفیت صفحه
  const out = [...bounds];
  for (let i = 1; i < out.length - 1; i++) {
    const ideal = out[i];
    const prev = out[i - 1];
    const win = Math.min(
      MAX_WIN_ROWS,
      Math.max(MIN_SLICE_PX, Math.round(SNAP_LOOKBACK * (ideal - prev)))
    );
    const hi = Math.min(ideal, prev + maxSeg); // سقف مجاز مرز — ظرفیت صفحه
    const lo = Math.max(prev + MIN_SLICE_PX, hi - win);
    if (lo > hi) continue;
    const rows = whitenessRows(ctx, w, lo, hi);
    // از پایین به بالا: نزدیک‌ترین فاصلهٔ سفید به نقطهٔ ایده‌آل
    let picked = -1;
    for (let r = rows.length - 1; r >= 0; r--) {
      if (rows[r] >= WHITE_ROW_SHARE) {
        picked = lo + r;
        break;
      }
    }
    if (
      picked > 0 &&
      picked - prev >= MIN_SLICE_PX &&
      out[i + 1] - picked >= MIN_SLICE_PX
    ) {
      out[i] = picked;
    }
  }
  // تضمین صعودی بودن مرزها
  for (let i = 1; i < out.length; i++) {
    if (out[i] <= out[i - 1]) return bounds;
  }
  return out;
}

/** برش یک تکه از کانواس و تبدیل به PNG */
function sliceToPng(
  canvas: HTMLCanvasElement,
  top: number,
  height: number
): string {
  const w = canvas.width;
  const part = document.createElement("canvas");
  part.width = w;
  part.height = height;
  const pctx = part.getContext("2d");
  if (pctx) {
    pctx.fillStyle = "#ffffff";
    pctx.fillRect(0, 0, w, height);
    pctx.drawImage(canvas, 0, top, w, height, 0, 0, w, height);
  }
  return part.toDataURL("image/png");
}

/** ساخت PDF از یک یا چند نود DOM — هر نود می‌تواند چند صفحهٔ A4 شود */
export async function nodesToPdf(
  nodes: HTMLElement[]
): Promise<{ blob: Blob; dataUrl: string }> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([
    import("html-to-image"),
    import("jspdf"),
  ]);
  if (document.fonts?.ready) await document.fonts.ready;
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  let first = true;
  for (const node of nodes) {
    const canvas = await toCanvas(node, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      style: { boxShadow: "none" },
    });
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 0 || h <= 0) continue;
    let boundaries = sliceBoundaries(w, h);
    if (boundaries.length > 2) boundaries = snapBoundaries(canvas, boundaries);
    const mmPerPx = PAGE_W_MM / w;
    for (let s = 0; s < boundaries.length - 1; s++) {
      const top = boundaries[s];
      const segH = boundaries[s + 1] - top;
      if (segH <= 0) continue;
      if (!first) pdf.addPage();
      first = false;
      pdf.addImage(
        sliceToPng(canvas, top, segH),
        "PNG",
        0,
        0,
        PAGE_W_MM,
        Math.min(segH * mmPerPx, PAGE_H_MM),
        undefined,
        "FAST"
      );
    }
  }
  return { blob: pdf.output("blob"), dataUrl: pdf.output("datauristring") };
}

/** ذخیرهٔ PDF — در اپ اندروید از طریق پل، در بقیه با دانلود مرورگر */
export function savePdfFile(
  blob: Blob,
  dataUrl: string,
  filename: string
): PdfSaveResult {
  const bridge = (
    window as unknown as {
      AndroidBridge?: { savePdf?: (b64: string, name: string) => string };
    }
  ).AndroidBridge;
  if (bridge?.savePdf) {
    try {
      const base64 = dataUrl.split("base64,")[1] ?? "";
      const res = bridge.savePdf(base64, filename);
      if (res === "ok") return "android";
      if (res === "permission") return "permission";
      return "failed";
    } catch {
      return "failed";
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "browser";
  } catch {
    return "failed";
  }
}
