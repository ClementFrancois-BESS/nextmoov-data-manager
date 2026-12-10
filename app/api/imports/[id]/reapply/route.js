import rules from '@/lib/rules';
import { requireUser } from '@/lib/supabase/server';
import { toDb } from '@/lib/mapping';

export const maxDuration = 300;

/** Réapplique les règles actuelles aux contacts d'un import, à partir de leur ligne brute.
    Les décisions manuelles (statut, validation, fonction ou catégorie saisies à la main, fusions) sont conservées. */
export async function POST(request, { params }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const id = Number.parseInt((await params).id, 10);
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('contacts')
      .select('id,raw,manual,validated,status,fn,fn_rule,cat,cat_why,not_dup,merged_into,ai_done,ai_fn,ai_cat,ai_football,ai_confidence,ai_evidence,ai_source,ai_error,srch_done,srch_fn,srch_cat,srch_football,srch_confidence,srch_evidence,srch_source,srch_email,srch_error')
      .eq('import_id', id).order('id').range(from, from + 999);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    rows.push(...data);
    if (data.length < 1000) break;
  }
  if (!rows.length) return Response.json({ ok: true, updated: 0 });
  const headers = Object.keys(rows[0].raw || {});
  const values = rows.map((r) => headers.map((h) => (r.raw || {})[h] ?? ''));
  const map = rules.autoMap(headers, values.slice(0, 200));
  const out = rows.map((r, i) => {
    const c = rules.buildContact(rules.rowObj(headers, map, values[i]));
    Object.assign(c, { aiDone: false, aiFn: null, aiCat: null, aiFootball: null, aiConfidence: null, aiEvidence: '', aiSource: '', aiError: '', srchDone: false, srchFn: null, srchCat: null, srchFootball: null, srchConfidence: null, srchEvidence: '', srchSource: '', srchEmail: '', srchError: '' });
    if (r.ai_done) rules.applyAi(c, { aiDone: true, aiFn: r.ai_fn, aiCat: r.ai_cat, aiFootball: r.ai_football, aiConfidence: r.ai_confidence, aiEvidence: r.ai_evidence, aiSource: r.ai_source, aiError: r.ai_error });
    if (r.srch_done) rules.applySearch(c, { srchDone: true, srchFn: r.srch_fn, srchCat: r.srch_cat, srchFootball: r.srch_football, srchConfidence: r.srch_confidence, srchEvidence: r.srch_evidence, srchSource: r.srch_source, srchEmail: r.srch_email, srchError: r.srch_error });
    if (r.fn_rule === 'saisie manuelle') { c.fn = r.fn; c.fnRule = r.fn_rule; }
    if (r.cat_why === 'saisie manuelle') { c.cat = r.cat; c.catWhy = r.cat_why; }
    if (r.fn_rule === 'saisie manuelle' || r.cat_why === 'saisie manuelle') rules.qualify(c);
    if (r.manual) { c.manual = true; c.status = r.status; }
    c.validated = !!r.validated;
    c.notDup = r.not_dup || [];
    c.merged = r.merged_into;
    c.imp = id;
    return { id: r.id, ...toDb(c) };
  });
  for (let s = 0; s < out.length; s += 500) {
    const { error } = await supabase.from('contacts').upsert(out.slice(s, s + 500), { onConflict: 'id', defaultToNull: false });
    if (error) return Response.json({ error: error.message }, { status: 500 });
  }
  await supabase.from('imports').update({ status: 'règles réappliquées', columns: Object.keys(map) }).eq('id', id);
  return Response.json({ ok: true, updated: out.length, mapping: map });
}
