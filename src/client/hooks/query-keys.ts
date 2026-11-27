export const queryKeys = {
  list: ["tournaments"] as const,
  detail: (slug: string) => ["tournament", slug] as const,
  history: (slug: string) => ["tournament", slug, "history"] as const,
  session: (slug: string) => ["session", slug] as const,
};
