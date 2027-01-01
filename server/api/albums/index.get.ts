import z from "zod";
import { and, desc, eq, getTableColumns, inArray, or, sql } from "drizzle-orm";
import { AlbumVisibility } from "~~/server/database/schema/album";

export default defineEventHandler(async (event) => {
  const accessLevels: Record<AlbumVisibility, boolean> = {
    public: true,
    authenticated: await allows(event, viewAuthenticatedAlbums),
    private: await allows(event, viewPrivateAlbums),
  };

  const { search, labels, limit, offset, unpublished, status } =
    await getValidatedQuery(event, querySchema.parse);
  const searchQuery = toPrefixQuery(search);

  if (unpublished) {
    await authorize(event, editAlbums);
  }

  const db = useDrizzle();
  return await db
    .select({
      ...getTableColumns(tables.album),
      cover: {
        id: tables.photo.id,
        thumbHash: tables.photo.thumbHash,
        width: tables.photo.width,
        height: tables.photo.height,
      },
      albumLabels: sql<(typeof tables.label.$inferSelect)[]>`
        coalesce(
          json_agg(
            jsonb_build_object(
              'id', ${tables.label.id},
              'title', ${tables.label.title},
              'style', ${tables.label.style},
              'color', ${tables.label.color},
              'icon', ${tables.label.icon},
              'ordering', ${tables.label.ordering}
            )
            order by ${tables.label.ordering}, ${tables.label.title}
          ) filter (where ${tables.label.id} is not null),
          '[]'
        )
      `.as("albumLabels"),
    })
    .from(tables.album)
    .leftJoin(tables.photo, eq(tables.photo.id, tables.album.coverPhoto))
    .leftJoin(
      tables.albumLabels,
      eq(tables.albumLabels.albumId, tables.album.id),
    )
    .leftJoin(tables.label, eq(tables.label.id, tables.albumLabels.labelId))
    .where(
      and(
        searchQuery.length > 0
          ? sql`${tables.album.search} @@ to_tsquery('english', ${searchQuery})`
          : sql`true`,
        !unpublished ? eq(tables.album.published, true) : undefined,
        status ? eq(tables.album.published, status === "published") : sql`true`,
        or(
          accessLevels.public
            ? eq(tables.album.visibility, AlbumVisibility.PUBLIC)
            : undefined,
          accessLevels.authenticated
            ? eq(tables.album.visibility, AlbumVisibility.AUTHENTICATED)
            : undefined,
          accessLevels.private
            ? eq(tables.album.visibility, AlbumVisibility.PRIVATE)
            : undefined,
        ),
      ),
    )
    .groupBy(tables.album.id, tables.photo.id)
    .having(
      labels.length > 0
        ? sql`count(distinct ${tables.label.id}) filter (
            where ${inArray(tables.label.id, labels)}
          ) = ${labels.length}`
        : undefined,
    )
    .orderBy(desc(tables.album.startDate), desc(tables.album.createdAt))
    .limit(limit)
    .offset(offset);
});

const querySchema = z.object({
  limit: z.coerce.number().multipleOf(1).min(1).max(20).default(20),
  offset: z.coerce.number().multipleOf(1).nonnegative().default(0),
  search: z.string().max(60).optional(),
  unpublished: z.stringbool().default(false),
  status: z.enum(["published", "draft"]).optional(),
  labels: z.preprocess(
    (val) => (typeof val === "string" ? [val] : val),
    z.array(z.cuid2()).max(4).default([]),
  ),
});

// Turns free text into a prefix match on every word, e.g. "hello wor" into
// "hello:* & wor:*". Only letters and digits are kept, so the tsquery operators
// can't end up in the query.
const toPrefixQuery = (search: string | undefined): string => {
  return (search ?? "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 0)
    .map((term) => `${term}:*`)
    .join(" & ");
};
