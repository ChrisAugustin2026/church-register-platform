import process from "node:process";
import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.log("DATABASE_URL is not set. App will run in mock workflow mode.");
  process.exit(0);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined
});

try {
  const result = await pool.query("select now() as now");
  console.log(`Database connected at ${result.rows[0].now.toISOString()}`);
} catch (error) {
  console.error("Database connection failed.");
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
