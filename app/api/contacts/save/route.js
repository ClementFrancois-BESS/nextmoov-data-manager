import { requireUser } from '@/lib/supabase/server';
import { toDb } from '@/lib/mapping';

export const maxDuration = 120;

/** Enregistre les contacts modifiés dans l'interface, avec leur historique. */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const body = await request.json().catch(() => ({}));
  const list = Array.isArray(body.contacts) ? body.contacts.slice(0, 5000) : [];
  let saved = 0;
  for (let s = 0; s < list.length; s += 500) {
    const rows = list.slice(s, s + 500).filter((c) => Number.isInteger(c.id)).map((c) => ({ id: c.id, ...toDb(c) }));
    if (!rows.length) continue;
    const { error } = await supabase.from('contacts').upsert(rows, { onConflict: 'id', defaultToNull: false });
    if (error) return Response.json({ error: error.message, saved }, { status: 500 });
    saved += rows.length;
  }
  const hist = Array.isArray(body.history) ? body.history.slice(0, 5000)
    .filter((h) => Number.isInteger(h.contactId))
    .map((h) => ({ contact_id: h.contactId, field: String(h.f || '').slice(0, 100), old_value: h.from == null ? null : String(h.from).slice(0, 2000), new_value: h.to == null ? null : String(h.to).slice(0, 2000), source: String(h.by || '').slice(0, 200), created_by: user.id })) : [];
  if (hist.length) {
    const { error } = await supabase.from('contact_history').insert(hist);
    if (error) return Response.json({ error: error.message, saved }, { status: 500 });
  }
  return Response.json({ ok: true, saved, history: hist.length });
}
