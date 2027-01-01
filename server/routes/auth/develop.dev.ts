import { sendRedirect } from "nuxt/server";

import { ProviderEnum } from "~~/server/database/schema/userProvider";
import { UserRole } from "~~/server/database/schema/user";

interface DexUser {
  sub: string;
  name: string;
  email: string;
  email_verified: boolean;
}

const rolesMap: Record<string, UserRole> = {
  "guest@example.com": UserRole.GUEST,
  "publisher@example.com": UserRole.PUBLISHER,
  "admin@example.com": UserRole.ADMIN,
} as const;

// A Dex instance is used to provide a local oidc provider.
// This should just work instantly, and is automatically disabled when building for release.
export default defineOAuthOidcEventHandler<DexUser>({
  config: {
    clientId: "shuttr_dev",
    clientSecret: "ZXhhbXBsZS1hcHAtc2VjcmV0",
    openidConfig: "http://localhost:5556/dex/.well-known/openid-configuration",
    redirectURL: "http://localhost:3000/auth/develop",
    scope: ["openid", "profile", "email", "groups"],
  },
  async onSuccess(event, { user: oauthUser }) {
    const defaultRole = rolesMap[oauthUser.email] ?? UserRole.GUEST;
    await handleOAuthCallback(
      event,
      ProviderEnum.DEVELOP,
      oauthUser,
      defaultRole,
    );

    return sendRedirect(event, "/");
  },
});
