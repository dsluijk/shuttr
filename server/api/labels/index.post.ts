import { desc } from "drizzle-orm";
import * as z from "zod";

import { LabelStyle } from "~~/server/database/schema/label";

export default defineEventHandler(async (event) => {
  await authorize(event, editLabels);

  const body = await readValidatedBody(event, bodySchema.parse);

  const db = useDrizzle();
  const [last] = await db
    .select({ ordering: tables.label.ordering })
    .from(tables.label)
    .orderBy(desc(tables.label.ordering))
    .limit(1);

  const result = await db
    .insert(tables.label)
    .values({
      title: body.title,
      style: body.style,
      icon: body.icon,
      color: body.color,
      ordering: (last?.ordering ?? -1) + 1,
    })
    .returning()
    .catch((error) => {
      if (isUniqueViolation(error)) {
        throw createError({
          statusCode: 409,
          message: "A label with this title already exists",
        });
      }

      throw error;
    });

  if (result.length !== 1) {
    throw createError({
      statusCode: 500,
      message: "Failed to create label",
    });
  }

  return result[0];
});

const bodySchema = z.object({
  title: z
    .string("A title is required")
    .min(2, "Must be at least 2 characters")
    .max(24, "Cannot be longer than 24 characters"),
  style: z.enum(LabelStyle),
  icon: iconValidator(["lucide"]).nullish(),
  color: readableColorValidator().nullish(),
});
