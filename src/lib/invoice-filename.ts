// ─────────────────────────────────────────────────────────────
// ساخت نام فایل PDF فاکتور — به‌صورت خودکار از اطلاعات خود فاکتور
// الگو: «نام مشتری - نوع ورق (ضخامت) - (تاریخ فاکتور).pdf»
// مثال: «رضایی - ورق سیاه (8mm) - (1405.08.13).pdf»
// اگر فاکتور تصویر ضمیمه داشته باشد (هر نوع خروجی): «... - با عکس.pdf»
// مثال: «رضایی - ورق سیاه (8mm) - (1405.08.13) - با عکس.pdf»
// چند نوع ورق/ضخامت هم در نام مشخص می‌شود، مثل:
// «ورق سیاه (3 و 8mm)» یا «ورق سیاه (8mm) و ورق استیل (2mm)»
// ارقام ضخامت و تاریخ لاتین است تا در نمایشگر فایل موبایل/تلگرام
// ترتیب اجزای نام به‌هم نریزد (تجربهٔ نسخه‌های ۱٫۱٫۱۶ و ۱٫۱٫۱۷)
// ─────────────────────────────────────────────────────────────

import { toEnDigits } from "@/lib/persian";
import type { InvoiceItem } from "@/lib/pricing";

/** پاک‌سازی یک قطعهٔ نام فایل: حذف نویسه‌های ممنوع و فشرده‌سازی فاصله‌ها */
function cleanSegment(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[/\\:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .trim();
}

/** ضخامت به شکل لاتین تمیز — «8» یا «1.25»؛ نامعتبر/صفر → خالی */
function cleanThickness(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  // جداکنندهٔ اعشار فارسی (٫) و عربی هم به نقطهٔ لاتین تبدیل می‌شود
  const s = toEnDigits(String(raw))
    .replace(/[\u066b\u060c]/g, ".")
    .trim();
  if (!s) return "";
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return "";
  return String(n);
}

/** تاریخ شمسی «۱۴۰۵/۰۸/۰۶» → «1405.08.13» (ارقام لاتین)؛ نامعتبر → خالی */
function fileDate(jalali: string | undefined): string {
  if (!jalali) return "";
  const en = toEnDigits(String(jalali)).trim();
  const m = en.match(/(\d{3,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
  if (!m) return "";
  const pad = (s: string) => s.padStart(2, "0");
  return `${m[1]}.${pad(m[2])}.${pad(m[3])}`;
}

/** جمع‌آوری جفت‌های (نوع ورق، ضخامت) از ردیف‌های فاکتور + مقادیر فرم به‌عنوان پشتیبان */
function sheetGroups(
  items: Array<Pick<InvoiceItem, "material" | "thickness">> | undefined,
  sheetType: string | undefined,
  thickness: number | string | undefined
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  const add = (materialRaw: unknown, thicknessRaw: unknown) => {
    const material = cleanSegment(String(materialRaw ?? "")).replace(
      /^ورق\s+/,
      ""
    );
    const t = cleanThickness(thicknessRaw);
    if (!material || !t) return;
    const arr = groups.get(material) ?? [];
    if (!arr.includes(t)) arr.push(t);
    groups.set(material, arr);
  };
  for (const it of items ?? []) add(it.material, it.thickness);
  if (groups.size === 0) add(sheetType, thickness);
  // ضخامت‌های هر نوع به‌ترتیب صعودی عددی
  for (const [m, arr] of groups)
    groups.set(m, [...arr].sort((a, b) => parseFloat(a) - parseFloat(b)));
  return groups;
}

/** بخش «نوع ورق (ضخامت)» نام فایل — خالی اگر هیچ اطلاعاتی نباشد */
export function invoiceSheetSpec(
  items: Array<Pick<InvoiceItem, "material" | "thickness">> | undefined,
  sheetType: string | undefined,
  thickness: number | string | undefined
): string {
  const parts: string[] = [];
  for (const [m, ts] of sheetGroups(items, sheetType, thickness)) {
    const t = ts.length > 1 ? `${ts.join(" و ")}mm` : `${ts[0]}mm`;
    parts.push(`ورق ${m} (${t})`);
  }
  return parts.join(" و ");
}

/** پسوند فایل خروجی */
export type InvoiceFileExt = "pdf" | "png" | "jpg";

export interface InvoiceFilenameParams {
  customerName: string;
  invoiceNumber?: string;
  /** ردیف‌های فاکتور — مبنای تشخیص نوع/ضخامت‌ها (حتی چند نوع در یک فاکتور) */
  items?: Array<Pick<InvoiceItem, "material" | "thickness">>;
  /** مقادیر فرم به‌عنوان پشتیبان وقتی ردیف‌ها اطلاعات ورق ندارند */
  sheetType?: string;
  thickness?: number | string;
  /** تاریخ فاکتور به شمسی — مثل «۱۴۰۵/۰۸/۰۶» */
  dateJalali?: string;
  /** فاکتور تصویر ضمیمه دارد؟ → پسوند «با عکس» */
  hasImages?: boolean;
  /** پسوند فایل — پیش‌فرض pdf */
  ext?: InvoiceFileExt;
}

/** نام فایل خروجی فاکتور طبق الگوی ثابت — برای PDF و تصویر (PNG/JPG) */
export function buildInvoiceFilename(p: InvoiceFilenameParams): string {
  const customer = cleanSegment(p.customerName ?? "");
  const number = cleanSegment(p.invoiceNumber ?? "");
  // بدون نام مشتری: هویت فاکتور از شمارهٔ آن می‌آید
  const nameSeg = customer || (number ? `فاکتور ${number}` : "فاکتور");
  const sheetSeg = invoiceSheetSpec(p.items, p.sheetType, p.thickness);
  const date = fileDate(p.dateJalali);
  const dateSeg = date ? `(${date})` : "";
  let name = [nameSeg, sheetSeg, dateSeg]
    .filter((s) => s.length > 0)
    .join(" - ");
  // سقف طول — نام مشتری خیلی بلند نام فایل را غیرعملی نمی‌کند
  if (name.length > 140) name = `${name.slice(0, 140).trim()}`;
  name = cleanSegment(name);
  const suffix = p.hasImages ? " - با عکس" : "";
  return `${name}${suffix}.${p.ext ?? "pdf"}`;
}
