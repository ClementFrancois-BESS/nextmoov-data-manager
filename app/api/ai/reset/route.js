import { requireUser } from '@/lib/supabase/server';

/** Remet dans la file de l'IA les contacts qu'elle a déjà lus mais qui restent à vérifier (jamais ceux traités à la main). */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  let q = auth.supabase.from('contacts').update({ ai_done: false, ai_error: '' }, { count: 'exact' })
    .eq('ai_done', true).eq('manual', false).eq('status', 'v').is('merged_into', null);
  if (Number.isInteger(b.importId)) q = q.eq('import_id', b.importId);
  const { error, count } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true, requeued: count || 0 });
}
