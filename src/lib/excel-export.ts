import { format } from "date-fns";
import { fr } from "date-fns/locale";
import type { DeliveryDTO, SupplyDTO } from "@/shared/schema";

const COLORS = {
  navy: "0B1F3A",
  slateDark: "1E293B",
  orange: "EA580C",
  orangeDark: "C2410C",
  white: "FFFFFF",
  zebraLight: "F8FAFC",
  border: "CBD5E1",
  metaBg: "F1F5F9",
  essenceBg: "DBEAFE",
  essenceText: "1E40AF",
  gasoilBg: "FFEDD5",
  gasoilText: "9A3412",
  jetBg: "EDE9FE",
  jetText: "5B21B6",
  greenBg: "DCFCE7",
  greenText: "166534",
  amberBg: "FEF3C7",
  amberText: "92400E",
  blueBg: "DBEAFE",
  blueText: "1D4ED8",
};

const baseBorder = {
  top: { style: "thin", color: { rgb: COLORS.border } },
  bottom: { style: "thin", color: { rgb: COLORS.border } },
  left: { style: "thin", color: { rgb: COLORS.border } },
  right: { style: "thin", color: { rgb: COLORS.border } },
};

const titleBannerStyle = {
  fill: { fgColor: { rgb: COLORS.navy } },
  font: { bold: true, color: { rgb: COLORS.white }, sz: 15 },
  alignment: { horizontal: "center", vertical: "center" },
};

const sectionBannerStyle = {
  fill: { fgColor: { rgb: COLORS.orangeDark } },
  font: { bold: true, color: { rgb: COLORS.white }, sz: 11 },
  alignment: { horizontal: "left", vertical: "center" },
};

const tableHeaderStyle = {
  fill: { fgColor: { rgb: COLORS.orange } },
  font: { bold: true, color: { rgb: COLORS.white }, sz: 10 },
  alignment: { horizontal: "center", vertical: "center", wrapText: true },
  border: {
    ...baseBorder,
    bottom: { style: "medium", color: { rgb: COLORS.orangeDark } },
  },
};

const totalRowStyle = {
  fill: { fgColor: { rgb: COLORS.slateDark } },
  font: { bold: true, color: { rgb: COLORS.white }, sz: 10 },
  border: { top: { style: "medium", color: { rgb: COLORS.orange } } },
};

function styleCell(sheet: any, address: string, style: any) {
  if (sheet[address]) {
    sheet[address].s = style;
  }
}

function productBadgeStyle(name: string) {
  const n = name.toLocaleLowerCase("fr");
  if (n.includes("essence")) {
    return {
      fill: { fgColor: { rgb: COLORS.essenceBg } },
      font: { bold: true, color: { rgb: COLORS.essenceText } },
    };
  }
  if (n.includes("gasoil") || n.includes("gazoil")) {
    return {
      fill: { fgColor: { rgb: COLORS.gasoilBg } },
      font: { bold: true, color: { rgb: COLORS.gasoilText } },
    };
  }
  if (n.includes("jet")) {
    return {
      fill: { fgColor: { rgb: COLORS.jetBg } },
      font: { bold: true, color: { rgb: COLORS.jetText } },
    };
  }
  return null;
}

function statusBadgeStyle(status: string) {
  if (status === "Traité" || status === "Livré") {
    return {
      fill: { fgColor: { rgb: COLORS.greenBg } },
      font: { bold: true, color: { rgb: COLORS.greenText } },
    };
  }
  if (status === "Déposé" || status === "Chargé") {
    return {
      fill: { fgColor: { rgb: COLORS.blueBg } },
      font: { bold: true, color: { rgb: COLORS.blueText } },
    };
  }
  return {
    fill: { fgColor: { rgb: COLORS.amberBg } },
    font: { bold: true, color: { rgb: COLORS.amberText } },
  };
}

function fmtDateStr(val: string | null) {
  if (!val) return "";
  const d = new Date(`${val.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? val : format(d, "dd/MM/yyyy");
}

function colLetter(idx: number): string {
  let s = "";
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export async function exportSupplyExcel(
  items: SupplyDTO[],
  filterDescription = "Tous les bons de commande",
  filename?: string,
) {
  const XLSX = (await import("xlsx-js-style")).default;
  const nowLabel = format(new Date(), "dd/MM/yyyy à HH:mm", { locale: fr });

  const totalQte = items.reduce(
    (s, i) => s + (parseFloat(i.quantiteCommande) || 0),
    0,
  );
  const totalTraiteeQte = items.reduce(
    (s, i) =>
      s +
      (i.statut === "Déposé" || i.statut === "Traité"
        ? parseFloat(i.quantiteCommande) || 0
        : 0),
    0,
  );
  const totalResteQte = Math.max(0, totalQte - totalTraiteeQte);
  const totalResteVal = items.reduce(
    (s, i) =>
      s +
      (i.statut === "Déposé" || i.statut === "Traité" || i.migo
        ? 0
        : parseFloat(i.resteALivrerVal) || 0),
    0,
  );
  const migoCount = items.filter((i) => i.migo).length;

  const byProduct = new Map<
    string,
    { count: number; qte: number; resteQte: number; resteVal: number }
  >();
  for (const item of items) {
    const cur = byProduct.get(item.designation) ?? {
      count: 0,
      qte: 0,
      resteQte: 0,
      resteVal: 0,
    };
    const qteCmd = parseFloat(item.quantiteCommande) || 0;
    const isProcessed = item.statut === "Déposé" || item.statut === "Traité";
    cur.count += 1;
    cur.qte += qteCmd;
    cur.resteQte += isProcessed ? 0 : qteCmd;
    cur.resteVal +=
      isProcessed || item.migo ? 0 : parseFloat(item.resteALivrerVal) || 0;
    byProduct.set(item.designation, cur);
  }

  const productRows = Array.from(byProduct.entries())
    .sort((a, b) => b[1].qte - a[1].qte)
    .map(([prod, d]) => [prod, d.count, d.qte, d.resteQte, d.resteVal]);

  const byStatus = new Map<string, { count: number; qte: number }>();
  for (const item of items) {
    const cur = byStatus.get(item.statut) ?? { count: 0, qte: 0 };
    cur.count += 1;
    cur.qte += parseFloat(item.quantiteCommande) || 0;
    byStatus.set(item.statut, cur);
  }
  const statusRows = Array.from(byStatus.entries()).map(([st, d]) => [
    st,
    d.count,
    d.qte,
  ]);

  const summaryRows: (string | number)[][] = [
    ["CHARGETRACKPRO — RAPPORT SUPPLY (BONS DE COMMANDE)"],
    ["Date d'export", nowLabel, "Filtre actif", filterDescription],
    [
      "Bons de commande",
      items.length,
      "MIGO validés",
      `${migoCount} / ${items.length}`,
    ],
    [
      "Volume total commandé (L)",
      totalQte,
      "Quantité traitée / déposée (L)",
      totalTraiteeQte,
    ],
    [
      "Reste à livrer (L)",
      totalResteQte,
      "Valeur restante à livrer (XOF)",
      totalResteVal,
    ],
    [],
    ["SYNTHÈSE PAR PRODUIT"],
    [
      "Désignation",
      "Nb Bons",
      "Qté commandée (L)",
      "Reste à livrer (L)",
      "Valeur à livrer (XOF)",
    ],
    ...productRows,
    ["TOTAL", items.length, totalQte, totalResteQte, totalResteVal],
    [],
    ["SYNTHÈSE PAR STATUT"],
    ["Statut", "Nb Bons", "Volume commandé (L)"],
    ...statusRows,
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet["!cols"] = [
    { wch: 30 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 26 },
  ];
  summarySheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 6, c: 0 }, e: { r: 6, c: 4 } },
    {
      s: { r: 9 + productRows.length + 1, c: 0 },
      e: { r: 9 + productRows.length + 1, c: 2 },
    },
  ];
  summarySheet["!rows"] = summaryRows.map((_, i) => ({
    hpt: i === 0 ? 32 : i === 6 ? 24 : 20,
  }));

  styleCell(summarySheet, "A1", titleBannerStyle);
  for (const r of [2, 3, 4, 5]) {
    styleCell(summarySheet, `A${r}`, {
      font: { bold: true, color: { rgb: "334155" } },
      fill: { fgColor: { rgb: COLORS.metaBg } },
      border: baseBorder,
    });
    styleCell(summarySheet, `B${r}`, {
      font: { bold: true, color: { rgb: "0F172A" } },
      fill: { fgColor: { rgb: COLORS.white } },
      border: baseBorder,
      numFmt: r >= 4 ? "#,##0.00" : undefined,
      alignment: { horizontal: r >= 3 ? "right" : "left" },
    });
    styleCell(summarySheet, `C${r}`, {
      font: { bold: true, color: { rgb: "334155" } },
      fill: { fgColor: { rgb: COLORS.metaBg } },
      border: baseBorder,
    });
    styleCell(summarySheet, `D${r}`, {
      font: { bold: true, color: { rgb: "0F172A" } },
      fill: { fgColor: { rgb: COLORS.white } },
      border: baseBorder,
      numFmt: r >= 4 ? "#,##0.00" : undefined,
      alignment: { horizontal: r >= 3 ? "right" : "left" },
    });
  }

  styleCell(summarySheet, "A7", sectionBannerStyle);
  ["A8", "B8", "C8", "D8", "E8"].forEach((addr) =>
    styleCell(summarySheet, addr, tableHeaderStyle),
  );

  productRows.forEach((row, idx) => {
    const rNum = 9 + idx;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    const badge = productBadgeStyle(String(row[0]));
    styleCell(summarySheet, `A${rNum}`, badge ? { ...baseRow, ...badge } : baseRow);
    styleCell(summarySheet, `B${rNum}`, {
      ...baseRow,
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `C${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.000 "L"',
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `D${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.000 "L"',
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `E${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.00 "XOF"',
      alignment: { horizontal: "right" },
    });
  });

  const prodTotalRow = 9 + productRows.length;
  ["A", "B", "C", "D", "E"].forEach((col) =>
    styleCell(summarySheet, `${col}${prodTotalRow}`, totalRowStyle),
  );
  styleCell(summarySheet, `B${prodTotalRow}`, {
    ...totalRowStyle,
    alignment: { horizontal: "center" },
  });
  styleCell(summarySheet, `C${prodTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.000 "L"',
    alignment: { horizontal: "right" },
  });
  styleCell(summarySheet, `D${prodTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.000 "L"',
    alignment: { horizontal: "right" },
  });
  styleCell(summarySheet, `E${prodTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.00 "XOF"',
    alignment: { horizontal: "right" },
  });

  const statusSecRow = prodTotalRow + 2;
  styleCell(summarySheet, `A${statusSecRow}`, sectionBannerStyle);
  ["A", "B", "C"].forEach((c) =>
    styleCell(summarySheet, `${c}${statusSecRow + 1}`, tableHeaderStyle),
  );
  statusRows.forEach((row, idx) => {
    const rNum = statusSecRow + 2 + idx;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    styleCell(summarySheet, `A${rNum}`, {
      ...baseRow,
      ...statusBadgeStyle(String(row[0])),
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `B${rNum}`, {
      ...baseRow,
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `C${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.000 "L"',
      alignment: { horizontal: "right" },
    });
  });

  // Sheet 2: Detail Bons de commande
  const detailHeaders = [
    "Document d'achat",
    "Date document",
    "Article",
    "Désignation",
    "Qté commandée (L)",
    "Reste à livrer (L)",
    "Reste à livrer (XOF)",
    "Prix net (XOF)",
    "Fournisseur",
    "Statut",
    "MIGO",
  ];
  const detailDataRows = items.map((i) => [
    i.documentAchat,
    fmtDateStr(i.dateDocument),
    i.article,
    i.designation,
    parseFloat(i.quantiteCommande) || 0,
    parseFloat(i.resteALivrerQte) || 0,
    parseFloat(i.resteALivrerVal) || 0,
    parseFloat(i.prixNet) || 0,
    i.fournisseur,
    i.statut,
    i.migo ? "Validé" : "Non",
  ]);
  const detailSheetRows: (string | number)[][] = [
    detailHeaders,
    ...detailDataRows,
    [
      "TOTAL",
      "",
      "",
      `${items.length} bon(s)`,
      totalQte,
      totalResteQte,
      totalResteVal,
      "",
      "",
      "",
      `${migoCount} MIGO`,
    ],
  ];

  const detailSheet = XLSX.utils.aoa_to_sheet(detailSheetRows);
  detailSheet["!cols"] = [
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 14 },
    { wch: 12 },
  ];
  detailSheet["!autofilter"] = {
    ref: `A1:K${Math.max(1, detailDataRows.length + 1)}`,
  };
  detailSheet["!rows"] = detailSheetRows.map((_, i) => ({
    hpt: i === 0 ? 28 : 20,
  }));

  for (let c = 0; c < detailHeaders.length; c++) {
    styleCell(detailSheet, `${colLetter(c)}1`, tableHeaderStyle);
  }
  detailDataRows.forEach((row, idx) => {
    const rNum = idx + 2;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    for (let c = 0; c < detailHeaders.length; c++) {
      styleCell(detailSheet, `${colLetter(c)}${rNum}`, baseRow);
    }
    const badge = productBadgeStyle(String(row[3]));
    if (badge) styleCell(detailSheet, `D${rNum}`, { ...baseRow, ...badge });
    styleCell(detailSheet, `E${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.000",
      alignment: { horizontal: "right" },
    });
    styleCell(detailSheet, `F${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.000",
      alignment: { horizontal: "right" },
    });
    styleCell(detailSheet, `G${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(detailSheet, `H${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(detailSheet, `J${rNum}`, {
      ...baseRow,
      ...statusBadgeStyle(String(row[9])),
      alignment: { horizontal: "center" },
    });
    styleCell(detailSheet, `K${rNum}`, {
      ...baseRow,
      ...(row[10] === "Validé"
        ? {
            fill: { fgColor: { rgb: COLORS.greenBg } },
            font: { bold: true, color: { rgb: COLORS.greenText } },
          }
        : {}),
      alignment: { horizontal: "center" },
    });
  });

  const detTotalRow = detailDataRows.length + 2;
  for (let c = 0; c < detailHeaders.length; c++) {
    styleCell(detailSheet, `${colLetter(c)}${detTotalRow}`, totalRowStyle);
  }
  styleCell(detailSheet, `E${detTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.000 "L"',
    alignment: { horizontal: "right" },
  });
  styleCell(detailSheet, `F${detTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.000 "L"',
    alignment: { horizontal: "right" },
  });
  styleCell(detailSheet, `G${detTotalRow}`, {
    ...totalRowStyle,
    numFmt: '#,##0.00 "XOF"',
    alignment: { horizontal: "right" },
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, "Résumé Supply");
  XLSX.utils.book_append_sheet(wb, detailSheet, "Bons de commande");
  XLSX.writeFile(
    wb,
    filename || `rapport_supply_${format(new Date(), "yyyy-MM-dd")}.xlsx`,
  );
}

export async function exportDeliveryReportExcel(
  items: DeliveryDTO[],
  options: { periodLabel: string; filename: string },
) {
  const XLSX = (await import("xlsx-js-style")).default;
  const nowLabel = format(new Date(), "dd/MM/yyyy à HH:mm", { locale: fr });

  const totalQte = items.reduce(
    (s, i) => s + (parseFloat(i.qteFactureeUgs) || 0),
    0,
  );
  const totalCa = items.reduce(
    (s, i) => s + (parseFloat(i.valeurNette) || 0),
    0,
  );
  const totalHt = items.reduce(
    (s, i) => s + (parseFloat(i.montantHt) || 0),
    0,
  );
  const totalTaxes = items.reduce(
    (s, i) => s + (parseFloat(i.montantTaxe) || 0),
    0,
  );
  const totalEcart = items.reduce(
    (s, i) => s + (parseFloat(i.ecartType) || 0),
    0,
  );

  // Aggregate by product
  const byProd = new Map<
    string,
    { count: number; qte: number; ht: number; tax: number; net: number }
  >();
  for (const item of items) {
    const cur = byProd.get(item.designationArticle) ?? {
      count: 0,
      qte: 0,
      ht: 0,
      tax: 0,
      net: 0,
    };
    cur.count += 1;
    cur.qte += parseFloat(item.qteFactureeUgs) || 0;
    cur.ht += parseFloat(item.montantHt) || 0;
    cur.tax += parseFloat(item.montantTaxe) || 0;
    cur.net += parseFloat(item.valeurNette) || 0;
    byProd.set(item.designationArticle, cur);
  }
  const prodRows = Array.from(byProd.entries())
    .sort((a, b) => b[1].net - a[1].net)
    .map(([prod, d]) => [
      prod,
      d.count,
      d.qte,
      d.ht,
      d.tax,
      d.net,
      totalCa > 0 ? Math.round((d.net / totalCa) * 1000) / 10 : 0,
    ]);

  // Aggregate by canal
  const byCanal = new Map<
    string,
    { count: number; qte: number; net: number }
  >();
  for (const item of items) {
    const canal = item.libelleCanal || "Non défini";
    const cur = byCanal.get(canal) ?? { count: 0, qte: 0, net: 0 };
    cur.count += 1;
    cur.qte += parseFloat(item.qteFactureeUgs) || 0;
    cur.net += parseFloat(item.valeurNette) || 0;
    byCanal.set(canal, cur);
  }
  const canalRows = Array.from(byCanal.entries())
    .sort((a, b) => b[1].net - a[1].net)
    .map(([canal, d]) => [canal, d.count, d.qte, d.net]);

  // Aggregate top clients
  const byClient = new Map<
    string,
    { count: number; qte: number; net: number }
  >();
  for (const item of items) {
    const cur = byClient.get(item.nomClient) ?? { count: 0, qte: 0, net: 0 };
    cur.count += 1;
    cur.qte += parseFloat(item.qteFactureeUgs) || 0;
    cur.net += parseFloat(item.valeurNette) || 0;
    byClient.set(item.nomClient, cur);
  }
  const clientRows = Array.from(byClient.entries())
    .sort((a, b) => b[1].net - a[1].net)
    .slice(0, 15)
    .map(([client, d]) => [client, d.count, d.qte, d.net]);

  const summaryRows: (string | number)[][] = [
    ["CHARGETRACKPRO — RAPPORT DES VENTES (DELIVERY)"],
    ["Période analysée", options.periodLabel, "Généré le", nowLabel],
    ["Nombre de livraisons", items.length, "Volume vendu (L)", totalQte],
    ["Montant HT (XOF)", totalHt, "Taxes (XOF)", totalTaxes],
    [
      "Chiffre d'affaires Net (XOF)",
      totalCa,
      "Écart-type cumulé (L)",
      totalEcart,
    ],
    [],
    ["VENTES PAR PRODUIT"],
    [
      "Produit",
      "Livraisons",
      "Quantité",
      "Montant HT (XOF)",
      "Taxes (XOF)",
      "Valeur nette (XOF)",
      "Part CA (%)",
    ],
    ...prodRows,
    ["TOTAL", items.length, totalQte, totalHt, totalTaxes, totalCa, 100],
    [],
    ["VENTES PAR CANAL DE DISTRIBUTION"],
    ["Canal", "Livraisons", "Quantité", "Valeur nette (XOF)"],
    ...canalRows,
    [],
    ["TOP CLIENTS (JUSQU'À 15)"],
    ["Client (Nom 1)", "Livraisons", "Quantité", "Valeur nette (XOF)"],
    ...clientRows,
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet["!cols"] = [
    { wch: 32 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
    { wch: 14 },
  ];

  const prodHeaderRow = 8;
  const prodStartRow = 9;
  const prodTotalRow = prodStartRow + prodRows.length;
  const canalSecRow = prodTotalRow + 2;
  const canalStartRow = canalSecRow + 2;
  const clientSecRow = canalStartRow + canalRows.length + 1;
  const clientStartRow = clientSecRow + 2;

  summarySheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
    { s: { r: 6, c: 0 }, e: { r: 6, c: 6 } },
    { s: { r: canalSecRow - 1, c: 0 }, e: { r: canalSecRow - 1, c: 3 } },
    { s: { r: clientSecRow - 1, c: 0 }, e: { r: clientSecRow - 1, c: 3 } },
  ];
  summarySheet["!rows"] = summaryRows.map((_, i) => ({
    hpt: i === 0 ? 32 : i === 6 ? 24 : 20,
  }));

  styleCell(summarySheet, "A1", titleBannerStyle);
  for (const r of [2, 3, 4, 5]) {
    styleCell(summarySheet, `A${r}`, {
      font: { bold: true, color: { rgb: "334155" } },
      fill: { fgColor: { rgb: COLORS.metaBg } },
      border: baseBorder,
    });
    styleCell(summarySheet, `B${r}`, {
      font: { bold: true, color: { rgb: "0F172A" } },
      fill: { fgColor: { rgb: COLORS.white } },
      border: baseBorder,
      numFmt: r >= 4 ? '#,##0.00 "XOF"' : undefined,
      alignment: { horizontal: r >= 3 ? "right" : "left" },
    });
    styleCell(summarySheet, `C${r}`, {
      font: { bold: true, color: { rgb: "334155" } },
      fill: { fgColor: { rgb: COLORS.metaBg } },
      border: baseBorder,
    });
    styleCell(summarySheet, `D${r}`, {
      font: { bold: true, color: { rgb: "0F172A" } },
      fill: { fgColor: { rgb: COLORS.white } },
      border: baseBorder,
      numFmt: r >= 3 ? "#,##0.00" : undefined,
      alignment: { horizontal: r >= 3 ? "right" : "left" },
    });
  }

  styleCell(summarySheet, "A7", sectionBannerStyle);
  for (let c = 0; c < 7; c++) {
    styleCell(summarySheet, `${colLetter(c)}${prodHeaderRow}`, tableHeaderStyle);
  }
  prodRows.forEach((row, idx) => {
    const rNum = prodStartRow + idx;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    const badge = productBadgeStyle(String(row[0]));
    styleCell(summarySheet, `A${rNum}`, badge ? { ...baseRow, ...badge } : baseRow);
    styleCell(summarySheet, `B${rNum}`, {
      ...baseRow,
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `C${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `D${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `E${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `F${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
      font: { bold: true, color: { rgb: "0F172A" } },
    });
    styleCell(summarySheet, `G${rNum}`, {
      ...baseRow,
      numFmt: '0.0"%"',
      alignment: { horizontal: "right" },
    });
  });

  for (let c = 0; c < 7; c++) {
    styleCell(summarySheet, `${colLetter(c)}${prodTotalRow}`, totalRowStyle);
  }
  styleCell(summarySheet, `B${prodTotalRow}`, {
    ...totalRowStyle,
    alignment: { horizontal: "center" },
  });
  ["C", "D", "E", "F"].forEach((col) =>
    styleCell(summarySheet, `${col}${prodTotalRow}`, {
      ...totalRowStyle,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    }),
  );

  styleCell(summarySheet, `A${canalSecRow}`, sectionBannerStyle);
  ["A", "B", "C", "D"].forEach((col) =>
    styleCell(summarySheet, `${col}${canalSecRow + 1}`, tableHeaderStyle),
  );
  canalRows.forEach((_, idx) => {
    const rNum = canalStartRow + idx;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    styleCell(summarySheet, `A${rNum}`, baseRow);
    styleCell(summarySheet, `B${rNum}`, {
      ...baseRow,
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `C${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `D${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.00 "XOF"',
      alignment: { horizontal: "right" },
    });
  });

  styleCell(summarySheet, `A${clientSecRow}`, sectionBannerStyle);
  ["A", "B", "C", "D"].forEach((col) =>
    styleCell(summarySheet, `${col}${clientSecRow + 1}`, tableHeaderStyle),
  );
  clientRows.forEach((_, idx) => {
    const rNum = clientStartRow + idx;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    styleCell(summarySheet, `A${rNum}`, baseRow);
    styleCell(summarySheet, `B${rNum}`, {
      ...baseRow,
      alignment: { horizontal: "center" },
    });
    styleCell(summarySheet, `C${rNum}`, {
      ...baseRow,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    });
    styleCell(summarySheet, `D${rNum}`, {
      ...baseRow,
      numFmt: '#,##0.00 "XOF"',
      alignment: { horizontal: "right" },
    });
  });

  // Sheet 2: Detail des ventes
  const detailHeaders = [
    "Date facture",
    "N° Livraison",
    "N° Facture",
    "Type",
    "Client (Nom 1)",
    "Article",
    "Désignation article",
    "Catégorie",
    "Canal",
    "Qté facturée",
    "Unité",
    "Prix unit.",
    "Montant HT",
    "Taxes",
    "Valeur nette",
    "Devise",
    "Conditions paiement",
    "Dépôt",
    "Transporteur",
    "Camion",
    "Statut",
    "Écart-type (L)",
  ];
  const detailDataRows = items.map((i) => [
    fmtDateStr(i.dateFacture),
    i.livraison,
    i.facture,
    i.typeFacture,
    i.nomClient,
    i.article,
    i.designationArticle,
    i.categorieProduit,
    i.libelleCanal,
    parseFloat(i.qteFactureeUgs) || 0,
    i.uniteQteBase,
    parseFloat(i.creditPrix) || 0,
    parseFloat(i.montantHt) || 0,
    parseFloat(i.montantTaxe) || 0,
    parseFloat(i.valeurNette) || 0,
    i.devise,
    i.conditionsPaiement,
    i.depot,
    i.transporterNom || "",
    i.camionMatricule || "",
    i.statut,
    parseFloat(i.ecartType) || 0,
  ]);
  const detailSheetRows: (string | number)[][] = [
    detailHeaders,
    ...detailDataRows,
    [
      "TOTAL GÉNÉRAL",
      "",
      "",
      "",
      `${items.length} ligne(s)`,
      "",
      "",
      "",
      "",
      totalQte,
      "",
      "",
      totalHt,
      totalTaxes,
      totalCa,
      "XOF",
      "",
      "",
      "",
      "",
      "",
      totalEcart,
    ],
  ];

  const detailSheet = XLSX.utils.aoa_to_sheet(detailSheetRows);
  detailSheet["!cols"] = [
    { wch: 13 },
    { wch: 14 },
    { wch: 13 },
    { wch: 8 },
    { wch: 30 },
    { wch: 13 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 7 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 17 },
    { wch: 8 },
    { wch: 26 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 13 },
    { wch: 14 },
  ];
  detailSheet["!autofilter"] = {
    ref: `A1:V${Math.max(1, detailDataRows.length + 1)}`,
  };
  detailSheet["!rows"] = detailSheetRows.map((_, i) => ({
    hpt: i === 0 ? 28 : 20,
  }));

  for (let c = 0; c < detailHeaders.length; c++) {
    styleCell(detailSheet, `${colLetter(c)}1`, tableHeaderStyle);
  }
  detailDataRows.forEach((row, idx) => {
    const rNum = idx + 2;
    const bg = idx % 2 === 0 ? COLORS.white : COLORS.zebraLight;
    const baseRow = { fill: { fgColor: { rgb: bg } }, border: baseBorder };
    for (let c = 0; c < detailHeaders.length; c++) {
      styleCell(detailSheet, `${colLetter(c)}${rNum}`, baseRow);
    }
    const badge = productBadgeStyle(String(row[6]));
    if (badge) styleCell(detailSheet, `G${rNum}`, { ...baseRow, ...badge });
    ["J", "L", "M", "N", "O", "V"].forEach((col) =>
      styleCell(detailSheet, `${col}${rNum}`, {
        ...baseRow,
        numFmt: "#,##0.00",
        alignment: { horizontal: "right" },
      }),
    );
    styleCell(detailSheet, `U${rNum}`, {
      ...baseRow,
      ...statusBadgeStyle(String(row[20])),
      alignment: { horizontal: "center" },
    });
  });

  const detTotalRow = detailDataRows.length + 2;
  for (let c = 0; c < detailHeaders.length; c++) {
    styleCell(detailSheet, `${colLetter(c)}${detTotalRow}`, totalRowStyle);
  }
  ["J", "M", "N", "O", "V"].forEach((col) =>
    styleCell(detailSheet, `${col}${detTotalRow}`, {
      ...totalRowStyle,
      numFmt: "#,##0.00",
      alignment: { horizontal: "right" },
    }),
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, "Résumé des ventes");
  XLSX.utils.book_append_sheet(wb, detailSheet, "Détail des ventes");
  XLSX.writeFile(wb, options.filename);
}
