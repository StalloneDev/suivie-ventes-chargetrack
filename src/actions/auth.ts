"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, ensureDatabaseReady } from "@/db";
import { users } from "@/db/schema";
import {
  clearSessionCookie,
  getCurrentUser,
  setSessionCookie,
  type SessionUser,
} from "@/lib/auth";
import { loginSchema, type LoginInput } from "@/shared/schema";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function loginAction(
  input: LoginInput,
): Promise<ActionResult<SessionUser>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.errors[0]?.message || "Identifiants invalides",
    };
  }

  try {
    await ensureDatabaseReady();

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.username, parsed.data.username))
      .limit(1);

    const user = rows[0];
    if (!user) {
      return { ok: false, error: "Identifiants incorrects" };
    }

    const bcryptLib = (bcrypt as any).default ?? bcrypt;
    const isValid = await bcryptLib.compare(
      parsed.data.password,
      user.password,
    );
    if (!isValid) {
      return { ok: false, error: "Identifiants incorrects" };
    }

    const sessionUser: SessionUser = { id: user.id, username: user.username };
    await setSessionCookie(sessionUser);
    revalidatePath("/", "layout");

    return { ok: true, data: sessionUser };
  } catch (error) {
    console.error("Login action error:", error);
    return { ok: false, error: "Erreur serveur lors de la connexion" };
  }
}

export async function logoutAction(): Promise<ActionResult<null>> {
  await clearSessionCookie();
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

export async function getSessionAction(): Promise<SessionUser | null> {
  return getCurrentUser();
}
