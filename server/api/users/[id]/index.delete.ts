import { eq } from "drizzle-orm";
import * as z from "zod";

export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, paramSchema.parse);
  await authorize(event, manageUser, { id });

  // Providers and favorites are removed by their cascading foreign keys.
  const db = useDrizzle();
  const userDelete = await db.delete(tables.user).where(eq(tables.user.id, id));

  return {
    deleted: (userDelete.rowCount ?? 0) > 0,
  };
});

const paramSchema = z.object({
  id: z.cuid2(),
});
