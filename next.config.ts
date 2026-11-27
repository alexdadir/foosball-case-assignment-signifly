import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Data is dynamic by default; pages stream live data inside <Suspense>.
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    instantInsights: {
      // Next 16.4's automatic dev-time instant-navigation validator fails to
      // resolve its own boundary module under pnpm + Turbopack ("Could not
      // find … PlaceValidationBoundaryBelowThisLevel in the React Client
      // Manifest"). Validate only segments that opt in via `export const instant`.
      validationLevel: "manual-warning",
    },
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
