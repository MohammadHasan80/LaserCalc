"use client";

// ─────────────────────────────────────────────────────────────
// تصاویر ضمیمهٔ فاکتور — ذخیرهٔ دائمی در IndexedDB
// هر تصویر با کلید «invoiceId/imageId» ذخیره می‌شود تا فقط به
// فاکتور خودش متصل باشد و حذف یا ویرایش یک فاکتور به بقیه آسیب نزند.
// WebView اپ اندروید (domStorage+database فعال) و WebView2 ویندوز
// هر دو IndexedDB دارند؛ در نبود آن، به‌صورت بهترین‌تلاش از
// localStorage استفاده می‌شود.
// ─────────────────────────────────────────────────────────────

export interface StoredImage {
  id: string;
  invoiceId: string;
  name: string;
  dataUrl: string;
  addedAt: string;
  w: number;
  h: number;
  size: number;
}

/** تصویر در حالت پیش‌نویس (قبل از اتصال به شناسهٔ فاکتور) */
export type DraftImage = Omit<StoredImage, "invoiceId">;

const DB_NAME = "lasercalc-images";
const DB_VERSION = 1;
const STORE = "images";
const LS_FALLBACK_KEY = "laser-images-fallback";
const MAX_DIM = 1600;
const JPEG_QUALITY = 0.85;

function imgKey(invoiceId: string, id: string): string {
  return `${invoiceId}/${id}`;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.reject(new Error("no-indexeddb"));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const st = db.createObjectStore(STORE, { keyPath: "key" });
            st.createIndex("invoiceId", "invoiceId", { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("idb-open-failed"));
      } catch (e) {
        reject(e);
      }
    });
  }
  return dbPromise;
}

// ── fallback با localStorage (بهترین‌تلاش؛ در نبود IndexedDB) ──

type LsMap = Record<string, StoredImage>;

function lsRead(): LsMap {
  try {
    return JSON.parse(
      (localStorage.getItem(LS_FALLBACK_KEY) ?? "{}") as string
    ) as LsMap;
  } catch {
    return {};
  }
}

function lsWrite(map: LsMap): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // پر شدن حافظه — نادیده گرفته می‌شود
  }
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error ?? new Error("idb-error"));
    tx.onabort = () => rej(tx.error ?? new Error("idb-abort"));
  });
}

function stripKey(r: StoredImage & { key: string }): StoredImage {
  const { key: _key, ...rest } = r;
  return rest;
}

// ── عملیات اصلی ──────────────────────────────────────────────

/** ذخیرهٔ یک تصویر برای فاکتور مشخص */
export async function putImage(rec: StoredImage): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ ...rec, key: imgKey(rec.invoiceId, rec.id) });
    await txDone(tx);
  } catch {
    const map = lsRead();
    map[imgKey(rec.invoiceId, rec.id)] = rec;
    lsWrite(map);
  }
}

/** همهٔ تصاویر یک فاکتور — به ترتیب زمان افزودن */
export async function getInvoiceImages(
  invoiceId: string
): Promise<StoredImage[]> {
  try {
    const db = await openDb();
    const req = db
      .transaction(STORE, "readonly")
      .objectStore(STORE)
      .index("invoiceId")
      .getAll(invoiceId);
    const rows = await new Promise<(StoredImage & { key: string })[]>(
      (res, rej) => {
        req.onsuccess = () =>
          res(req.result as (StoredImage & { key: string })[]);
        req.onerror = () => rej(req.error);
      }
    );
    return rows
      .map(stripKey)
      .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  } catch {
    return Object.values(lsRead())
      .filter((r) => r.invoiceId === invoiceId)
      .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  }
}

/** حذف یک تصویر از یک فاکتور */
export async function deleteImage(
  invoiceId: string,
  id: string
): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(imgKey(invoiceId, id));
    await txDone(tx);
  } catch {
    const map = lsRead();
    delete map[imgKey(invoiceId, id)];
    lsWrite(map);
  }
}

/** حذف همهٔ تصاویر یک فاکتور (مثلاً هنگام حذف فاکتور) */
export async function deleteInvoiceImages(invoiceId: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    const req = st.index("invoiceId").getAllKeys(invoiceId);
    const keys = await new Promise<IDBValidKey[]>((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    for (const k of keys) st.delete(k);
    await txDone(tx);
  } catch {
    const map = lsRead();
    let changed = false;
    for (const k of Object.keys(map)) {
      if (map[k].invoiceId === invoiceId) {
        delete map[k];
        changed = true;
      }
    }
    if (changed) lsWrite(map);
  }
}

/** همهٔ تصاویر ذخیره‌شده — برای پشتیبان‌گیری */
export async function getAllImages(): Promise<StoredImage[]> {
  try {
    const db = await openDb();
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    const rows = await new Promise<(StoredImage & { key: string })[]>(
      (res, rej) => {
        req.onsuccess = () =>
          res(req.result as (StoredImage & { key: string })[]);
        req.onerror = () => rej(req.error);
      }
    );
    return rows.map(stripKey);
  } catch {
    return Object.values(lsRead());
  }
}

/** جایگزینی کامل تصاویر — برای بازیابی پشتیبان */
export async function replaceAllImages(
  records: StoredImage[]
): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    st.clear();
    for (const rec of records) {
      st.put({ ...rec, key: imgKey(rec.invoiceId, rec.id) });
    }
    await txDone(tx);
  } catch {
    const map: LsMap = {};
    for (const rec of records) {
      map[imgKey(rec.invoiceId, rec.id)] = rec;
    }
    lsWrite(map);
  }
}

// ── فشرده‌سازی و تبدیل فایل به تصویر پیش‌نویس ────────────────

/** شناسهٔ یکتا برای تصویر */
export function newImageId(): string {
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error ?? new Error("read-failed"));
    fr.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("image-decode-failed"));
    img.src = src;
  });
}

/** فایل انتخابی را به DraftImage تبدیل می‌کند؛ تصاویر بزرگ
 * با حداکثر ضلع ۱۶۰۰px و کیفیت ۸۵٪ دوباره کدگذاری می‌شوند تا
 * حجم ذخیره‌سازی معقول بماند و کیفیت چاپ حفظ شود. */
export async function fileToDraftImage(file: File): Promise<DraftImage> {
  const dataUrl = await readAsDataUrl(file);
  let w = 0;
  let h = 0;
  let out = dataUrl;
  try {
    const img = await loadImage(dataUrl);
    w = img.naturalWidth || 0;
    h = img.naturalHeight || 0;
    const big = Math.max(w, h);
    const heavy = file.size > 400_000;
    if (big > 0 && (big > MAX_DIM || heavy)) {
      const scale = Math.min(1, MAX_DIM / big);
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        out = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      }
    }
  } catch {
    // رمزگشایی نشد — از همان dataUrl اولیه استفاده می‌شود
  }
  const bin = out.split(",")[1] ?? "";
  return {
    id: newImageId(),
    name: file.name && file.name.trim() ? file.name.trim() : "تصویر ضمیمه",
    dataUrl: out,
    addedAt: new Date().toISOString(),
    w,
    h,
    size: Math.round((bin.length * 3) / 4),
  };
}
