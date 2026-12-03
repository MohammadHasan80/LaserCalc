"use client";

// ─────────────────────────────────────────────────────────────
// کارت تصاویر ضمیمهٔ فاکتور — افزودن (Ctrl+V / گالری)،
// پیش‌نمایش، حذف و جایگزینی؛ قبل از ثبت نهایی فاکتور
// ─────────────────────────────────────────────────────────────

import { useRef, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ImagePlus,
  Images,
  RefreshCw,
  X,
  Loader2,
} from "lucide-react";
import { faNum } from "@/lib/persian";
import type { DraftImage } from "@/lib/image-store";

/** سقف تعداد تصویر برای هر فاکتور */
export const MAX_INVOICE_IMAGES = 10;

interface Props {
  images: DraftImage[];
  busyId: string | null;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
  onReplace: (id: string, file: File) => void;
}

export function InvoiceImages({
  images,
  busyId,
  onAdd,
  onRemove,
  onReplace,
}: Props) {
  const addRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<DraftImage | null>(null);

  return (
    <Card className="no-print mb-4">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Images className="size-4 text-amber-600 dark:text-amber-500" />
          تصاویر ضمیمهٔ فاکتور
          {images.length > 0 && (
            <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {faNum(images.length)}
            </span>
          )}
        </CardTitle>
        <CardDescription>
          نقشه، طرح یا تصویر کالا را ضمیمه کنید — با <b>Ctrl + V</b> از
          کلیپ‌بورد بچسبانید یا از حافظهٔ دستگاه انتخاب کنید. تصاویر فقط در
          «خروجی داخلی» می‌آیند و در خروجی مشتری نمایش داده نمی‌شوند.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {images.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-7 text-center">
            <ImagePlus className="size-7 text-muted-foreground/50" />
            <p className="text-sm font-medium text-muted-foreground">
              هنوز تصویری اضافه نشده است
            </p>
            <p className="text-xs text-muted-foreground/80">
              Ctrl + V برای چسباندن تصویر از کلیپ‌بورد، یا دکمهٔ زیر برای
              انتخاب از حافظهٔ دستگاه
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {images.map((img) => (
              <div
                key={img.id}
                className="group relative overflow-hidden rounded-lg border bg-muted/20"
              >
                <button
                  type="button"
                  onClick={() => setPreview(img)}
                  className="block aspect-square w-full cursor-zoom-in"
                  title="پیش‌نمایش"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="size-full object-cover"
                  />
                </button>
                {busyId === img.id ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <Loader2 className="size-5 animate-spin text-white" />
                  </div>
                ) : (
                  <div className="absolute left-1 top-1 flex gap-1">
                    <label
                      title="جایگزینی تصویر"
                      className="flex size-7 cursor-pointer items-center justify-center rounded-md bg-white/95 text-stone-700 shadow transition-colors hover:bg-white"
                    >
                      <RefreshCw className="size-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onReplace(img.id, f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      title="حذف تصویر"
                      onClick={() => onRemove(img.id)}
                      className="flex size-7 items-center justify-center rounded-md bg-white/95 text-rose-600 shadow transition-colors hover:bg-white"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}
                <p className="truncate px-1.5 py-1 text-[10px] text-muted-foreground">
                  {img.name}
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={images.length >= MAX_INVOICE_IMAGES}
            onClick={() => addRef.current?.click()}
          >
            <ImagePlus className="size-4" />
            افزودن از گالری / حافظهٔ دستگاه
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            حداکثر {faNum(MAX_INVOICE_IMAGES)} تصویر در هر فاکتور
          </span>
          <input
            ref={addRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const fs = Array.from(e.target.files ?? []);
              if (fs.length > 0) onAdd(fs);
              e.target.value = "";
            }}
          />
        </div>
      </CardContent>

      {/* پیش‌نمایش بزرگ تصویر */}
      <Dialog open={preview !== null} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm">{preview?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              پیش‌نمایش تصویر ضمیمهٔ فاکتور
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <img
              src={preview.dataUrl}
              alt={preview.name}
              className="max-h-[65vh] w-full rounded-lg object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
