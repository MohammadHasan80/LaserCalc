"use client";

// ─────────────────────────────────────────────────────────────
// خروجی مجدد فاکتور ذخیره‌شده از آرشیو — رندر خارج از دید
// فاکتور از رکورد ذخیره‌شده بازسازی می‌شود (بدون دست زدن به فرم)
// و PDF مشتری یا داخلی (با تصاویر) ساخته می‌شود.
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { InvoiceSheet, ImagePage } from "@/components/app/invoice-sheet";
import { nodesToPdf, savePdfFile, type PdfSaveResult } from "@/lib/invoice-pdf";
import { buildInvoiceFilename } from "@/lib/invoice-filename";
import { DEFAULT_BUSINESS, type BusinessConfig } from "@/lib/business";
import { todayJalali } from "@/lib/persian";
import type { SavedInvoice } from "@/lib/invoice-store";
import { getInvoiceImages, type DraftImage } from "@/lib/image-store";

export type ExportMode = "customer" | "internal";

export interface ExportJob {
  inv: SavedInvoice;
  mode: ExportMode;
}

interface Props {
  job: ExportJob | null;
  business: BusinessConfig;
  onDone: () => void;
}

/** خلاصهٔ مالی از رکورد ذخیره‌شده — بدون محاسبهٔ مجدد با نرخ‌های فعلی */
function savedTotals(inv: SavedInvoice) {
  const baseTotal = inv.items.reduce(
    (s, it) => s + (typeof it.amount === "number" ? it.amount : Number(it.amount) || 0),
    0
  );
  const discount = Number(inv.input.discountAmount) || 0;
  const vatPct = Number(inv.input.vatPercent) || 0;
  // total ذخیره‌شده = پایه − تخفیف + مالیات؛ مالیات از همین رابطه بازسازی می‌شود
  const net = Math.max(0, baseTotal - discount);
  const vatAmount = Math.max(0, Math.round(inv.total) - net);
  return { baseTotal, discount, vatPct, vatAmount, grandTotal: Math.round(inv.total) };
}

export function SavedInvoiceExport({ job, business, onDone }: Props) {
  const { toast } = useToast();
  const [imgs, setImgs] = useState<DraftImage[]>([]);
  const [phase, setPhase] = useState<"idle" | "ready">("idle");

  // بارگذاری تصاویر فاکتور از IndexedDB هنگام رسیدن job داخلی
  useEffect(() => {
    let alive = true;
    if (!job) {
      setImgs([]);
      setPhase("idle");
      return;
    }
    (async () => {
      const list = await getInvoiceImages(job.inv.id);
      if (!alive) return;
      setImgs(
        list.map(({ invoiceId: _invoiceId, ...d }) => d)
      );
      setPhase("ready");
    })();
    return () => {
      alive = false;
    };
  }, [job]);

  // ساخت PDF بعد از رندر نودهای خارج از دید
  useEffect(() => {
    if (!job || phase !== "ready") return;
    let alive = true;
    (async () => {
      const inv = job.inv;
      const sheet = document.getElementById("saved-export-sheet");
      const pagesHost = document.getElementById("saved-export-images");
      // نام فایل خودکار از اطلاعات فاکتور ذخیره‌شده — یکسان با فرم جاری؛
      // «با عکس» بر اساس متادیتای تصاویر ثبت‌شده (هر دو نوع خروجی)
      const filename = buildInvoiceFilename({
        customerName: inv.customerName,
        invoiceNumber: inv.number,
        items: inv.items,
        sheetType: inv.input.sheetType,
        thickness: inv.input.thickness,
        dateJalali: inv.dateJalali,
        hasImages: (inv.images?.length ?? 0) > 0,
      });
      try {
        const nodes: HTMLElement[] = [];
        if (sheet) nodes.push(sheet);
        if (job.mode === "internal" && pagesHost) {
          nodes.push(
            ...Array.from(
              pagesHost.querySelectorAll<HTMLElement>("[data-image-page]")
            )
          );
        }
        if (nodes.length === 0) throw new Error("export-nodes-missing");
        const { blob, dataUrl } = await nodesToPdf(nodes);
        if (!alive) return;
        const res = savePdfFile(blob, dataUrl, filename);
        if (!alive) return;
        const show = (r: PdfSaveResult) => {
          if (r === "android")
            toast({
              title: "PDF ذخیره شد",
              description: `فایل ${filename} در پوشه Downloads ذخیره شد.`,
            });
          else if (r === "permission")
            toast({
              title: "اجازه دسترسی به حافظه",
              description:
                "اجازه ذخیره‌سازی را تأیید کنید؛ فایل به‌صورت خودکار ذخیره می‌شود.",
            });
          else if (r === "failed")
            toast({ title: "ذخیره PDF ناموفق بود", variant: "destructive" });
          else toast({ title: "PDF دانلود شد", description: filename });
        };
        show(res);
      } catch (err) {
        console.error("SAVED_PDF_EXPORT_ERROR", err);
        if (alive)
          toast({ title: "ساخت PDF ناموفق بود", variant: "destructive" });
      } finally {
        if (alive) {
          setPhase("idle");
          setImgs([]);
          onDone();
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, phase]);

  if (!job || phase === "idle") return null;
  const inv = job.inv;
  const t = savedTotals(inv);
  const validStr = todayJalali(
    new Date(new Date(inv.dateISO).getTime() + 7 * 86_400_000)
  );
  const customerRows: [string, string][] = [
    ["نام شرکت / شخص:", inv.customerName.trim() || "مشتری تعیین نشده"],
    ["شماره تماس:", inv.customerPhone.trim() || "—"],
    ["آدرس:", (inv.input.customerAddress ?? "").trim() || "—"],
  ];

  return (
    <div
      className="no-print pointer-events-none fixed left-[-10000px] top-0 z-[-1] w-[896px] max-w-none"
      aria-hidden="true"
    >
      <InvoiceSheet
        id="saved-export-sheet"
        number={inv.number}
        dateStr={inv.dateJalali}
        validStr={validStr}
        biz={business ?? DEFAULT_BUSINESS}
        customerRows={customerRows}
        items={inv.items}
        baseTotal={t.baseTotal}
        discount={t.discount}
        vatPct={t.vatPct}
        vatAmount={t.vatAmount}
        grandTotal={t.grandTotal}
      />
      {job.mode === "internal" && imgs.length > 0 && (
        <div id="saved-export-images">
          {imgs.map((img, i) => (
            <ImagePage
              key={img.id}
              img={img}
              index={i + 1}
              total={imgs.length}
              number={inv.number}
              dateStr={inv.dateJalali}
            />
          ))}
        </div>
      )}
    </div>
  );
}
