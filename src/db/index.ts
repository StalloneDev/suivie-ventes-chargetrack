import { drizzle } from "drizzle-orm/postgres-js";
import { type AnyColumn, desc, eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";

type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  pgClient?: postgres.Sql;
  drizzleDb?: DrizzleDb;
  dbInitPromise?: Promise<void>;
};

function getDbInstance(): DrizzleDb {
  if (globalForDb.drizzleDb) return globalForDb.drizzleDb;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL n'est pas configurée. Veuillez la définir dans les variables d'environnement.",
    );
  }

  const client =
    globalForDb.pgClient ??
    postgres(databaseUrl, {
      ssl: databaseUrl.includes("localhost") ? false : "require",
      max: 10,
      idle_timeout: 20,
      connect_timeout: 15,
      onnotice: () => {},
    });

  const instance = drizzle(client, { schema });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.pgClient = client;
  }
  globalForDb.drizzleDb = instance;
  return instance;
}

/**
 * PostgreSQL ORDER BY expressions sorting numeric text identifiers descending
 * (e.g. 4520003322, 4520003321, 4520003320) before any non-numeric fallback.
 */
export function numericTextDesc(column: AnyColumn) {
  return [
    sql`CASE WHEN btrim(${column}) ~ '^[0-9]+$' THEN 0 ELSE 1 END ASC`,
    sql`CASE WHEN btrim(${column}) ~ '^[0-9]+$' THEN CAST(btrim(${column}) AS NUMERIC) ELSE NULL END DESC NULLS LAST`,
    desc(column),
  ] as const;
}

export const db = new Proxy({} as DrizzleDb, {
  get(_target, prop, receiver) {
    const instance = getDbInstance();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

/**
 * Ensures the default Superadmin user exists.
 * Idempotent and memoized per process.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (!globalForDb.dbInitPromise) {
    globalForDb.dbInitPromise = (async () => {
      try {
        const database = getDbInstance();
        const existing = await database
          .select()
          .from(schema.users)
          .where(eq(schema.users.username, "Superadmin"))
          .limit(1);

        if (existing.length === 0) {
          const bcryptModule = await import("bcryptjs");
          const bcrypt = (bcryptModule as any).default ?? bcryptModule;
          const hashedPassword = await bcrypt.hash("Administrator", 10);
          await database.insert(schema.users).values({
            username: "Superadmin",
            password: hashedPassword,
          });
        }
      } catch (error) {
        globalForDb.dbInitPromise = undefined;
        console.error("Database initialization error:", error);
      }
    })();
  }
  return globalForDb.dbInitPromise;
}
