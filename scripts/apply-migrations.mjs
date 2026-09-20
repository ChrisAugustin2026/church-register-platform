import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required to run migrations.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined
});

const migrationsDir = path.join(process.cwd(), "migrations");
const client = await pool.connect();

try {
  await client.query("begin");
  await client.query(`
    create table if not exists schema_migrations (
      file_name text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const files = (await readdir(migrationsDir))
    .filter((fileName) => fileName.endsWith(".sql"))
    .sort();

  for (const fileName of files) {
    const existing = await client.query("select 1 from schema_migrations where file_name = $1", [fileName]);

    if (existing.rowCount) {
      console.log(`Skipping ${fileName}`);
      continue;
    }

    const sql = await readFile(path.join(migrationsDir, fileName), "utf8");
    console.log(`Applying ${fileName}`);
    await client.query(sql);
    await client.query("insert into schema_migrations (file_name) values ($1)", [fileName]);
  }

  await client.query("commit");
  console.log("Migrations complete.");
} catch (error) {
  await client.query("rollback");
  console.error(error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
