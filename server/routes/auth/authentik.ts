import {
  createError,
  defineEventHandler,
  sendRedirect,
  useRuntimeConfig,
} from "nuxt/server";

import { ProviderEnum } from "~~/server/database/schema/userProvider";
import { UserRole } from "~~/server/database/schema/user";

const oauthHandler = defineOAuthAuthentikEventHandler({
  async onSuccess(event, { user: oauthUser }) {
    const { groups } = useProviderSettings("authentik");
    let role = UserRole.GUEST;

    if (
      groups.publisher !== ""
      && oauthUser.groups.includes(groups.publisher)
    ) {
      role = UserRole.PUBLISHER;
    }

    if (groups.admin !== "" && oauthUser.groups.includes(groups.admin)) {
      role = UserRole.ADMIN;
    }

    // Authentik indicates that all emails are unverified by default.
    // For now we will accept any email, although this is a security risk.
    await handleOAuthCallback(
      event,
      ProviderEnum.AUTHENTIK,
      oauthUser,
      role,
      false,
    );
    return sendRedirect(event, "/");
  },
});

export default defineEventHandler((event) => {
  const { authentik } = useRuntimeConfig().oauth;

  if (!(authentik.domain && authentik.clientId && authentik.clientSecret)) {
    throw createError({
      status: 403,
      statusText: "Authentication method not available.",
    });
  }

  return oauthHandler(event);
});
