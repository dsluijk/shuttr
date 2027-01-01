import { eq } from "drizzle-orm";
import * as z from "zod";

export default defineEventHandler(async (event) => {
  await authorize(event, editAlbums);

  const { slug } = await getValidatedRouterParams(event, paramSchema.parse);
  const db = useDrizzle();

  const album = await db.query.album.findFirst({
    where: (album, { eq }) => eq(album.slug, slug),
    with: {
      photos: {
        columns: {
          location: false,
        },
      },
    },
  });

  if (!album) {
    throw createError({
      statusCode: 404,
      statusMessage: "Album not found",
    });
  }

  const { photoDelete, albumDelete } = await db.transaction(async (tx) => {
    const photoDelete = await tx
      .delete(tables.photo)
      .where(eq(tables.photo.album, album.id));
    const albumDelete = await tx
      .delete(tables.album)
      .where(eq(tables.album.id, album.id));

    return { photoDelete, albumDelete };
  });

  // The files are removed after the rows, a failure here only leaves orphaned files.
  for (const photo of album.photos) {
    await removePhotoFiles(album.id, photo.id);
  }

  return {
    albumDeleted: (albumDelete.rowCount ?? 0) > 0,
    deletedPhotos: photoDelete.rowCount ?? 0,
  };
});

const paramSchema = z.object({
  slug: z.string().min(4),
});
