const PRODUCTION_API_ORIGIN = 'https://api.bystrobarista.com';

export const API_RELAY_URL = 'https://app.bystrobarista.com/_api-relay';

// Replies from the RU server do not reach some of Vercel's egress IPs, so
// server-side code goes through the LT relay (infra/nginx-app-proxy.conf).
// The override (SUPABASE_SERVER_URL) can point it back at the API directly.
export function serverSupabaseUrl(publicUrl: string, override?: string): string {
  if (override) return override;
  return publicUrl.replace(/\/+$/, '') === PRODUCTION_API_ORIGIN ? API_RELAY_URL : publicUrl;
}
