import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Færdselsstyrelsens modulplaner (PDF) læses fra disken, når en plan udfyldes.
  outputFileTracingIncludes: {
    "/api/modulplan/[studentId]": ["./src/modules/drift/modulplan/templates/*.pdf"],
    "/api/modulplan/proeve/[templateId]": ["./src/modules/drift/modulplan/templates/*.pdf"],
    "/kontor/forloeb/[id]/pdf/[templateId]": ["./src/modules/drift/modulplan/templates/*.pdf"],
  },
  // Cache Components er slået fra: næsten alle sider ligger bag login og er dynamiske,
  // og klassisk server-rendering holder login-tjekket enkelt.
  // Materialer og quiz er flyttet fra kontoret til arbejdsområdet Undervisning (19. dec. 2026).
  async redirects() {
    return [
      { source: "/kontor/materialer", destination: "/undervisning/materialer", permanent: false },
      { source: "/kontor/quiz/:path*", destination: "/undervisning/quiz/:path*", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
