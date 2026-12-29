// Zero-dependency pure TypeScript PDF 1.4 generator for standardized Makao
// Invoices and Official Payment Receipts. Both documents share identical
// header geometry, typography, tax metadata block, tabular line items, and
// FortPesa footer so downloaded PDFs are crisp and printable anywhere.

export type StandardDocLineItem = {
  description: string;
  reference: string;
  amount: string;
};

export type StandardDocumentData = {
  kind: "INVOICE" | "RECEIPT";
  title: string;
  reference: string;
  issuedDate: string;
  status: string;
  landlordName: string;
  landlordKraPin: string;
  propertyLabel: string;
  tenantName: string;
  tenantPhone: string;
  dueDateOrMethod: string;
  dueDateOrMethodLabel: string;
  lineItems: StandardDocLineItem[];
  subtotalLabel: string;
  subtotalValue: string;
  totalLabel: string;
  totalValue: string;
  footerNote: string;
};

function escapePdfText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

function drawText(
  cmds: string[],
  x: number,
  y: number,
  text: string,
  size = 10,
  font: "F1" | "F2" = "F1",
  rgb: [number, number, number] = [0.09, 0.1, 0.09],
) {
  cmds.push(
    `${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} rg BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdfText(text)}) Tj ET`,
  );
}

function drawRightText(
  cmds: string[],
  rightX: number,
  y: number,
  text: string,
  size = 10,
  font: "F1" | "F2" = "F1",
  rgb: [number, number, number] = [0.09, 0.1, 0.09],
) {
  const approxWidth = text.length * size * (font === "F2" ? 0.56 : 0.52);
  drawText(cmds, Math.max(40, rightX - approxWidth), y, text, size, font, rgb);
}

function drawRect(
  cmds: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  fillRgb?: [number, number, number],
  strokeRgb?: [number, number, number],
) {
  if (fillRgb) {
    cmds.push(`${fillRgb[0].toFixed(2)} ${fillRgb[1].toFixed(2)} ${fillRgb[2].toFixed(2)} rg`);
  }
  if (strokeRgb) {
    cmds.push(`${strokeRgb[0].toFixed(2)} ${strokeRgb[1].toFixed(2)} ${strokeRgb[2].toFixed(2)} RG 0.6 w`);
  }
  cmds.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${fillRgb && strokeRgb ? "B" : fillRgb ? "f" : "S"}`);
}

function drawLine(cmds: string[], x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number], width = 0.75) {
  cmds.push(`${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} RG ${width.toFixed(2)} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
}

export function generateStandardDocumentPdf(doc: StandardDocumentData): Buffer {
  // A4 page dimensions in PDF points (595.28 x 841.89)
  const pageW = 595.28;
  const pageH = 841.89;
  const left = 48;
  const right = pageW - 48;
  const width = right - left;

  const ink: [number, number, number] = [0.09, 0.1, 0.09];
  const teal: [number, number, number] = [0.08, 0.37, 0.25];
  const muted: [number, number, number] = [0.32, 0.37, 0.3];
  const rule: [number, number, number] = [0.84, 0.87, 0.82];
  const surface: [number, number, number] = [0.97, 0.98, 0.96];
  const white: [number, number, number] = [1, 1, 1];

  const cmds: string[] = [];

  // Header brand lockup + geometric mark
  drawRect(cmds, left, pageH - 86, 26, 26, teal);
  drawLine(cmds, left + 6, pageH - 70, left + 13, pageH - 64, white, 1.8);
  drawLine(cmds, left + 13, pageH - 64, left + 20, pageH - 70, white, 1.8);
  drawLine(cmds, left + 8, pageH - 76, left + 18, pageH - 76, white, 1.4);

  drawText(cmds, left + 35, pageH - 72, "MAKAO", 19, "F2", ink);
  drawText(cmds, left + 35, pageH - 86, "Property Management & FortPesa Billing", 9, "F1", muted);

  drawRightText(cmds, right, pageH - 64, doc.title.toUpperCase(), 14, "F2", teal);
  drawRightText(cmds, right, pageH - 78, `Reference: ${doc.reference}`, 9, "F1", ink);
  drawRightText(cmds, right, pageH - 91, `Issued: ${doc.issuedDate}  |  Status: ${doc.status.toUpperCase()}`, 8.5, "F1", muted);

  // Horizontal teal rule under header
  drawLine(cmds, left, pageH - 108, right, pageH - 108, teal, 1.6);

  // Two-column From / To party box
  const boxTop = pageH - 126;
  const boxH = 88;
  drawRect(cmds, left, boxTop - boxH, width, boxH, surface, rule);
  drawLine(cmds, left + width / 2, boxTop - 10, left + width / 2, boxTop - boxH + 10, rule, 0.6);

  drawText(cmds, left + 14, boxTop - 20, "FROM (LANDLORD)", 8, "F2", muted);
  drawText(cmds, left + 14, boxTop - 36, doc.landlordName, 11, "F2", ink);
  drawText(cmds, left + 14, boxTop - 52, `KRA PIN: ${doc.landlordKraPin || "Not Configured"}`, 9, "F1", ink);
  drawText(cmds, left + 14, boxTop - 68, `Property: ${doc.propertyLabel}`, 9, "F1", muted);

  const col2 = left + width / 2 + 14;
  drawText(cmds, col2, boxTop - 20, "TO (TENANT)", 8, "F2", muted);
  drawText(cmds, col2, boxTop - 36, doc.tenantName, 11, "F2", ink);
  drawText(cmds, col2, boxTop - 52, `Phone: ${doc.tenantPhone}`, 9, "F1", ink);
  drawText(cmds, col2, boxTop - 68, `${doc.dueDateOrMethodLabel}: ${doc.dueDateOrMethod}`, 9, "F1", muted);

  // Table header
  let y = boxTop - boxH - 36;
  drawRect(cmds, left, y - 8, width, 24, ink);
  drawText(cmds, left + 12, y, "DESCRIPTION", 8.5, "F2", white);
  drawText(cmds, left + 260, y, "PERIOD / REFERENCE", 8.5, "F2", white);
  drawRightText(cmds, right - 12, y, "AMOUNT (KES)", 8.5, "F2", white);

  y -= 28;
  for (const item of doc.lineItems) {
    drawText(cmds, left + 12, y, item.description, 10, "F1", ink);
    drawText(cmds, left + 260, y, item.reference, 9.5, "F1", muted);
    drawRightText(cmds, right - 12, y, item.amount, 10, "F1", ink);
    drawLine(cmds, left, y - 10, right, y - 10, rule, 0.5);
    y -= 28;
  }

  // Totals band
  y -= 6;
  drawText(cmds, left + 260, y, doc.subtotalLabel, 9.5, "F1", muted);
  drawRightText(cmds, right - 12, y, doc.subtotalValue, 10, "F1", ink);
  y -= 24;

  drawRect(cmds, left + 245, y - 9, right - (left + 245), 26, surface, teal);
  drawText(cmds, left + 258, y, doc.totalLabel, 10, "F2", teal);
  drawRightText(cmds, right - 12, y, doc.totalValue, 11.5, "F2", teal);

  // Stamp seal
  y -= 56;
  drawRect(cmds, left, y - 24, 180, 42, white, teal);
  drawText(cmds, left + 12, y - 1, doc.kind === "RECEIPT" ? "VERIFIED PAYMENT RECEIPT" : "STANDARD RENT INVOICE", 8, "F2", teal);
  drawText(cmds, left + 12, y - 14, "Rail: FortPesa (STK Push / Card)", 8, "F1", muted);

  // Footer
  drawLine(cmds, left, 86, right, 86, rule, 0.6);
  drawText(cmds, left, 70, doc.footerNote, 8.5, "F1", ink);
  drawText(cmds, left, 56, "Makao Property Management  |  All collections processed exclusively via FortPesa  |  Electronic Tax Document", 7.8, "F1", muted);

  const streamContent = cmds.join("\n");
  const streamBytes = Buffer.byteLength(streamContent, "utf8");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj",
    `6 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream\nendobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj + "\n";
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
