"use client";

// ─────────────────────────────────────────────────────────────
// برگ فاکتور — کامپوننت مستقل و بدون state
// هم در تب فاکتور و هم برای خروجی مجدد از آرشیو (رندر خارج از
// صفحهٔ دید) استفاده می‌شود تا دقیقاً یک ظاهر داشته باشد.
// ─────────────────────────────────────────────────────────────

import type { InvoiceItem } from "@/lib/pricing";
import type { BusinessConfig } from "@/lib/business";
import type { DraftImage } from "@/lib/image-store";
import { faMoney, faNum, moneyToWords } from "@/lib/persian";
import {
  Crosshair,
  Timer,
  Gem,
  Cog,
  FileText,
  CalendarDays,
  Hourglass,
  UserRound,
  ClipboardList,
  MapPin,
  Phone,
  Instagram,
  Globe,
} from "lucide-react";

/** ویژگی‌های نمایش‌داده‌شده در هدر فاکتور */
const FEATURES = [
  { icon: Crosshair, label: "دقت بالا" },
  { icon: Timer, label: "سرعت اجرا" },
  { icon: Gem, label: "کیفیت برش" },
  { icon: Cog, label: "قابل اعتماد" },
] as const;

const NAVY = "#13233a";
const ORANGE = "#f39c1d";

export { NAVY, ORANGE };

interface InvoiceSheetProps {
  /** شناسهٔ DOM برگ — پیش‌فرض invoice-sheet */
  id?: string;
  number: string;
  dateStr: string;
  validStr: string;
  biz: BusinessConfig;
  customerRows: [string, string][];
  items: InvoiceItem[];
  baseTotal: number;
  discount: number;
  vatPct: number;
  vatAmount: number;
  grandTotal: number;
}

export function InvoiceSheet({
  id,
  number,
  dateStr,
  validStr,
  biz,
  customerRows,
  items,
  baseTotal,
  discount,
  vatPct,
  vatAmount,
  grandTotal,
}: InvoiceSheetProps) {
  const metaPills = [
    { icon: FileText, label: "شماره فاکتور:", value: number || "—" },
    { icon: CalendarDays, label: "تاریخ فاکتور:", value: dateStr },
    { icon: Hourglass, label: "مهلت اعتبار:", value: validStr },
  ];

  return (
    <div
      id={id ?? "invoice-sheet"}
      className="print-area @container overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      {/* ── هدر سرمه‌ای با تصویر برش لیزر ──
          ارتفاع هدر محتوامحور است (کمینهٔ ۱۲۸/۱۵۰px) — در عرض‌های باریک
          محتوای هدر کامل می‌ماند و بریده نمی‌شود (رفع باگ «هدر ناقص») */}
      <div className="relative overflow-hidden bg-[#13233a]">
        <img
          src="/images/invoice-hero.png"
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[58%] object-cover"
          style={{ clipPath: "polygon(7% 0, 100% 0, 100% 100%, 0% 100%)" }}
        />
        {/* نوار مورب نارنجی روی لبه برش تصویر */}
        <div
          className="absolute inset-y-0 z-[1] w-3.5 bg-gradient-to-b from-[#f6a21e] to-[#dd7d0b]"
          style={{
            left: "calc(42% + 8px)",
            transform: "skewX(-13.5deg)",
          }}
        />
        {/* عنوان و ویژگی‌ها — سمت چپ (در جریان صفحه تا ارتفاع هدر را تعیین کند؛
            ms-auto در RTL بلوک را به لبهٔ چپ می‌برد) */}
        <div className="relative z-10 ms-auto flex min-h-[128px] w-[42%] flex-col justify-center gap-2.5 p-4 @[40rem]:min-h-[150px] @[40rem]:p-5">
          <div>
            {biz.logo && (
              <img
                src={biz.logo}
                alt=""
                className="mb-2 size-10 rounded-lg bg-white/95 object-contain p-0.5 @[40rem]:size-12"
              />
            )}
            <p className="text-base font-black leading-7 text-[#f6a21e] @[40rem]:text-lg">
              فاکتور خدمات برش لیزر
            </p>
            <p className="text-lg font-black leading-8 text-white @[40rem]:text-2xl">
              {biz.fullName}
            </p>
            {biz.latinCaption && (
              <p
                dir="ltr"
                className="mt-1 text-right text-[8px] font-semibold tracking-[0.3em] text-slate-400 @[40rem]:text-[9px]"
              >
                {biz.latinCaption}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {FEATURES.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="flex items-center gap-1 text-[10px] text-slate-200 @[40rem]:text-[11px]"
              >
                <Icon className="size-3 shrink-0 text-[#f6a21e]" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="p-4 @[40rem]:p-6">
        {/* ── مشخصات مشتری + شماره/تاریخ ── */}
        <div className="grid gap-4 @[40rem]:grid-cols-2">
          {/* مشخصات مشتری (راست) */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span
                className="flex size-7 items-center justify-center rounded-md text-[#f6a21e]"
                style={{ backgroundColor: NAVY }}
              >
                <UserRound className="size-4" />
              </span>
              <h2 className="text-sm font-bold text-[#13233a]">
                مشخصات مشتری
              </h2>
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-200 text-xs @[40rem]:text-[13px]">
              {customerRows.map(([label, value], i) => (
                <div
                  key={label}
                  className={`grid grid-cols-[110px_1fr] @[40rem]:grid-cols-[128px_1fr] ${
                    i > 0 ? "border-t border-slate-200" : ""
                  }`}
                >
                  <span className="flex items-center border-l border-slate-200 bg-slate-100 px-2.5 py-2 font-semibold text-[#13233a]">
                    {label}
                  </span>
                  <span className="px-2.5 py-2 text-slate-700">{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* شماره و تاریخ (چپ) */}
          <div className="flex flex-col justify-center gap-2">
            {metaPills.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-2">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-md text-[#f6a21e]"
                  style={{ backgroundColor: NAVY }}
                >
                  <Icon className="size-4" />
                </span>
                <div className="flex flex-1 items-center justify-between rounded-md bg-slate-100 px-3 py-2 text-xs @[40rem]:text-[13px]">
                  <span className="font-semibold text-[#13233a]">
                    {label}
                  </span>
                  <span
                    className="font-bold tabular-nums text-[#d97706]"
                    suppressHydrationWarning
                  >
                    {value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── جدول خدمات ── */}
        <table className="mt-5 w-full border-collapse overflow-hidden rounded-lg text-[11px] @[40rem]:text-xs">
          <thead>
            <tr className="text-white" style={{ backgroundColor: NAVY }}>
              <th className="border border-[#1e3450] px-1.5 py-2.5 text-right font-semibold">
                ردیف
              </th>
              <th className="border border-[#1e3450] px-2.5 py-2.5 text-right font-semibold">
                شرح خدمات
              </th>
              <th className="border border-[#1e3450] px-1.5 py-2.5 text-right font-semibold">
                جنس ورق
              </th>
              <th className="border border-[#1e3450] px-1.5 py-2.5 text-right font-semibold">
                ضخامت (mm)
              </th>
              <th className="border border-[#1e3450] px-1.5 py-2.5 text-right font-semibold">
                تعداد
              </th>
              <th className="border border-[#1e3450] px-1.5 py-2.5 text-right font-semibold">
                قیمت واحد (ریال)
              </th>
              <th className="border border-[#1e3450] px-2.5 py-2.5 text-right font-semibold">
                مبلغ کل (ریال)
              </th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="border border-slate-200 px-3 py-10 text-center text-slate-400"
                >
                  هنوز موردی برای فاکتور وجود ندارد — به ماشین‌حساب بازگردید و
                  مقادیر را کامل کنید
                </td>
              </tr>
            ) : (
              items.map((it, i) => (
                <tr
                  key={it.row}
                  className={i % 2 === 1 ? "bg-slate-100" : "bg-white"}
                >
                  <td className="border border-slate-200 px-1.5 py-2.5 text-right font-semibold tabular-nums text-[#13233a]">
                    {faNum(it.row)}
                  </td>
                  <td className="border border-slate-200 px-2.5 py-2.5 text-right font-medium text-slate-800">
                    {it.desc}
                  </td>
                  <td className="border border-slate-200 px-1.5 py-2.5 text-right text-slate-600">
                    {it.material ?? "—"}
                  </td>
                  <td className="border border-slate-200 px-1.5 py-2.5 text-right tabular-nums text-slate-600">
                    {it.thickness ? faNum(it.thickness) : "—"}
                  </td>
                  <td className="border border-slate-200 px-1.5 py-2.5 text-right tabular-nums text-slate-700">
                    {faNum(it.qty)} {it.unit}
                  </td>
                  <td className="border border-slate-200 px-1.5 py-2.5 text-right tabular-nums text-slate-700">
                    {faMoney(it.unitPrice)}
                  </td>
                  <td className="border border-slate-200 px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-900">
                    {faMoney(it.amount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* ── خلاصه مالی + توضیحات ── */}
        <div className="mt-5 grid gap-4 @[40rem]:grid-cols-2">
          {/* خلاصه مالی (راست) */}
          <div className="overflow-hidden rounded-lg border border-slate-200 text-xs @[40rem]:text-[13px]">
            <div className="flex items-center justify-between bg-slate-100 px-3 py-2.5">
              <span className="font-semibold text-[#13233a]">جمع کل (ریال)</span>
              <span className="font-bold tabular-nums text-slate-800">
                {faMoney(baseTotal)}
              </span>
            </div>
            {discount > 0 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2.5">
                <span className="font-semibold text-[#13233a]">تخفیف</span>
                <span className="font-bold tabular-nums text-rose-600">
                  {faMoney(discount)}−
                </span>
              </div>
            )}
            {vatPct > 0 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2.5">
                <span className="font-semibold text-[#13233a]">
                  مالیات بر ارزش افزوده ({faNum(vatPct)}٪)
                </span>
                <span className="font-bold tabular-nums text-slate-800">
                  {faMoney(vatAmount)}
                </span>
              </div>
            )}
            <div
              className="flex items-center justify-between px-3 py-3 text-sm"
              style={{ backgroundColor: ORANGE }}
            >
              <span className="font-black text-[#13233a]">
                مبلغ قابل پرداخت (ریال)
              </span>
              <span className="font-black tabular-nums text-[#13233a]">
                {faMoney(grandTotal)}
              </span>
            </div>
            <div className="border-t border-slate-200 px-3 py-1.5 text-[10px] leading-4 text-slate-500">
              به حروف: {grandTotal > 0 ? moneyToWords(grandTotal) : "—"}
            </div>
          </div>

          {/* توضیحات (چپ) — در نبودِ شرط‌ها نمایش داده نمی‌شود */}
          {biz.terms.length > 0 ? (
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex items-center gap-1.5">
                <ClipboardList className="size-4 text-[#f39c1d]" />
                <span className="text-sm font-bold text-[#e07f0e]">
                  توضیحات:
                </span>
              </div>
              <ul className="space-y-1.5 text-[10px] leading-4 text-slate-600 @[40rem]:text-[11px] @[40rem]:leading-5">
                {biz.terms.map((t) => (
                  <li key={t} className="flex items-start gap-1.5">
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#f39c1d]" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div />
          )}
        </div>

        {/* ── امضاها ── */}
        <div className="mt-6 grid grid-cols-2 gap-4">
          {["مهر و امضای فروشنده", "مهر و امضای مشتری"].map((label) => (
            <div
              key={label}
              className="rounded-lg border border-dashed border-slate-300 px-3 pb-7 pt-2 text-center text-[11px] text-slate-500"
            >
              {label}
              <div className="mt-5 border-t border-dashed border-slate-300" />
            </div>
          ))}
        </div>
      </div>

      {/* ── فوتر سرمه‌ای ── */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-[3px] border-[#f39c1d] bg-[#13233a] px-4 py-3 text-[11px] text-slate-200 @[40rem]:px-6 @[40rem]:text-xs">
        {biz.address && (
          <span className="flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0 text-[#f6a21e]" />
            {biz.address}
          </span>
        )}
        {biz.phone && (
          <span className="flex items-center gap-1.5 tabular-nums">
            <Phone className="size-3.5 shrink-0 text-[#f6a21e]" />
            {/* شماره تلفن باید عیناً بدون ممیز و بدون تبدیل نمایش داده شود */}
            <span dir="ltr">{biz.phone}</span>
          </span>
        )}
        {biz.instagram && (
          <span className="flex items-center gap-1.5">
            <Instagram className="size-3.5 shrink-0 text-[#f6a21e]" />
            <span dir="ltr">@{biz.instagram}</span>
          </span>
        )}
        {biz.website && (
          <span className="flex items-center gap-1.5" dir="ltr">
            <Globe className="size-3.5 shrink-0 text-[#f6a21e]" />
            <span>{biz.website}</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** صفحهٔ A4 برای یک تصویر پیوست — فقط در خروجی داخلی چاپ می‌شود */
export function ImagePage({
  img,
  index,
  total,
  number,
  dateStr,
}: {
  img: DraftImage;
  index: number;
  total: number;
  number: string;
  dateStr: string;
}) {
  return (
    <div
      data-image-page
      className="flex h-[1123px] w-[794px] flex-col bg-white"
    >
      <div className="flex items-center justify-between border-b-2 border-[#f39c1d] bg-[#13233a] px-6 py-3 text-white">
        <span className="text-sm font-bold">
          پیوست تصاویر — فاکتور شماره {faNum(number)}
        </span>
        <span className="text-xs text-slate-300 tabular-nums">{dateStr}</span>
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <img
          src={img.dataUrl}
          alt={img.name}
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <div className="px-6 pb-4 text-center text-[11px] text-slate-500 tabular-nums">
        تصویر {faNum(index)} از {faNum(total)} — {img.name}
      </div>
    </div>
  );
}
