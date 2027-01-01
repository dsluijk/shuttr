import { eq } from "drizzle-orm";

import * as z from "zod";

export default defineEventHandler(async (event) => {
  await authorize(event, editAlbums);

  const { slug, photoId } = await getValidatedRouterParams(
    event,
    paramSchema.parse,
  );
  const db = useDrizzle();

  const album = await db.query.album.findFirst({
    where: (album, { eq }) => eq(album.slug, slug),
  });

  if (!album) {
    throw createError({
      statusCode: 404,
      statusMessage: "Album not found",
    });
  }

  const photo = await db.query.photo.findFirst({
    where: (photo, { and, eq }) =>
      and(eq(photo.id, photoId), eq(photo.album, album.id)),
    columns: {
      location: false,
    },
  });

  if (!photo) {
    throw createError({
      statusCode: 404,
      statusMessage: "Photo not found",
    });
  }

  await db.transaction(async (tx) => {
    if (album.coverPhoto === photo.id) {
      await tx
        .update(tables.album)
        .set({ coverPhoto: null })
        .where(eq(tables.album.id, album.id));
    }

    await tx.delete(tables.photo).where(eq(tables.photo.id, photo.id));
  });

  // The files are removed after the row, a failure here only leaves orphaned files.
  await removePhotoFiles(album.id, photo.id);
  return;
});

const paramSchema = z.object({
  slug: z.string().min(4),
  photoId: z.cuid2(),
});
