"use client";

import { useEffect } from "react";
import { BrandMark } from "@/components/BrandMark";
import type { StandardDocumentData } from "@/lib/pdf-generator";

export default function StandardDocumentModal({
  doc,
  pdfUrl,
  onClose,
}: {
  doc: StandardDocumentData;
  pdfUrl: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${doc.title} preview`}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border bg-surface-100 px-5 py-3">
          <p className="text-sm font-medium text-ink-900">
            {doc.title} · {doc.reference}
          </p>
          <div className="flex items-center gap-2">
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-teal-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-500 whitespace-nowrap"
            >
              Download PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-ink-700 transition-colors hover:bg-mist-100 whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8">
          <div className="rounded-lg border border-border bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-teal-600 pb-5">
              <div className="flex items-center gap-3">
                <BrandMark className="h-10 w-10" />
                <div>
                  <p className="font-serif text-2xl font-medium leading-none text-ink-900">Makao</p>
                  <p className="mt-1 text-xs text-ink-500">Property Management &amp; FortPesa Billing</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tracking-wide text-teal-700">{doc.title}</p>
                <p className="mt-1 font-mono text-xs text-ink-900">{doc.reference}</p>
                <p className="mt-0.5 text-xs text-ink-500">
                  Issued {doc.issuedDate} · {doc.status}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 rounded-md border border-border bg-surface-100 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-ink-500">From (Landlord)</p>
                <p className="mt-1 text-sm font-semibold text-ink-900">{doc.landlordName}</p>
                <p className="mt-0.5 font-mono text-xs text-ink-700">KRA PIN: {doc.landlordKraPin || "Not Configured"}</p>
                <p className="mt-0.5 text-xs text-ink-600">{doc.propertyLabel}</p>
              </div>
              <div className="sm:border-l sm:border-border sm:pl-4">
                <p className="text-xs font-medium text-ink-500">To (Tenant)</p>
                <p className="mt-1 text-sm font-semibold text-ink-900">{doc.tenantName}</p>
                <p className="mt-0.5 font-mono text-xs text-ink-700">{doc.tenantPhone}</p>
                <p className="mt-0.5 text-xs text-ink-600">
                  {doc.dueDateOrMethodLabel}: {doc.dueDateOrMethod}
                </p>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-ink-900 text-xs text-mist-50">
                    <th className="px-3 py-2.5 font-medium">Description</th>
                    <th className="px-3 py-2.5 font-medium">Period / Ref</th>
                    <th className="px-3 py-2.5 text-right font-medium">Amount (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {doc.lineItems.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-3 text-ink-900">{item.description}</td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-600">{item.reference}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-ink-900">{item.amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-col items-end gap-2">
              <div className="flex w-full max-w-xs items-center justify-between text-sm text-ink-600">
                <span>{doc.subtotalLabel}</span>
                <span className="font-mono tabular-nums text-ink-900">{doc.subtotalValue}</span>
              </div>
              <div className="flex w-full max-w-xs items-center justify-between rounded-md border border-teal-600 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800">
                <span>{doc.totalLabel}</span>
                <span className="font-mono tabular-nums">{doc.totalValue}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4 text-xs text-ink-500">
              <p>{doc.footerNote}</p>
              <p className="font-medium text-teal-700">FortPesa · M-Pesa STK Push &amp; Card</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
