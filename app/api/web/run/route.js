import rules from '@/lib/rules';
import { requireUser } from '@/lib/supabase/server';
import { toDb } from '@/lib/mapping';
import { getAiSettings, searchPool, searchCandidates, groupByClub, fullContacts } from '@/lib/ai-data';
import { searchClub, verify } from '@/lib/web';

export const maxDuration = 300;

/** Traite quelques clubs puis rend la main : l'interface relance tant qu'il en reste (pause possible). */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'Clé ANTHROPIC_API_KEY absente côté serveur' }, { status: 500 });
  const b = await request.json().catch(() => ({}));
  const imp = Number.isInteger(b.importId) ? b.importId : null;
  const modes = { fn: b.fn !== false, mail: !!b.mail };
  if (!modes.fn && !modes.mail) return Response.json({ error: 'Aucun type de recherche choisi' }, { status: 400 });
  const maxGroups = Math.min(Math.max(Number.parseInt(b.maxGroups, 10) || 4, 1), 8);
  const cfg = await getAiSettings(supabase);
  let cands;
  try { cands = searchCandidates(await searchPool(supabase, imp), modes); } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
  const groups = groupByClub(cands);
  let batch;
  try {
    const light = groups.slice(0, maxGroups);
    const full = new Map((await fullContacts(supabase, light.flat().map((c) => c.id))).map((c) => [c.id, c]));
    batch = light.map((g) => g.map((c) => full.get(c.id)).filter(Boolean)).filter((g) => g.length);
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
  const pageCache = new Map();
  const tot = { groups: 0, contacts: 0, updated: 0, emails: 0, input: 0, output: 0, searches: 0, cost: 0, errors: 0 };

  async function handle(group) {
    const now = new Date().toISOString();
    const run = { kind: 'web', import_id: group[0].imp, page_url: 'recherche : ' + group[0].club, contacts: group.length, model: cfg.model, created_by: user.id, updated: 0, input_tokens: 0, output_tokens: 0, searches: 0 };
    const rows = [];
    try {
      const site = group.map((c) => c.source).find(Boolean) || '';
      const res = await searchClub({ model: cfg.model, club: group[0].club, pays: group[0].pays, site, contacts: group, wantEmail: modes.mail });
      run.input_tokens = res.usage.input; run.output_tokens = res.usage.output; run.searches = res.usage.searches;
      let clubHost = '';
      try { clubHost = new URL(site).hostname.replace(/^www\./, ''); } catch { /* pas de site connu */ }
      const byId = new Map(res.results.map((r) => [r.id, r]));
      for (const c of group) {
        const r = byId.get(c.id);
        const out = { srchDone: true, srchError: '', srchFn: null, srchCat: null, srchFootball: null, srchConfidence: 0, srchEvidence: '', srchSource: '', srchEmail: '' };
        if (r && r.source_url) {
          const v = await verify(r, { urls: res.urls, cited: res.cited, pageCache, clubSite: clubHost });
          if (v.ok) {
            const conf = Math.max(0, Math.min(100, r.confiance | 0));
            Object.assign(out, { srchSource: String(r.source_url).slice(0, 500), srchConfidence: conf, srchEvidence: v.citeOk ? String(r.citation).slice(0, 300) : '' });
            if (v.citeOk && conf >= 60 && r.fonction !== 'Fonction inconnue') out.srchFn = r.fonction;
            if (v.citeOk && conf >= 60 && r.categorie !== 'Non déterminé') out.srchCat = r.categorie;
            if (v.citeOk && r.football === false && conf >= 70) out.srchFootball = false;
            if (modes.mail && v.emailOk) { out.srchEmail = v.email; tot.emails++; }
          } else out.srchError = 'réponse écartée : ' + v.why;
        } else out.srchError = 'rien trouvé';
        rules.applySearch(c, out);
        rows.push({ id: c.id, ...toDb(c), srch_at: now });
        if (out.srchFn || out.srchCat || out.srchFootball === false || out.srchEmail) run.updated++;
      }
    } catch (e) {
      run.error = String(e.message).slice(0, 300);
      tot.errors++;
      // Erreur d'API (quota, réseau) : les contacts restent dans la file pour un prochain passage.
    }
    if (cfg.price_in != null && cfg.price_out != null && cfg.price_search != null) run.cost = (run.input_tokens * cfg.price_in + run.output_tokens * cfg.price_out) / 1e6 + run.searches * cfg.price_search;
    if (rows.length) {
      const { error } = await supabase.from('contacts').upsert(rows, { onConflict: 'id', defaultToNull: false });
      if (error) run.error = (run.error ? run.error + ' · ' : '') + 'enregistrement : ' + error.message;
    }
    await supabase.from('ai_runs').insert(run, { defaultToNull: false });
    tot.groups++; tot.contacts += rows.length; tot.updated += run.updated;
    tot.input += run.input_tokens; tot.output += run.output_tokens; tot.searches += run.searches; tot.cost += run.cost || 0;
  }

  for (let s = 0; s < batch.length; s += 4) await Promise.all(batch.slice(s, s + 4).map(handle));
  const imps = [...new Set(batch.map((g) => g[0].imp))].filter(Boolean);
  for (const id of imps) {
    const { data } = await supabase.from('ai_runs').select('cost').eq('import_id', id);
    await supabase.from('imports').update({ ai_cost: (data || []).reduce((a, r) => a + Number(r.cost || 0), 0) }).eq('id', id);
  }
  // Si tout le lot a échoué (erreur d'API), on arrête la boucle de l'interface plutôt que de recommencer sans fin.
  const stalled = tot.groups > 0 && tot.errors === tot.groups;
  return Response.json({ ok: true, ...tot, stalled, remainingGroups: Math.max(0, groups.length - (stalled ? 0 : batch.length)), remainingContacts: Math.max(0, cands.length - tot.contacts) });
}
