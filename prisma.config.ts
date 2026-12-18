import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct (non-pooled) connection. Neon on Vercel provides
    // DATABASE_URL_UNPOOLED; other hosts may call it DIRECT_URL. The app itself
    // uses DATABASE_URL (pooled) at runtime. The placeholder lets `prisma generate`
    // run on fresh clones and in CI before a database exists.
    url:
      process.env.DATABASE_URL_UNPOOLED ??
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
