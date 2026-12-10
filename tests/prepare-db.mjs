// Lancé une fois avant les tests (pnpm pretest) : crée et migre la base de test.
import { execSync } from "node:child_process";
import pg from "pg";
import { testDatabaseUrl } from "./test-db.mjs";

const { url, name } = testDatabaseUrl();
const admin = new URL(url);
admin.pathname = "/postgres";
const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
const exists = await client.query("select 1 from pg_database where datname = $1", [name]);
if (exists.rowCount === 0) {
  try {
    await client.query(`create database "${name}"`);
  } catch (e) {
    console.error(`Impossible de créer la base « ${name} » (${e.message}). Crée-la une fois avec : createdb -O <rôle> ${name}`);
    process.exit(1);
  }
}
await client.end();
execSync("npx drizzle-kit migrate", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url.toString() } });
