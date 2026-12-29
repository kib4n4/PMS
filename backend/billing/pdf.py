# backend/billing/pdf.py

"""
Standardized Makao Invoice and Payment Receipt PDF generator via ReportLab.
Both documents share the same visual grid, brand header, tax metadata block,
line-item table, FortPesa payment instructions, and footer.
"""

import io

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

_INK = colors.HexColor("#181A17")
_TEAL = colors.HexColor("#155E3F")
_MUTED = colors.HexColor("#525E4C")
_RULE = colors.HexColor("#D5DFD0")
_SURFACE = colors.HexColor("#F7FAF5")

_STYLES = getSampleStyleSheet()
_TITLE = ParagraphStyle("MakaoTitle", parent=_STYLES["Heading1"], fontName="Helvetica-Bold", fontSize=18, textColor=_INK, spaceAfter=2)
_META = ParagraphStyle("MakaoMeta", parent=_STYLES["Normal"], fontName="Helvetica", fontSize=9, textColor=_MUTED, leading=13)
_BODY = ParagraphStyle("MakaoBody", parent=_STYLES["Normal"], fontName="Helvetica", fontSize=9.5, textColor=_INK, leading=14)
_BOLD = ParagraphStyle("MakaoBold", parent=_BODY, fontName="Helvetica-Bold")


def _build_pdf(elements) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
    )
    doc.build(elements)
    return buffer.getvalue()


def _header(doc_type: str, ref: str, issued_at: str, status_label: str) -> list:
    header_table = Table(
        [
            [
                Paragraph("MAKAO", _TITLE),
                Paragraph(f"<b>{doc_type}</b><br/>Ref: {ref}<br/>Issued: {issued_at}<br/>Status: {status_label}", _META),
            ]
        ],
        colWidths=[95 * mm, 79 * mm],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return [header_table, HRFlowable(width="100%", thickness=1.5, color=_TEAL), Spacer(1, 6 * mm)]


def _parties_block(landlord, tenant_name: str, property_label: str, kra_pin: str) -> Table:
    table = Table(
        [
            [
                Paragraph(f"<b>From (Landlord)</b><br/>{landlord.full_name}<br/>KRA PIN: {kra_pin or 'Pending'}<br/>Property: {property_label}", _META),
                Paragraph(f"<b>To (Tenant)</b><br/>{tenant_name}<br/>Unit: {property_label}", _META),
            ]
        ],
        colWidths=[87 * mm, 87 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), _SURFACE),
                ("BOX", (0, 0), (-1, -1), 0.5, _RULE),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    return table


def _line_items_table(rows: list, summary_rows: list) -> Table:
    data = [["Description", "Period / Reference", "Amount (KES)"]] + rows + summary_rows
    table = Table(data, colWidths=[80 * mm, 54 * mm, 40 * mm])
    style_cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), _INK),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9.5),
        ("ALIGN", (2, 0), (2, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, _RULE),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, -1), (-1, -1), _TEAL),
    ]
    table.setStyle(TableStyle(style_cmds))
    return table


def _footer_note(text: str) -> list:
    return [
        Spacer(1, 10 * mm),
        HRFlowable(width="100%", thickness=0.5, color=_RULE),
        Spacer(1, 3 * mm),
        Paragraph(text, _META),
        Paragraph("Makao Property Management · All payments processed exclusively via FortPesa (M-Pesa STK Push & Card).", _META),
    ]


def render_invoice_pdf(invoice) -> bytes:
    lease = invoice.lease
    landlord = lease.unit.property.landlord
    credential = getattr(landlord, "fortpesa_credential", None)
    kra_cred = getattr(landlord, "kra_credential", None)
    balance = invoice.amount_due - invoice.amount_paid
    period = f"{invoice.period_start} – {invoice.period_end}"

    elements = _header("TAX INVOICE", invoice.reference, str(invoice.created_at.date()), invoice.get_status_display())
    elements.append(_parties_block(landlord, lease.tenant.full_name, f"{lease.unit.property.name} — Unit {lease.unit.label}", kra_cred.kra_pin if kra_cred else ""))
    elements.append(Spacer(1, 6 * mm))
    elements.append(
        _line_items_table(
            rows=[["Monthly Residential Rent", period, f"{invoice.amount_due:,.2f}"]],
            summary_rows=[
                ["Amount Paid", "To date", f"{invoice.amount_paid:,.2f}"],
                ["Balance Due", f"Due {invoice.due_date}", f"{balance:,.2f}"],
            ],
        )
    )
    channel_note = (
        f"Pay via FortPesa Channel #{credential.channel_id} using M-Pesa STK Push or Card. Reference: {invoice.reference}."
        if credential
        else f"Pay via FortPesa using M-Pesa STK Push or Card. Reference: {invoice.reference}."
    )
    elements.extend(_footer_note(channel_note))
    return _build_pdf(elements)


def render_receipt_pdf(payment) -> bytes:
    invoice = payment.invoice
    lease = invoice.lease
    landlord = lease.unit.property.landlord
    kra_cred = getattr(landlord, "kra_credential", None)
    method_label = "FortPesa Card" if payment.payment_method == "card" else "FortPesa M-Pesa STK Push"

    elements = _header(
        "OFFICIAL RECEIPT",
        f"RCPT-{payment.mpesa_transaction_id}",
        payment.received_at.strftime("%Y-%m-%d %H:%M"),
        "PAID",
    )
    elements.append(_parties_block(landlord, lease.tenant.full_name, f"{lease.unit.property.name} — Unit {lease.unit.label}", kra_cred.kra_pin if kra_cred else ""))
    elements.append(Spacer(1, 6 * mm))
    elements.append(
        _line_items_table(
            rows=[
                [f"Rent Payment ({method_label})", invoice.reference, f"{payment.amount:,.2f}"],
            ],
            summary_rows=[
                ["FortPesa Transaction ID", payment.mpesa_transaction_id, f"{payment.amount:,.2f}"],
                ["Remaining Invoice Balance", f"Invoice {invoice.reference}", f"{max(0, invoice.amount_due - invoice.amount_paid):,.2f}"],
            ],
        )
    )
    elements.extend(_footer_note("Thank you for your payment. This receipt is generated electronically and is valid without a signature."))
    return _build_pdf(elements)
