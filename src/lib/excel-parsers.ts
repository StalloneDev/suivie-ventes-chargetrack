import * as XLSX from "xlsx";
import type { DeliveryInput, SupplyInput } from "@/shared/schema";

/**
 * Parses SAP Excel dates:
 * - Excel serial date numbers (e.g., 46364)
 * - US SAP M/D/YYYY strings (e.g., "12/8/2026", "1/8/2027")
 * - ISO YYYY-MM-DD strings
 */
export function parseSapExcelDate(
  value: unknown,
  fallback: string | null = null,
): string | null {
  if (value === null || value === undefined) return fallback;

  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = String(parsed.y).padStart(4, "0");
      const m = String(parsed.m).padStart(2, "0");
      const d = String(parsed.d).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const raw = String(value).trim();
  if (!raw) return fallback;

  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }

  const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const yearNum =
      slashMatch[3].length === 2
        ? 2000 + Number(slashMatch[3])
        : Number(slashMatch[3]);

    // SAP exports in M/D/YYYY format; fallback to D/M/YYYY if first > 12
    let month = first;
    let day = second;
    if (first > 12 && second <= 12) {
      day = first;
      month = second;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(yearNum).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return fallback;
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  const cleaned = String(value ?? "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function toStr(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function normalizeHeader(value: unknown): string {
  return toStr(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function parseBonDeCommandeWorkbook(buffer: ArrayBuffer): SupplyInput[] {
  const wb = XLSX.read(new Uint8Array(buffer), {
    type: "array",
    cellDates: false,
  });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
  });

  if (rows.length <= 1) return [];

  const headerRow = (rows[0] || []).map((c) => toStr(c).toLowerCase());
  const hasDocAchat = headerRow.some((h) => h.includes("document d'achat"));
  if (!hasDocAchat) {
    throw new Error(
      "Format invalide : veuillez importer le fichier Excel 'Bon de commande' (colonne 'Document d'achat' requise).",
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const items: SupplyInput[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const documentAchat = toStr(row[0]);
    const article = toStr(row[2]);
    const designation = toStr(row[3]);

    // Skip SAP total lines (row 2 has empty Document d'achat and total quantity in col E)
    if (!documentAchat || !article || !designation) continue;

    const dateDocument = parseSapExcelDate(row[1], today) ?? today;

    items.push({
      documentAchat,
      dateDocument,
      article,
      designation,
      quantiteCommande: Math.max(0, toNum(row[4], 0)),
      resteALivrerQte: Math.max(0, toNum(row[5], 0)),
      resteAFacturerQte: 0,
      resteAFacturerVal: 0,
      resteALivrerVal: Math.max(0, toNum(row[8], 0)),
      prixNet: Math.max(0, toNum(row[9], 0)),
      organisationAchats: "",
      fournisseur: toStr(row[11]),
      division: "",
      statut: "En attente",
      migo: false,
    });
  }

  return items;
}

export function parseBonDeLivraisonWorkbook(
  buffer: ArrayBuffer,
): DeliveryInput[] {
  const wb = XLSX.read(new Uint8Array(buffer), {
    type: "array",
    cellDates: false,
  });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
  });

  if (rows.length <= 1) return [];

  const headers = (rows[0] || []).map(normalizeHeader);
  const findCol = (predicate: (h: string) => boolean) =>
    headers.findIndex(predicate);

  const colLivraison = findCol((h) => h === "livraison");
  const colPoste = findCol((h) => h === "poste");
  const colReceptionnaireCode = findCol(
    (h) => h.includes("receptionn") && !h.includes("nom"),
  );
  const colArticle = findCol((h) => h === "article" || h === "code article");
  const colDesignation = findCol(
    (h) => h === "designation" || h === "designation article",
  );
  const colQuantite = findCol(
    (h) =>
      h === "quantite livraison" ||
      (h.includes("quantite") && h.includes("livraison")),
  );
  const colDateMiseADispo = findCol(
    (h) => h.includes("date mise") || h.includes("disp"),
  );
  // Strict match so "Unité de volume" is ignored while "Volume" is captured
  const colVolume = findCol((h) => h === "volume");
  const colNomClient = findCol(
    (h) => (h.includes("nom") && h.includes("receptionn")) || h === "nom 1",
  );

  if (colLivraison === -1 || colDesignation === -1 || colNomClient === -1) {
    throw new Error(
      "Format invalide : veuillez importer le fichier Excel 'Bon de livraison' (colonnes 'Livraison', 'Désignation' et 'Nom réceptionnaire des marchand.' requises).",
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const items: DeliveryInput[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const livraison = toStr(row[colLivraison]);
    const designationArticle = toStr(row[colDesignation]);
    const nomClient = toStr(row[colNomClient]);

    if (!livraison || !designationArticle || !nomClient) continue;

    const dateMiseADispo =
      colDateMiseADispo !== -1
        ? (parseSapExcelDate(row[colDateMiseADispo], today) ?? today)
        : today;

    items.push({
      livraison,
      poste: colPoste !== -1 ? toStr(row[colPoste]) || "10" : "10",
      receptionnaireCode:
        colReceptionnaireCode !== -1 ? toStr(row[colReceptionnaireCode]) : "",
      article: colArticle !== -1 ? toStr(row[colArticle]) : "",
      designationArticle,
      quantiteLivraison:
        colQuantite !== -1 ? Math.max(0, toNum(row[colQuantite], 0)) : 0,
      dateMiseADispo,
      volume: colVolume !== -1 ? Math.max(0, toNum(row[colVolume], 0)) : 0,
      nomClient,
      transporterId: null,
      transporterNom: "",
      camionId: null,
      camionMatricule: "",
      statut: "En attente",
      ecartType: 0,
    });
  }

  return items;
}
