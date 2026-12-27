import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { seedCatalog } from "./seed.js";

export async function startLocalDatabase() {
  const db = await PGlite.create();
  const schema = new URL("../prisma/migrations/001_phase2/migration.sql", import.meta.url);
  await db.exec(await readFile(schema, "utf8"));
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 10 });
  await server.start();
  process.env.DATABASE_URL = `postgresql://postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.JWT_EXPIRES_IN = "12h";
  process.env.NODE_ENV = "development";
  const { default: prisma } = await import("../src/config/prisma.js");
  await seedCatalog(prisma);
  return {
    prisma,
    async close() {
      await prisma.$disconnect();
      await server.stop();
      await db.close();
    },
  };
}
