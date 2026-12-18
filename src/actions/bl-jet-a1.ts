"use server";

import { asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady } from "@/db";
import { blJetA1, supply } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { extractBcLast4, incrementBordereauNumber } from "@/lib/bl-utils";
import { serializeBlJetA1 } from "@/lib/serializers";
import {
  blJetA1BatchCreateSchema,
  blJetA1InputSchema,
  blJetA1StatutEnum,
  generateBatchBlSchema,
  generateBlSchema,
  type BlJetA1BatchCreateInput,
  type BlJetA1DTO,
  type BlJetA1Input,
  type BlJetA1Statut,
  type GenerateBatchBlInput,
  type GenerateBlInput,
  type JetA1StockSummary,
} from "@/shared/schema";
import type { ActionResult } from "./auth";

const JET_A1_SQL_CONDITION = sql`regexp_replace(upper(${supply.designation}), '[^A-Z0-9]', '', 'g') LIKE '%JETA1%'`;

function isJetA1Designation(designation: string): boolean {
  return designation
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .includes("JETA1");
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function getLastBordereauNumberInternal(
  executor: DbTx | typeof db,
): Promise<string> {
  const rows = await executor
    .select({
      numeroBordereau: blJetA1.numeroBordereau,
      updatedAt: blJetA1.updatedAt,
      createdAt: blJetA1.createdAt,
    })
    .from(blJetA1)
    .where(ne(blJetA1.numeroBordereau, ""))
    .orderBy(desc(blJetA1.updatedAt), desc(blJetA1.createdAt));

  if (rows.length === 0) return "";

  // Prefer the numerically largest Bordereau number across existing rows
  let best = rows[0]!.numeroBordereau;
  let bestNum = extractNumericValue(best);

  for (const r of rows) {
    const val = extractNumericValue(r.numeroBordereau);
    if (val > bestNum) {
      bestNum = val;
      best = r.numeroBordereau;
    }
  }
  return best;
}

function extractNumericValue(numero: string): number {
  const trimmed = numero.trim();
  const slashYear = trimmed.match(/^(.*?)(\d+)(\/\d{4})$/);
  if (slashYear) {
    return Number.parseInt(slashYear[2]!, 10) || 0;
  }
  const tail = trimmed.match(/(\d+)(?!.*\d)/);
  return tail ? Number.parseInt(tail[1]!, 10) || 0 : 0;
}

export async function fetchAllBlJetA1(): Promise<BlJetA1DTO[]> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(blJetA1)
    .orderBy(desc(blJetA1.dateBl), desc(blJetA1.createdAt));
  return rows.map(serializeBlJetA1);
}

export async function fetchBlJetA1ById(
  id: string,
): Promise<BlJetA1DTO | null> {
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(blJetA1)
    .where(eq(blJetA1.id, id))
    .limit(1);
  return rows[0] ? serializeBlJetA1(rows[0]) : null;
}

export async function fetchBlJetA1ByIds(ids: string[]): Promise<BlJetA1DTO[]> {
  if (ids.length === 0) return [];
  await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(blJetA1)
    .where(inArray(blJetA1.id, ids));

  const map = new Map<string, BlJetA1DTO>();
  for (const row of rows) {
    map.set(row.id, serializeBlJetA1(row));
  }
  return ids
    .map((id) => map.get(id))
    .filter((item): item is BlJetA1DTO => !!item && item.blGenerated);
}

export async function fetchJetA1StockSummary(): Promise<JetA1StockSummary> {
  await ensureDatabaseReady();
  const [rows, lastNumeroBordereau] = await Promise.all([
    db
      .select()
      .from(supply)
      .where(JET_A1_SQL_CONDITION)
      .orderBy(
        asc(supply.dateDocument),
        asc(supply.createdAt),
        asc(supply.documentAchat),
      ),
    getLastBordereauNumberInternal(db),
  ]);

  const activeLots = rows
    .filter((r) => isJetA1Designation(r.designation))
    .map((r) => ({
      id: r.id,
      documentAchat: r.documentAchat,
      dateDocument: String(r.dateDocument),
      quantiteCommande: Number(r.quantiteCommande) || 0,
      resteALivrerQte:
        r.statut === "Traité"
          ? 0
          : Math.max(0, Number(r.resteALivrerQte) || 0),
      statut: r.statut,
    }));

  const availableLots = activeLots.filter((l) => l.resteALivrerQte > 0);
  const totalDisponible = availableLots.reduce(
    (sum, l) => sum + l.resteALivrerQte,
    0,
  );

  // Use the active FIFO JET A1 lot's BC (or fallback to most recent JET A1 BC)
  const activeBcFull =
    availableLots[0]?.documentAchat ??
    activeLots[activeLots.length - 1]?.documentAchat ??
    "";
  const defaultNumeroBc = extractBcLast4(activeBcFull);
  const nextNumeroBordereau = lastNumeroBordereau
    ? incrementBordereauNumber(lastNumeroBordereau, 1)
    : "000001";

  return {
    totalDisponible,
    lotsCount: availableLots.length,
    activeBcFull,
    defaultNumeroBc,
    lastNumeroBordereau,
    nextNumeroBordereau,
    lots: activeLots,
  };
}

async function resolveDefaultBcLast4Internal(executor: DbTx | typeof db) {
  const rows = await executor
    .select({
      documentAchat: supply.documentAchat,
      designation: supply.designation,
      resteALivrerQte: supply.resteALivrerQte,
      statut: supply.statut,
    })
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      asc(supply.dateDocument),
      asc(supply.createdAt),
      asc(supply.documentAchat),
    );

  const jetLots = rows.filter((r) => isJetA1Designation(r.designation));
  const active = jetLots.find(
    (r) => r.statut !== "Traité" && (Number(r.resteALivrerQte) || 0) > 0,
  );
  const chosen = active ?? jetLots[jetLots.length - 1];
  return chosen ? extractBcLast4(chosen.documentAchat) : "";
}

async function deductJetA1FromSupply(tx: DbTx, amountToDeduct: number) {
  if (amountToDeduct <= 0) return;

  const rows = await tx
    .select()
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      asc(supply.dateDocument),
      asc(supply.createdAt),
      asc(supply.documentAchat),
    );

  const eligible = rows.filter(
    (r) =>
      isJetA1Designation(r.designation) &&
      r.statut !== "Traité" &&
      (Number(r.resteALivrerQte) || 0) > 0,
  );

  const totalAvailable = eligible.reduce(
    (sum, r) => sum + (Number(r.resteALivrerQte) || 0),
    0,
  );

  if (amountToDeduct > totalAvailable + 0.001) {
    throw new Error(
      `Stock JET A1 insuffisant dans Supply (disponible : ${totalAvailable.toLocaleString("fr-FR")} L, demandé : ${amountToDeduct.toLocaleString("fr-FR")} L).`,
    );
  }

  let remaining = amountToDeduct;

  for (const lot of eligible) {
    if (remaining <= 0.0001) break;
    const currentReste = Number(lot.resteALivrerQte) || 0;
    if (currentReste <= 0) continue;

    const take = Math.min(currentReste, remaining);
    const nextReste = Math.max(0, currentReste - take);
    const isNowZero = nextReste <= 0.0005;

    await tx
      .update(supply)
      .set({
        resteALivrerQte: isNowZero ? "0.000" : nextReste.toFixed(3),
        ...(isNowZero
          ? {
              statut: "Traité",
              migo: true,
              resteALivrerVal: "0.00",
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(supply.id, lot.id));

    remaining -= take;
  }
}

async function restoreJetA1ToSupply(tx: DbTx, amountToRestore: number) {
  if (amountToRestore <= 0) return;

  const rows = await tx
    .select()
    .from(supply)
    .where(JET_A1_SQL_CONDITION)
    .orderBy(
      desc(supply.dateDocument),
      desc(supply.createdAt),
      desc(supply.documentAchat),
    );

  let remaining = amountToRestore;

  for (const lot of rows) {
    if (remaining <= 0.0001) break;
    if (!isJetA1Designation(lot.designation)) continue;

    const maxCmd = Number(lot.quantiteCommande) || 0;
    const currentReste = Number(lot.resteALivrerQte) || 0;
    const capacity = Math.max(0, maxCmd - currentReste);
    if (capacity <= 0) continue;

    const addBack = Math.min(capacity, remaining);
    const nextReste = currentReste + addBack;

    await tx
      .update(supply)
      .set({
        resteALivrerQte: nextReste.toFixed(3),
        ...(lot.statut === "Traité" && nextReste > 0
          ? { statut: "Déposé", migo: false }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(supply.id, lot.id));

    remaining -= addBack;
  }
}

export async function createBlJetA1Action(
  input: BlJetA1Input,
): Promise<ActionResult<BlJetA1DTO>> {
  const res = await createBatchBlJetA1Action({
    dateBl: input.dateBl,
    code: input.code,
    description: input.description,
    quantite: input.quantite,
    camions: input.camions,
    count: 1,
    autoGenerateBl: false,
    numeroBordereauStart: "",
    numeroBc: "",
  });

  if (!res.ok) return res;
  return { ok: true, data: res.data[0]! };
}

/**
 * Creates 1 or N BL JET A1 records with statut="En attente" and traite=false (no stock deducted yet).
 * Optionally generates sequential Bordereau numbers and 4-digit BC numbers immediately.
 */
export async function createBatchBlJetA1Action(
  input: BlJetA1BatchCreateInput,
): Promise<ActionResult<BlJetA1DTO[]>> {
  try {
    await requireAuth();
    const parsed = blJetA1BatchCreateSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;

    const createdList = await db.transaction(async (tx) => {
      let startBordereau = data.numeroBordereauStart.trim();
      let bcCode = data.numeroBc.trim();

      if (data.autoGenerateBl) {
        if (!startBordereau) {
          const last = await getLastBordereauNumberInternal(tx);
          startBordereau = last ? incrementBordereauNumber(last, 1) : "000001";
        }
        if (!bcCode) {
          bcCode = await resolveDefaultBcLast4Internal(tx);
        }
        if (!bcCode) {
          throw new Error(
            "Aucun bon de commande JET A1 trouvé dans Supply pour récupérer les 4 derniers chiffres du BC N°.",
          );
        }
      }

      const values = Array.from({ length: data.count }, (_, idx) => {
        const numBl = data.autoGenerateBl
          ? idx === 0
            ? startBordereau
            : incrementBordereauNumber(startBordereau, idx)
          : "";
        return {
          dateBl: data.dateBl,
          code: data.code,
          description: data.description,
          quantite: data.quantite.toFixed(3),
          camions: data.camions,
          // Always En attente & non-traite at creation; stock is deducted only when Traite is checked
          statut: "En attente" as const,
          traite: false,
          numeroBordereau: numBl,
          numeroBc: data.autoGenerateBl ? bcCode : "",
          blGenerated: data.autoGenerateBl,
        };
      });

      return tx.insert(blJetA1).values(values).returning();
    });

    revalidatePath("/bl-jet-a1");
    return { ok: true, data: createdList.map(serializeBlJetA1) };
  } catch (error: any) {
    console.error("createBatchBlJetA1Action error:", error);
    return {
      ok: false,
      error:
        error?.message || "Erreur lors de l'enregistrement des BL JET A1",
    };
  }
}

export async function updateBlJetA1Action(
  id: string,
  input: BlJetA1Input,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = blJetA1InputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const data = parsed.data;
    const targetTraite = Boolean(data.traite);
    const targetStatut: BlJetA1Statut = targetTraite ? "Livré" : "En attente";

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(eq(blJetA1.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }

      const wasTraite = Boolean(existing.traite);
      const oldQty = Number(existing.quantite) || 0;

      if (!wasTraite && targetTraite) {
        await deductJetA1FromSupply(tx, data.quantite);
      } else if (wasTraite && !targetTraite) {
        await restoreJetA1ToSupply(tx, oldQty);
      } else if (wasTraite && targetTraite) {
        const delta = data.quantite - oldQty;
        if (delta > 0.0005) {
          await deductJetA1FromSupply(tx, delta);
        } else if (delta < -0.0005) {
          await restoreJetA1ToSupply(tx, Math.abs(delta));
        }
      }

      const rows = await tx
        .update(blJetA1)
        .set({
          dateBl: data.dateBl,
          code: data.code,
          description: data.description,
          quantite: data.quantite.toFixed(3),
          camions: data.camions,
          statut: targetStatut,
          traite: targetTraite,
          // Modifying the record unlocks BL regeneration
          blGenerated: false,
          updatedAt: new Date(),
        })
        .where(eq(blJetA1.id, id))
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath(`/bl-jet-a1/${id}/bordereau`);
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeBlJetA1(updated) };
  } catch (error: any) {
    console.error("updateBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la modification",
    };
  }
}

async function syncTraiteAndStock(
  id: string,
  targetTraite: boolean,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    const targetStatut: BlJetA1Statut = targetTraite ? "Livré" : "En attente";

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(eq(blJetA1.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }

      const wasTraite = Boolean(existing.traite);
      const qty = Number(existing.quantite) || 0;

      if (!wasTraite && targetTraite) {
        await deductJetA1FromSupply(tx, qty);
      } else if (wasTraite && !targetTraite) {
        await restoreJetA1ToSupply(tx, qty);
      }

      const rows = await tx
        .update(blJetA1)
        .set({
          statut: targetStatut,
          traite: targetTraite,
          updatedAt: new Date(),
        })
        .where(eq(blJetA1.id, id))
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: serializeBlJetA1(updated) };
  } catch (error: any) {
    console.error("syncTraiteAndStock error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de mettre à jour le statut / stock",
    };
  }
}

export async function updateBlJetA1StatusAction(
  id: string,
  statut: BlJetA1Statut,
): Promise<ActionResult<BlJetA1DTO>> {
  const parsed = blJetA1StatutEnum.safeParse(statut);
  if (!parsed.success) {
    return { ok: false, error: "Statut invalide" };
  }
  return syncTraiteAndStock(id, parsed.data === "Livré");
}

export async function toggleBlJetA1TraiteAction(
  id: string,
  traite: boolean,
): Promise<ActionResult<BlJetA1DTO>> {
  return syncTraiteAndStock(id, Boolean(traite));
}

export async function generateBlJetA1Action(
  id: string,
  input: GenerateBlInput,
): Promise<ActionResult<BlJetA1DTO>> {
  try {
    await requireAuth();
    const parsed = generateBlSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(eq(blJetA1.id, id))
        .limit(1);
      const existing = existingRows[0];

      if (!existing) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }
      if (existing.blGenerated) {
        throw new Error(
          "Un bordereau a déjà été généré pour cet enregistrement. Modifiez d'abord la ligne pour pouvoir le régénérer.",
        );
      }

      const rows = await tx
        .update(blJetA1)
        .set({
          numeroBordereau: parsed.data.numeroBordereau,
          numeroBc: parsed.data.numeroBc,
          blGenerated: true,
          updatedAt: new Date(),
        })
        .where(eq(blJetA1.id, id))
        .returning();

      return rows[0]!;
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath(`/bl-jet-a1/${id}/bordereau`);
    return { ok: true, data: serializeBlJetA1(updated) };
  } catch (error: any) {
    console.error("generateBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de générer le bordereau",
    };
  }
}

export async function generateBatchBlJetA1Action(
  input: GenerateBatchBlInput,
): Promise<ActionResult<BlJetA1DTO[]>> {
  try {
    await requireAuth();
    const parsed = generateBatchBlSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.errors.map((e) => e.message).join(", "),
      };
    }

    await ensureDatabaseReady();
    const { ids, numeroBordereauStart, numeroBc } = parsed.data;

    const updatedList = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(blJetA1)
        .where(inArray(blJetA1.id, ids));

      const rowMap = new Map(existingRows.map((r) => [r.id, r]));
      const ordered = ids
        .map((id) => rowMap.get(id))
        .filter((r): r is NonNullable<typeof r> => !!r);

      if (ordered.length === 0) {
        throw new Error("Aucun enregistrement valide sélectionné");
      }

      const alreadyGenerated = ordered.filter((r) => r.blGenerated);
      if (alreadyGenerated.length > 0) {
        throw new Error(
          `${alreadyGenerated.length} ligne(s) sélectionnée(s) ont déjà un BL généré. Modifiez d'abord une ligne si vous souhaitez la régénérer.`,
        );
      }

      const results: (typeof existingRows)[number][] = [];
      for (let i = 0; i < ordered.length; i++) {
        const target = ordered[i]!;
        const numBl =
          i === 0
            ? numeroBordereauStart
            : incrementBordereauNumber(numeroBordereauStart, i);

        const rows = await tx
          .update(blJetA1)
          .set({
            numeroBordereau: numBl,
            numeroBc,
            blGenerated: true,
            updatedAt: new Date(),
          })
          .where(eq(blJetA1.id, target.id))
          .returning();

        if (rows[0]) results.push(rows[0]);
      }

      return results;
    });

    revalidatePath("/bl-jet-a1");
    return { ok: true, data: updatedList.map(serializeBlJetA1) };
  } catch (error: any) {
    console.error("generateBatchBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Impossible de générer les bordereaux",
    };
  }
}

export async function deleteBlJetA1Action(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    await ensureDatabaseReady();

    await db.transaction(async (tx) => {
      const deletedRows = await tx
        .delete(blJetA1)
        .where(eq(blJetA1.id, id))
        .returning();
      const deleted = deletedRows[0];
      if (!deleted) {
        throw new Error("Enregistrement BL JET A1 introuvable");
      }

      // Restore stock only if this line had been marked Traite (stock was deducted)
      const qty = Number(deleted.quantite) || 0;
      if (deleted.traite && qty > 0) {
        await restoreJetA1ToSupply(tx, qty);
      }
    });

    revalidatePath("/bl-jet-a1");
    revalidatePath("/supply");
    revalidatePath("/dashboard");
    return { ok: true, data: { id } };
  } catch (error: any) {
    console.error("deleteBlJetA1Action error:", error);
    return {
      ok: false,
      error: error?.message || "Erreur lors de la suppression",
    };
  }
}
