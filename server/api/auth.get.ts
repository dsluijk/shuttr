export default defineEventHandler(async (event) => {
  const { oauth } = useRuntimeConfig(event);
  const authentik = useProviderSettings("authentik");
  const keycloak = useProviderSettings("keycloak");

  return {
    develop: {
      displayName: "Develop",
      icon: "openid",
      active: Boolean(import.meta.dev),
    },
    authentik: {
      displayName: authentik.displayName ?? "Authentik",
      icon: "authentik",
      active:
        !!oauth.authentik.domain
        && !!oauth.authentik.clientId
        && !!oauth.authentik.clientSecret,
    },
    keycloak: {
      displayName: keycloak.displayName ?? "Keycloak",
      icon: "keycloak",
      active:
        !!oauth.keycloak.serverUrl
        && !!oauth.keycloak.clientId
        && !!oauth.keycloak.clientSecret
        && !!oauth.keycloak.realm,
    },
  };
});
