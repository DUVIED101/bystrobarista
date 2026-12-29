import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { STABLE_STORAGE_KEY } from "@bystrobarista/core/config/authStorage";
import { SERVER_SUPABASE_URL } from "@/lib/serverSupabase";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

// Route-handler client bound to an explicit response: session cookies land
// on the redirect we return, without relying on cookies().set() being merged
// into it. Same cookie-name pinning as server.ts / middleware.
export function createSupabaseRouteClient(
  request: NextRequest,
  response: NextResponse,
) {
  return createServerClient(
    SERVER_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // The browser side is plain supabase-js over our own cookie storage
      // (src/platform/storage.ts), which expects JSON. @supabase/ssr defaults
      // to writing "base64-…" values, which that storage cannot parse — every
      // server-side session write (OAuth callbacks, token refresh in the
      // middleware) silently logged the browser out. Keep the wire format raw.
      cookieEncoding: "raw",
      cookieOptions: { name: STABLE_STORAGE_KEY },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
}
