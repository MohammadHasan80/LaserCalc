"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
  Printer,
  Save,
  CheckCircle2,
  ArrowRight,
  Download,
  Loader2,
  ClipboardList,
  FileStack,
  ImageDown,
  FileImage,
} from "lucide-react";
import { calculate, type CalcInput, type RatesConfig } from "@/lib/pricing";
import {
  DEFAULT_BUSINESS,
  type BusinessConfig,
} from "@/lib/business";
import { faNum, todayJalali, toEnDigits } from "@/lib/persian";
import { nodesToPdf, nodeToImage, savePdfFile, saveImageFile, type PdfSaveResult, type ImageFormat } from "@/lib/invoice-pdf";
import { buildInvoiceFilename } from "@/lib/invoice-filename";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InvoiceSheet,
  ImagePage,
} from "@/components/app/invoice-sheet";
import {
  InvoiceImages,
  MAX_INVOICE_IMAGES,
} from "@/components/app/invoice-images";
import type { DraftImage } from "@/lib/image-store";

interface Props {
  input: CalcInput;
  rates: RatesConfig;
  business?: BusinessConfig;
  invoiceNumber: string;
  onInvoiceNumberChange: (v: string) => void;
  onPatch: (patch: Partial<CalcInput>) => void;
  onSave: () => void;
  saved: boolean;
  /** فاکتور ثبت‌شدهٔ آرشیو باز است (ویرایش) */
  editing: boolean;
  draftImages: DraftImage[];
  busyImageId: string | null;
  onAddImages: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  onReplaceImage: (id: string, file: File) => void;
  /** پس از هر خروجی موفق صدا زده می‌شود — بایگانی خودکار فاکتور */
  onExported: () => void;
  onBack: () => void;
}

export function InvoiceView({
  input,
  rates,
  business,
  invoiceNumber,
  onInvoiceNumberChange,
  onPatch,
  onSave,
  saved,
  editing,
  draftImages,
  busyImageId,
  onAddImages,
  onRemoveImage,
  onReplaceImage,
  onExported,
  onBack,
}: Props) {
  const biz = business ?? DEFAULT_BUSINESS;
  const { toast } = useToast();
  const result = useMemo(() => calculate({ ...input, rates }), [input, rates]);
  const [date] = useState(() => new Date());
  const dateStr = todayJalali(date);
  const validStr = todayJalali(new Date(date.getTime() + 7 * 86_400_000));
  const [exporting, setExporting] = useState<
    "customer" | "internal" | "png" | "jpg" | null
  >(null);
  const [internalExport, setInternalExport] = useState(false);
  // پل اندروید موجود است؟ (در WebView اپ APK چاپ سیستم کار نمی‌کند)
  const [hasBridge, setHasBridge] = useState(false);
  const onExportedRef = useRef(onExported);
  onExportedRef.current = onExported;

  useEffect(() => {
    setHasBridge(
      typeof window !== "undefined" &&
        !!(window as unknown as Record<string, unknown>).AndroidBridge
    );
  }, []);

  // ── چسباندن تصویر با Ctrl+V از کلیپ‌بورد ──
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const it of Array.from(items)) {
        if (it.kind === "file" && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        onAddImages(files);
        toast({
          title: "تصویر از کلیپ‌بورد اضافه شد",
          description: `${faNum(files.length)} تصویر به فاکتور ضمیمه شد.`,
        });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onAddImages, toast]);

  const showSaveResult = (
    res: PdfSaveResult,
    filename: string,
    kind: "pdf" | "image" = "pdf"
  ) => {
    const label = kind === "image" ? "تصویر" : "PDF";
    if (res === "android") {
      toast({
        title: `${label} ذخیره شد`,
        description: `فایل ${filename} در پوشه Downloads ذخیره شد.`,
      });
    } else if (res === "permission") {
      toast({
        title: "اجازه دسترسی به حافظه",
        description:
          "اجازه ذخیره‌سازی را تأیید کنید؛ فایل به‌صورت خودکار ذخیره می‌شود.",
      });
    } else if (res === "failed") {
      toast({ title: `ذخیره ${label} ناموفق بود`, variant: "destructive" });
    } else {
      toast({ title: `${label} دانلود شد`, description: filename });
    }
  };

  /** نام فایل خروجی از اطلاعات خود فاکتور — با پسوند دلخواه */
  const exportFilename = (ext: "pdf" | "png" | "jpg") =>
    buildInvoiceFilename({
      customerName: input.customerName,
      invoiceNumber,
      items: result.items,
      sheetType: input.sheetType,
      thickness: input.thickness,
      dateJalali: dateStr,
      hasImages: draftImages.length > 0,
      ext,
    });

  // ── خروجی مشتری: فقط برگ فاکتور، بدون تصاویر ──
  // کاپچر از کپی مخفی با عرض ثابت دسکتاپ (۸۹۶px) انجام می‌شود تا
  // خروجی روی همهٔ دستگاه‌ها دقیقاً مثل پیش‌نمایش دسکتاپ و همیشه
  // تک‌صفحه‌ای باشد.
  const handleExportCustomer = async () => {
    const node = document.getElementById("invoice-export-sheet");
    if (!node || exporting) return;
    setExporting("customer");
    const filename = exportFilename("pdf");
    try {
      const { blob, dataUrl } = await nodesToPdf([node as HTMLElement]);
      showSaveResult(savePdfFile(blob, dataUrl, filename), filename);
      onExportedRef.current();
    } catch (err) {
      console.error("PDF_EXPORT_ERROR", err);
      toast({ title: "ساخت PDF ناموفق بود", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  };

  // ── خروجی تصویری (PNG/JPG): فقط برگ فاکتور — یک تصویر کامل ──
  const handleExportImage = async (format: ImageFormat) => {
    const node = document.getElementById("invoice-export-sheet");
    if (!node || exporting) return;
    setExporting(format);
    const filename = exportFilename(format);
    try {
      const { blob, dataUrl } = await nodeToImage(
        node as HTMLElement,
        format
      );
      showSaveResult(
        saveImageFile(blob, dataUrl, filename),
        filename,
        "image"
      );
      onExportedRef.current();
    } catch (err) {
      console.error("IMAGE_EXPORT_ERROR", err);
      toast({ title: "ساخت تصویر ناموفق بود", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  };

  // ── خروجی داخلی: برگ فاکتور + یک صفحه برای هر تصویر ──
  // صفحات تصاویر باید قبل از گرفتن خروجی در DOM باشند؛ پس اول
  // رندر می‌شوند (internalExport=true) و سپس در effect PDF ساخته می‌شود.
  useEffect(() => {
    if (!internalExport) return;
    let alive = true;
    (async () => {
      const sheet = document.getElementById("invoice-export-sheet");
      const pagesHost = document.getElementById("invoice-images-pages");
      if (!sheet || !pagesHost) {
        setInternalExport(false);
        setExporting(null);
        return;
      }
      const filename = exportFilename("pdf");
      try {
        const imgNodes = Array.from(
          pagesHost.querySelectorAll<HTMLElement>("[data-image-page]")
        );
        const { blob, dataUrl } = await nodesToPdf([
          sheet as HTMLElement,
          ...imgNodes,
        ]);
        if (!alive) return;
        showSaveResult(savePdfFile(blob, dataUrl, filename), filename);
        onExportedRef.current();
      } catch (err) {
        console.error("PDF_EXPORT_ERROR", err);
        if (alive)
          toast({ title: "ساخت PDF ناموفق بود", variant: "destructive" });
      } finally {
        if (alive) {
          setInternalExport(false);
          setExporting(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [internalExport]);

  const handleExportInternal = () => {
    if (exporting || draftImages.length === 0) return;
    setExporting("internal");
    setInternalExport(true);
  };

  const numPatch = (key: "vatPercent" | "discountAmount") => (raw: string) => {
    const clean = toEnDigits(raw).replace(/[^\d.]/g, "");
    onPatch({ [key]: clean === "" ? 0 : Number(clean) });
  };

  const customerDisplay = input.customerName.trim()
    ? input.customerName.trim()
    : "مشتری تعیین نشده";
  const phoneDisplay = input.customerPhone.trim()
    ? input.customerPhone.trim()
    : "—";
  const addressDisplay = input.customerAddress.trim()
    ? input.customerAddress.trim()
    : "—";

  const baseTotal = result.invoiceTotal;
  const discount = Number(input.discountAmount) || 0;
  const vatPct = Number(input.vatPercent) || 0;
  const vatAmount = result.vatAmount;
  const grandTotal = result.grandTotal;

  const customerRows: [string, string][] = [
    ["نام شرکت / شخص:", customerDisplay],
    ["شماره تماس:", phoneDisplay],
    ["آدرس:", addressDisplay],
  ];

  return (
    <div className="mx-auto max-w-4xl">
      {/* نوار ابزار (چاپ نمی‌شود) */}
      <div className="no-print mb-4 flex items-center">
        <Button variant="ghost" onClick={onBack} className="h-9">
          <ArrowRight className="size-4" /> بازگشت به ماشین‌حساب
        </Button>
      </div>

      {/* تنظیمات فاکتور — داخل کادر مثل بخش ماشین‌حساب (چاپ نمی‌شود) */}
      <Card className="no-print mb-4">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="size-4 text-amber-600 dark:text-amber-500" />
            تنظیمات فاکتور
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="invNo">شماره فاکتور</Label>
              <Input
                id="invNo"
                dir="ltr"
                type="tel"
                inputMode="numeric"
                className="no-spinner text-right"
                value={invoiceNumber}
                onChange={(e) =>
                  onInvoiceNumberChange(
                    toEnDigits(e.target.value).replace(/[^\d]/g, "")
                  )
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="vatPct">ارزش افزوده ٪</Label>
              <Input
                id="vatPct"
                dir="ltr"
                inputMode="decimal"
                className="no-spinner text-right"
                value={vatPct > 0 ? String(vatPct) : ""}
                placeholder="0"
                onChange={(e) => numPatch("vatPercent")(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="discount">تخفیف (ریال)</Label>
              <Input
                id="discount"
                dir="ltr"
                inputMode="decimal"
                className="no-spinner text-right"
                value={discount > 0 ? String(discount) : ""}
                placeholder="0"
                onChange={(e) => numPatch("discountAmount")(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={onSave}
              disabled={result.items.length === 0}
              className="min-w-40 flex-1"
            >
              {saved ? (
                <CheckCircle2 className="size-4 text-emerald-600" />
              ) : (
                <Save className="size-4" />
              )}
              {editing
                ? "به‌روزرسانی فاکتور"
                : saved
                  ? "ذخیره شد"
                  : "ذخیره فاکتور"}
            </Button>
            <Button
              onClick={handleExportCustomer}
              disabled={result.items.length === 0 || exporting !== null}
              className="min-w-40 flex-1"
              title="خروجی برای ارسال به مشتری — بدون تصاویر ضمیمه"
            >
              {exporting === "customer" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              {exporting === "customer" ? "در حال ساخت…" : "خروجی مشتری (PDF)"}
            </Button>
            <Button
              onClick={handleExportInternal}
              disabled={
                result.items.length === 0 ||
                exporting !== null ||
                draftImages.length === 0
              }
              className="min-w-40 flex-1 bg-[#13233a] text-white hover:bg-[#1e3450]"
              title={
                draftImages.length === 0
                  ? "برای خروجی داخلی ابتدا تصویر اضافه کنید"
                  : "بایگانی خودتان — با صفحات پیوست تصاویر"
              }
            >
              {exporting === "internal" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileStack className="size-4" />
              )}
              {exporting === "internal"
                ? "در حال ساخت…"
                : `خروجی داخلی با تصاویر (${faNum(draftImages.length)})`}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  disabled={result.items.length === 0 || exporting !== null}
                  className="min-w-40 flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
                  title="ذخیرهٔ فاکتور به‌صورت تصویر (PNG یا JPG) — مناسب ارسال در پیام‌رسان‌ها"
                >
                  {exporting === "png" || exporting === "jpg" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ImageDown className="size-4" />
                  )}
                  {exporting === "png" || exporting === "jpg"
                    ? "در حال ساخت…"
                    : "ذخیره تصویر (PNG/JPG)"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="min-w-44">
                <DropdownMenuItem onClick={() => void handleExportImage("png")}>
                  <FileImage className="size-4 text-emerald-600" />
                  ذخیره با فرمت PNG (کیفیت کامل)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void handleExportImage("jpg")}>
                  <FileImage className="size-4 text-emerald-600" />
                  ذخیره با فرمت JPG (حجم کمتر)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {!hasBridge && (
              <Button
                onClick={() => window.print()}
                disabled={result.items.length === 0}
                className="min-w-40 flex-1 bg-[#f39c1d] text-white hover:bg-[#dd8a10]"
              >
                <Printer className="size-4" /> چاپ فاکتور
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── تصاویر ضمیمه (چاپ نمی‌شود؛ فقط در خروجی داخلی می‌آید) ── */}
      <InvoiceImages
        images={draftImages}
        busyId={busyImageId}
        onAdd={onAddImages}
        onRemove={onRemoveImage}
        onReplace={onReplaceImage}
      />

      {/* ═══════════ برگ فاکتور ═══════════ */}
      <InvoiceSheet
        number={invoiceNumber}
        dateStr={dateStr}
        validStr={validStr}
        biz={biz}
        customerRows={customerRows}
        items={result.items}
        baseTotal={baseTotal}
        discount={discount}
        vatPct={vatPct}
        vatAmount={vatAmount}
        grandTotal={grandTotal}
      />

      {/* ── کپی مخفی برگ با عرض ثابت دسکتاپ (۸۹۶px) — فقط برای گرفتن
          خروجی PDF و تصویر؛ روی همهٔ دستگاه‌ها (موبایل/دسکتاپ) خروجی
          یکسان و تک‌صفحه‌ای با همان چیدمان پیش‌نمایش دسکتاپ می‌سازد ── */}
      <div
        id="invoice-export-host"
        aria-hidden="true"
        className="no-print pointer-events-none fixed left-[-10000px] top-0 z-[-1] w-[896px] max-w-none"
      >
        <InvoiceSheet
          id="invoice-export-sheet"
          number={invoiceNumber}
          dateStr={dateStr}
          validStr={validStr}
          biz={biz}
          customerRows={customerRows}
          items={result.items}
          baseTotal={baseTotal}
          discount={discount}
          vatPct={vatPct}
          vatAmount={vatAmount}
          grandTotal={grandTotal}
        />
      </div>

      {/* ── صفحات پیوست تصاویر — فقط هنگام ساخت خروجی داخلی، خارج از دید ── */}
      {internalExport && draftImages.length > 0 && (
        <div
          id="invoice-images-pages"
          className="no-print pointer-events-none fixed left-[-10000px] top-0 z-[-1]"
          aria-hidden="true"
        >
          {draftImages.map((img, i) => (
            <ImagePage
              key={img.id}
              img={img}
              index={i + 1}
              total={draftImages.length}
              number={invoiceNumber}
              dateStr={dateStr}
            />
          ))}
        </div>
      )}
    </div>
  );
}
