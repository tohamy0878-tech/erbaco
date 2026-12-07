import { NextResponse } from "next/server";
import { extractText } from "unpdf";
import { requireAuthenticatedUser } from "@/features/auth/services/rbac-guard";
import { parseChartOfAccountsFromPdfText } from "@/lib/export-import/excel-engine";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB safety limit

export async function POST(request: Request) {
  try {
    await requireAuthenticatedUser();

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          message_en: "Please upload a valid PDF file.",
          message_ar: "يرجى إرفاق ملف PDF صحيح.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        {
          success: false,
          message_en: "PDF file exceeds the 10 MB size limit.",
          message_ar: "حجم ملف PDF يتجاوز الحد المسموح (10 ميجابايت).",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Basic PDF magic header verification (%PDF)
    if (
      bytes.length < 4 ||
      bytes[0] !== 0x25 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x44 ||
      bytes[3] !== 0x46
    ) {
      return NextResponse.json(
        {
          success: false,
          message_en: "Uploaded file is not a valid PDF document.",
          message_ar: "الملف المرفوع ليس ملف PDF صالحاً.",
        },
        { status: 400 }
      );
    }

    const { text, totalPages } = await extractText(bytes, { mergePages: true });
    const rawText = Array.isArray(text) ? text.join("\n") : String(text ?? "");
    const rows = parseChartOfAccountsFromPdfText(rawText);

    if (rows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message_en:
            "No structured account codes/names were detected in this PDF. Note: Scanned image-only PDFs cannot be parsed as text; please use a text-based PDF or Excel (.xlsx/.csv).",
          message_ar:
            "لم يتم العثور على أكواد وأسماء حسابات نصية داخل ملف PDF. ملاحظة: إذا كان الملف عبارة عن صور ممسوحة ضوئياً (Scanned)، يرجى استخدام ملف PDF نصي أو ملف Excel (.xlsx / .csv).",
          totalPages,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      totalPages,
      rows,
      message_en: `Extracted ${rows.length} account row(s) from ${totalPages} PDF page(s). Review before importing.`,
      message_ar: `تم استخراج (${rows.length}) حساباً من عدد (${totalPages}) صفحة PDF. يرجى المراجعة قبل الاعتماد.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to parse PDF";
    const status = msg.startsWith("Unauthorized") ? 401 : 500;
    return NextResponse.json(
      {
        success: false,
        message_en: msg,
        message_ar: `تعذر قراءة ملف PDF: ${msg}`,
      },
      { status }
    );
  }
}
