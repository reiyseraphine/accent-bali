import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import type { AstroCookies } from 'astro';

const URL = import.meta.env.PUBLIC_SUPABASE_URL;
const ANON = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

/** Client untuk request Astro (baca/tulis session lewat cookie). */
export function supabaseServer(cookies: AstroCookies) {
  return createServerClient(URL, ANON, {
    cookies: {
      get: (key) => cookies.get(key)?.value,
      set: (key, value, options: CookieOptions) =>
        cookies.set(key, value, { ...options, path: '/' }),
      remove: (key, options: CookieOptions) =>
        cookies.delete(key, { ...options, path: '/' }),
    },
  });
}

/** Client untuk request Hono (Web standard Request/Headers). */
export function supabaseFromRequest(request: Request, resHeaders: Headers) {
  return createServerClient(URL, ANON, {
    cookies: {
      get: (key) => {
        const cookie = request.headers.get('cookie') ?? '';
        const match = cookie.match(new RegExp(`(?:^|; )${key}=([^;]*)`));
        return match ? decodeURIComponent(match[1]) : undefined;
      },
      set: (key, value, options: CookieOptions) => {
        resHeaders.append(
          'set-cookie',
          `${key}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${options.maxAge ?? 60 * 60 * 24 * 7}`,
        );
      },
      remove: (key) => {
        resHeaders.append('set-cookie', `${key}=; Path=/; Max-Age=0`);
      },
    },
  });
}

/** Service-role client: hanya dipakai di server untuk upload storage & admin task. */
export const supabaseAdmin = createClient(
  URL,
  import.meta.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

export const BUCKET = 'portfolio';
