import {
  createError,
  defineEventHandler,
  sendRedirect,
  useRuntimeConfig,
} from "nuxt/server";

import { ProviderEnum } from "~~/server/database/schema/userProvider";
import { UserRole } from "~~/server/database/schema/user";

const oauthHandler = defineOAuthKeycloakEventHandler({
  async onSuccess(event, { user: oauthUser }) {
    const { groups } = useProviderSettings("keycloak");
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

    await handleOAuthCallback(event, ProviderEnum.KEYCLOAK, oauthUser, role);
    return sendRedirect(event, "/");
  },
});

export default defineEventHandler((event) => {
  const { keycloak } = useRuntimeConfig().oauth;

  if (!(
    keycloak.serverUrl
    && keycloak.clientId
    && keycloak.clientSecret
    && keycloak.realm
  )) {
    throw createError({
      status: 403,
      statusText: "Authentication method not available.",
    });
  }

  return oauthHandler(event);
});
