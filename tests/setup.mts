// Chargé avant chaque fichier de test : bascule sur la base de test.
import { testDatabaseUrl } from "./test-db.mjs";

process.env.DATABASE_URL = testDatabaseUrl().url.toString();
