import { eq } from "drizzle-orm";
import * as z from "zod";

import { LabelStyle } from "~~/server/database/schema/label";

export default defineEventHandler(async (event) => {
  await authorize(event, editLabels);

  const { id } = await getValidatedRouterParams(event, paramSchema.parse);
  const body = await readValidatedBody(event, bodySchema.parse);

  const db = useDrizzle();
  const result = await db
    .update(tables.label)
    .set({
      title: body.title,
      style: body.style,
      icon: body.icon,
      color: body.color,
    })
    .where(eq(tables.label.id, id))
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

  if (result.length !== 1 || !result[0]) {
    throw createError({
      statusCode: 404,
      message: "Label not found",
    });
  }

  return result[0];
});

const paramSchema = z.object({
  id: z.cuid2(),
});

const bodySchema = z.object({
  title: z
    .string("A title is required")
    .min(2, "Must be at least 2 characters")
    .max(24, "Cannot be longer than 24 characters")
    .optional(),
  style: z.enum(LabelStyle).optional(),
  icon: iconValidator(["lucide"]).nullish(),
  color: readableColorValidator().nullish(),
});
