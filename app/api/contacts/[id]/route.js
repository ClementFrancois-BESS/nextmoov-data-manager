import { requireUser } from '@/lib/supabase/server';

/** Ligne brute d'origine et historique d'un contact (chargés à l'ouverture de la fiche). */
export async function GET(request, { params }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const id = Number.parseInt((await params).id, 10);
  const { data: c, error } = await auth.supabase.from('contacts').select('raw').eq('id', id).single();
  if (error) return Response.json({ error: error.message }, { status: 404 });
  const { data: hist } = await auth.supabase.from('contact_history').select('field,old_value,new_value,source,created_at').eq('contact_id', id).order('id');
  return Response.json({ raw: c.raw || {}, history: (hist || []).map((h) => ({ t: h.created_at, f: h.field, from: h.old_value, to: h.new_value, by: h.source })) });
}
