import { fromDb, SELECT_LIST } from '@/lib/mapping';

/** Contacts encore à enrichir : à vérifier ou incertains, sans décision manuelle, avec une page source. */
export async function pendingContacts(supabase, importId) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('contacts').select(SELECT_LIST)
      .eq('ai_done', false).eq('manual', false).is('merged_into', null)
      .or('status.eq.v,needs_ai.eq.true').neq('source', '')
      .order('id').range(from, from + 999);
    if (importId) q = q.eq('import_id', importId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    out.push(...data.map(fromDb));
    if (data.length < 1000) break;
  }
  const groups = new Map();
  for (const c of out) { const k = c.source; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  return { contacts: out, groups: [...groups.entries()] };
}

export async function getAiSettings(supabase) {
  const { data } = await supabase.from('settings').select('value').eq('key', 'ai').maybeSingle();
  return { provider: 'anthropic', model: process.env.AI_MODEL || 'claude-haiku-5-5', price_in: null, price_out: null, currency: 'USD', ...(data?.value || {}) };
}

