import { serverSupabaseUrl } from "@bystrobarista/core/config/serverSupabaseUrl";

export const SERVER_SUPABASE_URL: string = serverSupabaseUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVER_URL,
);
