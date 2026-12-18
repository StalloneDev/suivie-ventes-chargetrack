"use client";

import { useEffect } from "react";
import { Printer, ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { BlJetA1DTO } from "@/shared/schema";
import { Button } from "@/components/ui/button";

interface BordereauPrintViewProps {
  items: BlJetA1DTO[];
}

const fmtDate = (val: string) => {
  if (!val) return "—";
  const d = new Date(`${val.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? val : d.toLocaleDateString("fr-FR");
};

const fmtQty = (val: string) => {
  const n = Number.parseFloat(val);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
};

export function BordereauPrintView({ items }: BordereauPrintViewProps) {
  useEffect(() => {
    if (items.length === 1) {
      document.title = `Bordereau_${items[0]!.numeroBordereau || items[0]!.id}`;
    } else {
      document.title = `Bordereaux_JET_A1_Lot_${items.length}`;
    }
  }, [items]);

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 print:bg-white print:p-0">
      <style>{`
        @page {
          size: A4 portrait;
          margin: 14mm;
        }
        @media print {
          body {
            background: #ffffff !important;
          }
          .bordereau-page-break {
            page-break-after: always;
            break-after: page;
          }
        }
      `}</style>

      <div className="mx-auto max-w-[820px] mb-4 flex items-center justify-between gap-3 print:hidden">
        <Button variant="outline" size="sm" asChild>
          <Link href="/bl-jet-a1" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Retour à BL JET A1
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          {items.length > 1 && (
            <span className="text-xs font-medium text-slate-600">
              {items.length} bordereaux (1 par page A4)
            </span>
          )}
          <Button
            size="sm"
            onClick={() => window.print()}
            className="gap-2 bg-[#7c1d30] hover:bg-[#641625] text-white"
          >
            <Printer className="h-4 w-4" />
            Télécharger PDF / Imprimer
          </Button>
        </div>
      </div>

      <div className="space-y-8 print:space-y-0">
        {items.map((item, idx) => {
          const hasNext = idx < items.length - 1;
          return (
            <div
              key={item.id}
              className={`mx-auto max-w-[820px] bg-white text-slate-900 shadow-lg border border-slate-200 p-10 print:shadow-none print:border-0 print:p-0 ${
                hasNext ? "bordereau-page-break" : ""
              }`}
            >
              {/* En-tête MRS */}
              <div className="flex items-start justify-between gap-6 pb-6 border-b-2 border-[#7c1d30]">
                <div className="text-xs sm:text-sm leading-relaxed space-y-0.5 text-slate-800">
                  <p className="font-bold text-base text-[#7c1d30] mb-1">
                    MRS CORLAY BENIN
                  </p>
                  <p className="font-medium">
                    Siege Social, Avenue Jean Paul II Face Ministere des
                    FINANCES
                  </p>
                  <p>
                    08BP 701 Cotonou Tel: (229) 20 30 65 47 - Fax: (229) 21 30
                    65 49
                  </p>
                  <p className="font-medium">
                    RC: rb/cot/06 b 44 - INSAE: 2556106573457 - IFU:
                    3200700025313
                  </p>
                </div>
                <div className="shrink-0">
                  <img
                    src="/mrs-logo.png"
                    alt="Logo MRS"
                    className="h-24 w-auto object-contain"
                  />
                </div>
              </div>

              {/* Numéros Bordereau & BC */}
              <div className="mt-8 space-y-3">
                <div className="rounded-md bg-slate-50 border border-slate-300 px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                      Document de livraison
                    </span>
                    <h2 className="text-xl font-extrabold tracking-wide text-[#7c1d30]">
                      BORDEREAU N° {item.numeroBordereau || "—"}
                    </h2>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                      Référence commande
                    </span>
                    <p className="text-lg font-bold text-slate-900">
                      BC N° {item.numeroBc || "—"}
                    </p>
                  </div>
                </div>

                {/* Lieu / Date à gauche et Destinataire à droite */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 pb-2 items-start">
                  <div className="border border-slate-200 rounded-md px-4 py-3 bg-white">
                    <p className="text-sm font-semibold text-slate-900">
                      COTONOU le {fmtDate(item.dateBl)}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-md px-4 py-3 sm:text-right bg-slate-50/70">
                    <p className="text-base font-extrabold tracking-wide text-slate-900">
                      CORLAY AVIATION
                    </p>
                    <p className="text-sm font-medium text-slate-700 mt-0.5">
                      Cotonou
                    </p>
                  </div>
                </div>
              </div>

              {/* Section PRODUIT */}
              <div className="mt-8">
                <div className="bg-[#7c1d30] text-white px-4 py-2 text-sm font-bold tracking-wider uppercase rounded-t-md">
                  PRODUIT
                </div>
                <div className="border border-t-0 border-slate-300 rounded-b-md overflow-hidden">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                        <th className="py-3 px-4 text-left font-bold border-r border-slate-300 w-[85px]">
                          Code
                        </th>
                        <th className="py-3 px-4 text-left font-bold border-r border-slate-300">
                          Description
                        </th>
                        <th className="py-3 px-4 text-right font-bold border-r border-slate-300 w-[135px]">
                          Quantité
                        </th>
                        <th className="py-3 px-4 text-left font-bold border-r border-slate-300 w-[185px]">
                          Camions
                        </th>
                        <th className="py-3 px-4 text-left font-bold w-[170px]">
                          OBSERVATION
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200">
                        <td className="py-5 px-4 font-mono font-bold border-r border-slate-300 align-top">
                          {item.code}
                        </td>
                        <td className="py-5 px-4 font-semibold border-r border-slate-300 align-top">
                          {item.description}
                        </td>
                        <td className="py-5 px-4 text-right font-bold tabular-nums border-r border-slate-300 align-top">
                          {fmtQty(item.quantite)} L
                        </td>
                        <td className="py-5 px-4 font-mono font-semibold border-r border-slate-300 align-top">
                          {item.camions}
                        </td>
                        <td className="py-5 px-4 align-top min-h-[70px]">
                          &nbsp;
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Signatures en bas : 3 cartes */}
              <div className="mt-16 grid grid-cols-3 gap-5">
                <div className="border border-slate-300 rounded-md p-4 min-h-[120px] flex flex-col justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-center text-slate-800 border-b border-slate-200 pb-2">
                    Préparé par
                  </p>
                  <div className="h-14" />
                </div>
                <div className="border border-slate-300 rounded-md p-4 min-h-[120px] flex flex-col justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-center text-slate-800 border-b border-slate-200 pb-2">
                    Visa
                  </p>
                  <div className="h-14" />
                </div>
                <div className="border border-slate-300 rounded-md p-4 min-h-[120px] flex flex-col justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-center text-slate-800 border-b border-slate-200 pb-2">
                    Réceptionnaire
                  </p>
                  <div className="h-14" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
