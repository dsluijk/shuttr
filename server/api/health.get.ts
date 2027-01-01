import { sql } from "drizzle-orm";

export default defineEventHandler(async (event) => {
  const [database, storage] = await Promise.all([
    check(() => useDrizzle().execute(sql`select 1`)),
    // A missing key is fine, this only fails if the storage can't be reached.
    check(() => useStorage().hasItem("storage:health")),
  ]);

  const ok = database && storage;
  if (!ok) {
    setResponseStatus(event, 503);
  }

  return {
    ok,
    database,
    storage,
  };
});

const check = async (fn: () => Promise<unknown>): Promise<boolean> => {
  try {
    await fn();
    return true;
  } catch (e) {
    console.error("Health check failed!");
    console.error(e);
    return false;
  }
};
