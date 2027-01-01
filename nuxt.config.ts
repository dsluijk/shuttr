// Shuttr's own settings next to the nuxt-auth-utils ones, read through `useProviderSettings`.
// Declared outside the config object, as the module types `runtimeConfig.oauth` without them.
const oauth = {
  authentik: {
    displayName: "Authentik",
    groups: {
      admin: "",
      publisher: "",
    },
  },
  keycloak: {
    displayName: "Keycloak",
    groups: {
      admin: "",
      publisher: "",
    },
  },
};

export default defineNuxtConfig({
  modules: [
    "@nuxt/eslint",
    "@nuxt/image",
    "@nuxt/ui",
    "@unlazy/nuxt",
    "@vueuse/nuxt",
    "motion-v/nuxt",
    "nuxt-auth-utils",
    "nuxt-authorization",
  ],

  devtools: {
    enabled: true,
  },

  css: ["~/assets/css/main.css"],

  ui: {
    fonts: false,
  },

  image: {
    none: {},
  },

  compatibilityDate: "2024-11-01",

  runtimeConfig: {
    debug: {
      timings: false,
    },
    oauth,
    storage: {
      type: "file",
      thumb: {
        cacheMax: 1000,
      },
      file: {
        base: "./storage",
      },
      s3: {
        accessKey: "",
        secretKey: "",
        bucket: "",
        endpoint: "",
        region: "",
      },
    },
  },

  nitro: {
    experimental: {
      openAPI: true,
    },
  },

  vite: {
    build: {
      rollupOptions: {
        external: ["sharp"],
      },
    },
  },

  typescript: {
    // drizzle-kit's config runs in Node but isn't part of any Nuxt tsconfig by default.
    nodeTsConfig: {
      include: ["../drizzle.config.ts"],
      compilerOptions: {
        types: ["node"],
      },
    },
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: "never",
        braceStyle: "1tbs",
      },
    },
  },
});
