/**
 * needsWebsite: true for a client that never finished setup and has no website,
 * which is how a paid checkout creates one. Pure. first-run.js applies the same
 * rule before it writes.
 */
export function needsWebsite(client: { onboarding_complete?: boolean; brand_website: string | null; category?: string | null } | null): boolean {
  return !!client && client.onboarding_complete === false && !client.brand_website?.trim() && client.category !== 'research'
}
