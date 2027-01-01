import { migrate } from "drizzle-orm/node-postgres/migrator";

export default defineNitroPlugin(async () => {
  const db = useDrizzle();

  try {
    await migrate(db, {
      migrationsTable: "_drizzle_migrations",
      migrationsSchema: "public",
      migrationsFolder: process.cwd() + "/server/database/migrations",
    });
    console.info("Migrations applied");
  } catch (e) {
    console.error("Failed to execute migrations!");
    console.error(e);
    // Don't keep running on a broken schema.
    process.exit(1);
  }
});
