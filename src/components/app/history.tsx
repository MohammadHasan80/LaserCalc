"use client";

// ─────────────────────────────────────────────────────────────
// آرشیو فاکتورها — گروه‌بندی بر اساس مشتری + جست‌وجو و فیلتر
// (نام مشتری، شماره فاکتور و بازهٔ تاریخ شمسی) + خروجی مجدد
// ─────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  History,
  Trash2,
  Eye,
  FileX2,
  Search,
  ChevronDown,
  FileDown,
  FileStack,
  Loader2,
  Image as ImageIcon,
  Phone,
  UserRound,
} from "lucide-react";
import type { SavedInvoice } from "@/lib/invoice-store";
import { faMoney, faNum, toEnDigits } from "@/lib/persian";
import { SalesReport } from "@/components/app/sales-report";
import type { ExportMode } from "@/components/app/saved-export";

interface Props {
  invoices: SavedInvoice[];
  onView: (inv: SavedInvoice) => void;
  onDelete: (id: string) => void;
  onExportSaved: (inv: SavedInvoice, mode: ExportMode) => void;
  /** فاکتوری که هم‌اکنون خروجی آن در حال ساخت است */
  exportingId: string | null;
}

// ── ابزارهای فیلتر ───────────────────────────────────────────

/** نرمال‌سازی متن جست‌وجو: تبدیل ارقام فارسی + حذف فاصله + کوچک‌سازی */
const norm = (s: string): string =>
  toEnDigits(s).replace(/\s+/g, "").toLowerCase();

interface JDate {
  y: number;
  m: number;
  d: number;
}

/** تجزیهٔ تاریخ شمسی متن مانند 1405/08/06 یا ۱۴۰۵/۸/۶ */
function parseJDate(s: string): JDate | null {
  const t = toEnDigits(s.trim()).replace(/[^\d/]/g, "");
  const parts = t.split("/").filter(Boolean).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n) || n <= 0))
    return null;
  return { y: parts[0], m: parts[1], d: parts[2] };
}

const jNum = (j: JDate): number => j.y * 10000 + j.m * 100 + j.d;

function invoiceJNum(inv: SavedInvoice): number | null {
  const j = parseJDate(inv.dateJalali);
  return j ? jNum(j) : null;
}

interface CustomerGroup {
  key: string;
  name: string;
  phone: string;
  items: SavedInvoice[];
  sum: number;
}

export function HistoryView({
  invoices,
  onView,
  onDelete,
  onExportSaved,
  exportingId,
}: Props) {
  const [query, setQuery] = useState("");
  const [fromJ, setFromJ] = useState("");
  const [toJ, setToJ] = useState("");
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  // ── فیلتر بر اساس متن و بازهٔ تاریخ ──
  const filtered = useMemo(() => {
    const q = norm(query);
    const from = parseJDate(fromJ);
    const to = parseJDate(toJ);
    return invoices.filter((inv) => {
      if (q) {
        const hay = norm(
          `${inv.customerName} ${inv.customerPhone} ${inv.number}`
        );
        if (!hay.includes(q)) return false;
      }
      if (from || to) {
        const n = invoiceJNum(inv);
        if (n === null) return false;
        if (from && n < jNum(from)) return false;
        if (to && n > jNum(to)) return false;
      }
      return true;
    });
  }, [invoices, query, fromJ, toJ]);

  // ── گروه‌بندی بر اساس مشتری ──
  const groups = useMemo<CustomerGroup[]>(() => {
    const map = new Map<string, CustomerGroup>();
    for (const inv of filtered) {
      const name = inv.customerName.trim() || "بدون نام مشتری";
      const key = name.toLowerCase();
      let g = map.get(key);
      if (!g) {
        g = { key, name, phone: "", items: [], sum: 0 };
        map.set(key, g);
      }
      if (!g.phone && inv.customerPhone.trim()) g.phone = inv.customerPhone.trim();
      g.items.push(inv);
      g.sum += Math.round(inv.total);
    }
    const arr = Array.from(map.values());
    for (const g of arr) {
      g.items.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
    }
    arr.sort((a, b) =>
      (b.items[0]?.dateISO ?? "").localeCompare(a.items[0]?.dateISO ?? "")
    );
    return arr;
  }, [filtered]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hasFilter = query.trim() !== "" || fromJ.trim() !== "" || toJ.trim() !== "";

  if (invoices.length === 0) {
    return (
      <div className="space-y-6">
        <SalesReport invoices={invoices} />
        <Card className="mx-auto max-w-lg">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <FileX2 className="size-10 text-muted-foreground/50" />
            <p className="font-semibold">هنوز فاکتوری ذخیره نشده است</p>
            <p className="text-sm text-muted-foreground">
              در تب «فاکتور» پس از کامل کردن مقادیر، دکمه «ذخیره فاکتور» را بزنید
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SalesReport invoices={invoices} />

      <Card className="mx-auto max-w-4xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-amber-600 dark:text-amber-500" />
            آرشیو فاکتورها
          </CardTitle>
          <CardDescription>
            {faNum(invoices.length)} فاکتور ذخیره شده — به تفکیک مشتری؛
            مشاهده، ویرایش و خروجی مجدد (مشتری یا داخلی با تصاویر)
          </CardDescription>
        </CardHeader>

        {/* ── جست‌وجو و فیلتر ── */}
        <CardContent className="space-y-4 pb-6">
          <div className="grid gap-3 sm:grid-cols-[1fr_140px_140px]">
            <div className="space-y-1.5">
              <Label htmlFor="archSearch" className="text-xs">
                جست‌وجو (نام مشتری، شماره فاکتور، شماره تماس)
              </Label>
              <div className="relative">
                <Search className="absolute right-2.5 top-2.5 size-4 text-muted-foreground/60" />
                <Input
                  id="archSearch"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="مثلاً علی یا ۱۰۰۵"
                  className="pr-9"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="archFrom" className="text-xs">
                از تاریخ (شمسی)
              </Label>
              <Input
                id="archFrom"
                dir="ltr"
                value={fromJ}
                onChange={(e) => setFromJ(e.target.value)}
                placeholder="1404/09/01"
                className="no-spinner text-center tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="archTo" className="text-xs">
                تا تاریخ (شمسی)
              </Label>
              <Input
                id="archTo"
                dir="ltr"
                value={toJ}
                onChange={(e) => setToJ(e.target.value)}
                placeholder="1404/09/30"
                className="no-spinner text-center tabular-nums"
              />
            </div>
          </div>
          {hasFilter && (
            <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-xs">
              <span className="text-muted-foreground tabular-nums">
                {filtered.length === 0
                  ? "نتیجه‌ای یافت نشد"
                  : `${faNum(filtered.length)} فاکتور از ${faNum(groups.length)} مشتری`}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  setQuery("");
                  setFromJ("");
                  setToJ("");
                }}
              >
                پاک کردن فیلترها
              </Button>
            </div>
          )}

          {/* ── گروه‌های مشتری ── */}
          {groups.length === 0 ? (
            <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
              هیچ فاکتوری با این فیلترها پیدا نشد
            </div>
          ) : (
            <div className="custom-scroll max-h-[65vh] space-y-3 overflow-y-auto pl-1">
              {groups.map((g) => {
                const open = openGroups.has(g.key);
                return (
                  <div
                    key={g.key}
                    className="overflow-hidden rounded-lg border bg-card"
                  >
                    {/* سر گروه مشتری */}
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.key)}
                      className="flex w-full items-center justify-between gap-3 bg-muted/30 px-4 py-3 text-right transition-colors hover:bg-muted/50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-stone-900 text-amber-400">
                          <UserRound className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">{g.name}</p>
                          {g.phone && (
                            <p className="flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                              <Phone className="size-3" />
                              <span dir="ltr">{g.phone}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge className="bg-stone-900 text-amber-400 hover:bg-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700 tabular-nums">
                          {faNum(g.items.length)} فاکتور
                        </Badge>
                        <span className="hidden text-[11px] text-muted-foreground tabular-nums sm:inline">
                          جمع: {faMoney(g.sum)} ریال
                        </span>
                        <ChevronDown
                          className={`size-4 text-muted-foreground transition-transform ${
                            open ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {/* فاکتورهای مشتری */}
                    {open && (
                      <div className="divide-y">
                        {g.items.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/40"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge className="bg-stone-900 text-amber-400 hover:bg-stone-800 dark:bg-stone-800 dark:hover:bg-stone-700">
                                  شماره {faMoney(inv.number)}
                                </Badge>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  {inv.dateJalali}
                                </span>
                                {(inv.images?.length ?? 0) > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="gap-1 text-[10px] tabular-nums"
                                  >
                                    <ImageIcon className="size-3" />
                                    {faNum(inv.images?.length ?? 0)} تصویر
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                                {inv.items.length} ردیف • قابل پرداخت:{" "}
                                {faMoney(inv.total)} ریال
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onView(inv)}
                                className="h-8"
                                title="بازکردن برای مشاهده و ویرایش"
                              >
                                <Eye className="size-3.5" /> مشاهده
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onExportSaved(inv, "customer")}
                                disabled={exportingId !== null}
                                className="h-8"
                                title="خروجی PDF برای مشتری — بدون تصاویر"
                              >
                                {exportingId === inv.id ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <FileDown className="size-3.5" />
                                )}
                                PDF مشتری
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onExportSaved(inv, "internal")}
                                disabled={exportingId !== null || (inv.images?.length ?? 0) === 0}
                                className="h-8"
                                title={
                                  (inv.images?.length ?? 0) === 0
                                    ? "این فاکتور تصویر ضمیمه ندارد"
                                    : "خروجی PDF داخلی — با تصاویر"
                                }
                              >
                                <FileStack className="size-3.5" />
                                PDF داخلی
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 text-destructive hover:text-destructive"
                                  >
                                    <Trash2 className="size-3.5" />
                                    <span className="sr-only">حذف فاکتور</span>
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent dir="rtl">
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>
                                      حذف فاکتور؟
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                      فاکتور شماره {faMoney(inv.number)} همراه
                                      با {(inv.images?.length ?? 0) > 0
                                        ? `${faNum(inv.images?.length ?? 0)} تصویر ضمیمه `
                                        : ""}
                                      برای همیشه حذف می‌شود. این عمل قابل
                                      بازگشت نیست.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>انصراف</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => onDelete(inv.id)}
                                      className="bg-destructive text-white hover:bg-destructive/90"
                                    >
                                      حذف کن
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
