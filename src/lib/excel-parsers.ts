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

  const headerRow = (rows[0] || []).map((c) => toStr(c).toLowerCase());
  const hasLivraison = headerRow.some((h) => h === "livraison");
  const hasNom1 = headerRow.some((h) => h === "nom 1");
  if (!hasLivraison || !hasNom1) {
    throw new Error(
      "Format invalide : veuillez importer le fichier Excel 'Bon de livraison' (colonnes 'Livraison' et 'Nom 1' requises).",
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const items: DeliveryInput[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const livraison = toStr(row[6]);
    const designationArticle = toStr(row[9]);
    const nomClient = toStr(row[15]);

    if (!livraison || !designationArticle || !nomClient) continue;

    const dateFacture = parseSapExcelDate(row[0], today) ?? today;

    items.push({
      dateFacture,
      dateSaisie: null,
      dateReelleMs: null,
      typeFacture: toStr(row[3]),
      designationFacture: toStr(row[4]),
      facture: toStr(row[5]),
      livraison,
      poste: "",
      article: toStr(row[8]),
      designationArticle,
      canalDistribution: "",
      libelleCanal: toStr(row[11]),
      categorieProduit: toStr(row[12]),
      qteFactureeUgs: toNum(row[13], 0),
      codeClient: toStr(row[14]),
      nomClient,
      ville: "",
      uniteQteBase: toStr(row[18]) || "L",
      creditPrix: toNum(row[19], 0),
      valeurNette: toNum(row[20], 0),
      montantHt: toNum(row[21], 0),
      montantTaxe: toNum(row[22], 0),
      qteFactureeBase: 0,
      uniteBase2: "L",
      devise: toStr(row[25]) || "XOF",
      conditionsPaiement: toStr(row[26]),
      dateEcheance: null,
      groupeClients: "",
      designationGroupe: "",
      secteurActivite: "",
      zoneDistribution: "",
      designationZone: "",
      depot: toStr(row[33]),
      pointExpedition: "",
      uniteVente: "L",
      denominateur: 1,
      compteur: 1,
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
