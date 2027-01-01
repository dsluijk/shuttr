export interface ProviderSettings {
  displayName: string;
  groups: {
    admin: string;
    publisher: string;
  };
}

// Shuttr's own provider settings live next to the ones of nuxt-auth-utils, so they share the `NUXT_OAUTH_<PROVIDER>_*` env variables.
// The module types `runtimeConfig.oauth` without them, so they are read through this helper.
export const useProviderSettings = (provider: "authentik" | "keycloak") =>
  useRuntimeConfig().oauth[provider] as unknown as ProviderSettings;
