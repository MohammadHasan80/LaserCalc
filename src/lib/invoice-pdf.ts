"use client";

// ─────────────────────────────────────────────────────────────
// ساخت PDF فاکتور — هر نود DOM یک صفحهٔ A4
// صفحهٔ اول: برگ فاکتور؛ صفحات بعدی: پیوست تصاویر (خروجی داخلی)
// ذخیره: پل اندروید (Downloads) یا دانلود مرورگر
// ─────────────────────────────────────────────────────────────

export type PdfSaveResult = "browser" | "android" | "permission" | "failed";

/** ساخت PDF از یک یا چند نود DOM — هر نود یک صفحهٔ کامل A4 */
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
  const pageW = 210;
  const pageH = 297;
  let first = true;
  for (const node of nodes) {
    const canvas = await toCanvas(node, {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      style: { boxShadow: "none" },
    });
    const imgH = (canvas.height * pageW) / canvas.width;
    const scale = imgH > pageH ? pageH / imgH : 1;
    const w = pageW * scale;
    const h = imgH * scale;
    if (!first) pdf.addPage();
    first = false;
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      (pageW - w) / 2,
      0,
      w,
      h,
      undefined,
      "FAST"
    );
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
