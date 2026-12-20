import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Modulgrænser (19. dec. 2026, se README "Moduler"): core kender ingen moduler, og et modul bruger kun core og sig selv.
  // Sider i src/app må samle flere moduler.
  {
    files: ["src/core/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ group: ["@/modules/*", "@/app/*"], message: "core må ikke afhænge af moduler eller sider." }] }] },
  },
  ...["drift", "vidensbank", "quiz", "kurser", "teori"].map((name) => ({
    files: [`src/modules/${name}/**`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*", `!@/modules/${name}`, "@/app/*", "../../*"],
              message: "Moduler må kun bruge core og sig selv. Fælles kode hører til i src/core.",
            },
          ],
        },
      ],
    },
  })),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
