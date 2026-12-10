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


const UNKNOWN_FN = new Set(['Fonction inconnue', 'Autre fonction']);
const isPageCandidate = (c) => !c.aiDone && !!c.source && (c.status === 'v' || c.needsAI);
const isHard = (c) => c.etype === 'hors football' || c.ptype === 'factice';
export const needsFnSearch = (c) => c.status === 'v' && !isHard(c) && !c.lowRel && (UNKNOWN_FN.has(c.fn) || c.cat === 'Non déterminé');
export const needsMailSearch = (c) => (c.status === 'q' || c.status === 'v') && !!c.webMail;

/** Contacts du périmètre pas encore cherchés sur internet, sans décision manuelle. */
export async function searchPool(supabase, importId) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('contacts').select(SELECT_LIST)
      .eq('srch_done', false).eq('manual', false).is('merged_into', null).in('status', ['q', 'v'])
      .order('id').range(from, from + 999);
    if (importId) q = q.eq('import_id', importId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    out.push(...data.map(fromDb));
    if (data.length < 1000) break;
  }
  return out;
}

/** Candidats à la recherche : la lecture de la page source passe d'abord, elle coûte cent fois moins. */
export function searchCandidates(pool, { fn = true, mail = false } = {}) {
  return pool.filter((c) => !isPageCandidate(c) && ((fn && needsFnSearch(c)) || (mail && needsMailSearch(c))));
}

export function groupByClub(list, size = 4) {
  const m = new Map();
  for (const c of list) { const k = c.club + '|' + c.pays; if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  const out = [];
  for (const g of m.values()) for (let s = 0; s < g.length; s += size) out.push(g.slice(s, s + size));
  return out;
}

/** Coût par contact : mesuré sur les traitements déjà faits quand il y en a assez, sinon valeur par défaut annoncée comme telle. */
export async function unitCosts(supabase, cfg) {
  const { data: runs } = await supabase.from('ai_runs').select('kind,contacts,input_tokens,output_tokens,searches');
  const agg = { page: { c: 0, i: 0, o: 0, s: 0 }, web: { c: 0, i: 0, o: 0, s: 0 } };
  for (const r of runs || []) { const a = agg[r.kind === 'web' ? 'web' : 'page']; a.c += r.contacts || 0; a.i += r.input_tokens || 0; a.o += r.output_tokens || 0; a.s += r.searches || 0; }
  const pin = cfg.price_in, pout = cfg.price_out, ps = cfg.price_search;
  const tok = (i, o) => (pin == null || pout == null ? null : (i * pin + o * pout) / 1e6);
  const page = agg.page.c >= 50
    ? { cost: tok(agg.page.i / agg.page.c, agg.page.o / agg.page.c), basis: 'mesuré sur ' + agg.page.c + ' contacts déjà lus' }
    : { cost: tok(1100, 80), basis: 'valeur par défaut (≈ 1 100 tokens par contact)' };
  const web = agg.web.c >= 20
    ? { cost: tok(agg.web.i / agg.web.c, agg.web.o / agg.web.c) == null || ps == null ? null : tok(agg.web.i / agg.web.c, agg.web.o / agg.web.c) + (agg.web.s / agg.web.c) * ps, basis: 'mesuré sur ' + agg.web.c + ' contacts déjà recherchés' }
    : { cost: ps == null || tok(1, 1) == null ? null : ps + tok(15000, 500), basis: 'valeur par défaut (1 recherche et ≈ 15 000 tokens par contact)' };
  return { page, web };
}
