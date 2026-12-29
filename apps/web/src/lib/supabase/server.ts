import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { STABLE_STORAGE_KEY } from "@bystrobarista/core/config/authStorage";
import { SERVER_SUPABASE_URL } from "@/lib/serverSupabase";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

export function createSupabaseServerClient() {
  const cookieStore = cookies();
  return createServerClient(
    SERVER_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Pin the cookie name to the project-stable key the browser client
      // writes (see src/platform/storage.ts). Without this @supabase/ssr
      // derives the name from the URL's project ref, which breaks when the
      // browser talked to the RU proxy.
      // The browser side is plain supabase-js over our own cookie storage
      // (src/platform/storage.ts), which expects JSON. @supabase/ssr defaults
      // to writing "base64-…" values, which that storage cannot parse — every
      // server-side session write (OAuth callbacks, token refresh in the
      // middleware) silently logged the browser out. Keep the wire format raw.
      cookieEncoding: "raw",
      cookieOptions: { name: STABLE_STORAGE_KEY },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — middleware refreshes the session.
          }
        },
      },
    },
  );
}
