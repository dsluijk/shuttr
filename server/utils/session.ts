import type { H3Event } from "h3";

// Loads the session user from the database, so role changes and deleted accounts apply immediately.
// The session cookie is refreshed when it is out of date, and cleared when the user no longer exists.
export const getSessionUser = async (event: H3Event) => {
  const session = await getUserSession(event);
  const { user } = session;
  if (!user) return null;

  const db = useDrizzle();
  const stored = await db.query.user.findFirst({
    where: (t, { eq }) => eq(t.id, user.id),
  });

  if (!stored) {
    await clearUserSession(event);
    return null;
  }

  if (
    stored.role !== user.role
    || stored.name !== user.name
    || stored.email !== user.email
  ) {
    await setUserSession(event, {
      provider: session.provider,
      providerId: session.providerId,
      user: stored,
    });
  }

  return stored;
};

export const requireSessionUser = async (event: H3Event) => {
  const user = await getSessionUser(event);

  if (user) {
    return user;
  }

  await clearUserSession(event);
  throw createError({
    statusCode: 401,
    statusMessage: "Unauthorized",
  });
};
