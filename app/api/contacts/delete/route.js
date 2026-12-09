import { requireUser } from '@/lib/supabase/server';

/** Supprime des contacts de la base de travail. Le fichier CSV brut, lui, reste conservé dans le stockage. */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const ids = Array.isArray(body.ids) ? body.ids.filter(Number.isInteger).slice(0, 10000) : [];
  if (!ids.length) return Response.json({ ok: true, deleted: 0 });
  const { error } = await auth.supabase.from('contacts').delete().in('id', ids);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true, deleted: ids.length });
}
