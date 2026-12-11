import { fromDb, SELECT_LIST } from '@/lib/mapping';

/** Lecture par pages sur l'id (plus de décalage croissant) : tient sur 50 000 contacts. */
async function scan(build, cols) {
  const out = [];
  let last = 0;
  for (;;) {
    const { data, error } = await build(cols).gt('id', last).order('id').limit(1000);
    if (error) throw new Error(error.message);
    out.push(...data);
    if (data.length < 1000) break;
    last = data[data.length - 1].id;
  }
  return out;
}

/** Récupère les fiches complètes de quelques contacts. */
export async function fullContacts(supabase, ids) {
  const out = [];
  for (let s = 0; s < ids.length; s += 200) {
    const { data, error } = await supabase.from('contacts').select(SELECT_LIST).in('id', ids.slice(s, s + 200));
    if (error) throw new Error(error.message);
    out.push(...data.map(fromDb));
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Contacts encore à faire lire : à vérifier ou incertains, sans décision manuelle, avec une page source.
 *  Version légère (id, page, club) : les fiches complètes ne sont chargées que pour le lot traité. */
export async function pendingContacts(supabase, importId) {
  const rows = await scan((cols) => {
    let q = supabase.from('contacts').select(cols)
      .eq('ai_done', false).eq('manual', false).is('merged_into', null)
      .or('status.eq.v,needs_ai.eq.true').neq('source', '');
    if (importId) q = q.eq('import_id', importId);
    return q;
  }, 'id,source,club,import_id');
  const contacts = rows.map((r) => ({ id: r.id, source: r.source, club: r.club, imp: r.import_id }));
  const groups = new Map();
  for (const c of contacts) { if (!groups.has(c.source)) groups.set(c.source, []); groups.get(c.source).push(c); }
  return { contacts, groups: [...groups.entries()] };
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

/** Contacts du périmètre pas encore cherchés sur internet, sans décision manuelle (colonnes utiles au tri seulement). */
const POOL_COLS = 'id,import_id,club,pays,source,status,fn,cat,etype,ptype,low_rel,web_mail,ai_done,needs_ai';
export async function searchPool(supabase, importId) {
  const rows = await scan((cols) => {
    let q = supabase.from('contacts').select(cols)
      .eq('srch_done', false).eq('manual', false).is('merged_into', null).in('status', ['q', 'v']);
    if (importId) q = q.eq('import_id', importId);
    return q;
  }, POOL_COLS);
  return rows.map((r) => ({ id: r.id, imp: r.import_id, club: r.club, pays: r.pays, source: r.source, status: r.status, fn: r.fn, cat: r.cat, etype: r.etype, ptype: r.ptype, lowRel: r.low_rel, webMail: r.web_mail, aiDone: r.ai_done, needsAI: r.needs_ai }));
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
