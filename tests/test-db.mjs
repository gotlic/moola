// URL de la base de test : TEST_DATABASE_URL, ou celle de DATABASE_URL suffixée « _test ».
// Garde-fou : on refuse toute base dont le nom ne finit pas par _test.
export function testDatabaseUrl() {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL manquant");
  const url = new URL(process.env.TEST_DATABASE_URL ?? base);
  if (!process.env.TEST_DATABASE_URL) url.pathname = `${url.pathname}_test`;
  const name = url.pathname.slice(1);
  if (!name.endsWith("_test")) throw new Error(`Refus de lancer les tests sur « ${name} » : le nom doit finir par _test`);
  return { url, name };
}
