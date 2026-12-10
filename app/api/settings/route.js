import { requireUser } from '@/lib/supabase/server';

/** Réglages IA : modèle et tarifs saisis par l'utilisateur (jamais inscrits dans le code). */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const b = await request.json().catch(() => ({}));
  const num = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? null : +v);
  const { data: cur } = await auth.supabase.from('settings').select('value').eq('key', 'ai').maybeSingle();
  const today = new Date().toISOString().slice(0, 10);
  const value = {
    ...(cur?.value || {}),
    provider: 'anthropic',
    model: String(b.model || '').trim().slice(0, 100) || 'claude-haiku-5-5',
    price_in: num(b.price_in), price_out: num(b.price_out),
    currency: b.currency === 'EUR' ? 'EUR' : 'USD',
    prices_checked: today,
  };
  if ('price_search' in b) { value.price_search = num(b.price_search); value.price_search_checked = today; }
  const { error } = await auth.supabase.from('settings').upsert({ key: 'ai', value, updated_at: new Date().toISOString() });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true, value });
}
