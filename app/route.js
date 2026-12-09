import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Page principale : l'interface, servie uniquement aux utilisateurs connectés et autorisés. */
export async function GET(request) {
  const auth = await requireUser();
  if (auth.error) {
    return Response.redirect(new URL(auth.error.status === 403 ? '/login?e=refus' : '/login', request.url), 303);
  }
  const html = readFileSync(join(process.cwd(), 'ui', 'index.html'), 'utf8')
    .replace('__USER_EMAIL__', String(auth.user.email || '').replace(/[<>&"']/g, ''));
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
