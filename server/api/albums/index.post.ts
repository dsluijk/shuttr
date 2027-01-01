import * as z from "zod";
import slugify from "slugify";
import { init as cuid2 } from "@paralleldrive/cuid2";

import { AlbumVisibility } from "~~/server/database/schema/album";
import type { label } from "~~/server/database/schema/label";
import type { albumLabels } from "~~/server/database/schema";

export default defineEventHandler(async (event) => {
  await authorize(event, editAlbums);

  const body = await readValidatedBody(event, bodySchema.parse);
  const slug =
    cuid2({
      length: 6,
    })()
    + "-"
    + slugify(body.title, {
      lower: true,
      strict: true,
    });

  const db = useDrizzle();
  let existingLabels: (typeof label.$inferSelect)[] = [];
  if (body.labels.length > 0) {
    existingLabels = await db.query.label.findMany({
      where: (label, { eq, or }) =>
        or(...body.labels.map((labelId) => eq(label.id, labelId))),
    });
  }

  if (existingLabels.length !== body.labels.length) {
    throw createError({
      statusCode: 400,
      message: "Not all labels provided actually exist",
    });
  }

  return await db.transaction(async (tx) => {
    const result = await tx
      .insert(tables.album)
      .values({
        title: body.title,
        slug,
        description: body.description,
        startDate: body.date.start,
        endDate: body.date.end,
        visibility: body.visibility,
        sharingAllowed:
          body.visibility !== "public" ? body.sharingAllowed : true,
      })
      .returning();

    if (result.length !== 1 || !result[0]) {
      tx.rollback();
      throw createError({
        statusCode: 500,
        message: "Failed to create album",
      });
    }
    const createdAlbum = result[0];

    let albumLabelResult: (typeof albumLabels.$inferSelect)[] = [];
    if (existingLabels.length > 0) {
      albumLabelResult = await tx
        .insert(tables.albumLabels)
        .values(
          existingLabels.map((label) => ({
            albumId: createdAlbum.id,
            labelId: label.id,
          })),
        )
        .returning();
    }

    return {
      ...createdAlbum,
      albumLabels: albumLabelResult
        .map((albumLabel) => ({
          ...albumLabel,
          label: existingLabels.find(
            (existing) => albumLabel.labelId === existing.id,
          ),
        }))
        .sort((a, b) => {
          if (!a.label || !b.label) {
            return 0;
          }

          return (
            a.label.ordering - b.label.ordering
            || a.label.title.localeCompare(b.label.title)
          );
        }),
    };
  });
});

const bodySchema = z.object({
  title: z
    .string("A title is required")
    .min(2, "Must be at least 2 characters")
    .max(64, "Cannot be longer than 64 characters"),
  description: z
    .string("You must specify a description")
    .max(512, "Cannot be longer than 512 characters")
    .default(""),
  date: z
    .object({
      start: z.coerce
        .date()
        .refine((date) => date <= new Date(), "Date cannot be in the future.")
        .refine(
          (date) =>
            date.getUTCHours() === 0
            && date.getUTCMinutes() === 0
            && date.getUTCSeconds() === 0,
          "Time must be at midnight.",
        ),
      end: z.coerce
        .date()
        .refine((date) => date <= new Date(), "Date cannot be in the future.")
        .refine(
          (date) =>
            date.getUTCHours() === 0
            && date.getUTCMinutes() === 0
            && date.getUTCSeconds() === 0,
          "Time must be at midnight.",
        ),
    })
    .refine(({ start, end }) => start <= end),
  labels: z.array(z.cuid2()).max(4),
  visibility: z.enum(AlbumVisibility),
  sharingAllowed: z.boolean(),
});
