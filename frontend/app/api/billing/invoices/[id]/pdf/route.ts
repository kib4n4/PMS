import { NextRequest, NextResponse } from "next/server";
import { resolveAccessToken } from "@/lib/authenticated-backend-fetch";
import { renderInvoicePdfBuffer } from "@/lib/mock-backend";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await resolveAccessToken(request);
  if (!auth) {
    return NextResponse.json({ detail: "Not authenticated." }, { status: 401 });
  }
  const { id } = await context.params;
  const result = renderInvoicePdfBuffer(id);
  if (!result) {
    return NextResponse.json({ detail: "Invoice not found." }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${result.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
