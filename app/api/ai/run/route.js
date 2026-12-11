import rules from '@/lib/rules';
import { requireUser } from '@/lib/supabase/server';
import { toDb } from '@/lib/mapping';
import { pendingContacts, getAiSettings, fullContacts } from '@/lib/ai-data';
import { fetchPageText, snippetsFor, askClaude, checkCitation } from '@/lib/ai';

export const maxDuration = 300;

/** Traite quelques pages (par défaut 6) et rend la main : l'interface relance tant qu'il en reste, ce qui permet la pause. */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'Clé ANTHROPIC_API_KEY absente côté serveur' }, { status: 500 });
  const body = await request.json().catch(() => ({}));
  const importId = Number.isInteger(body.importId) ? body.importId : null;
  const maxPages = Math.min(Math.max(Number.parseInt(body.maxPages, 10) || 6, 1), 12);
  const cfg = await getAiSettings(supabase);

  let pending;
  try { pending = await pendingContacts(supabase, importId); } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
  const light = pending.groups.slice(0, maxPages);
  let batch;
  try {
    const full = new Map((await fullContacts(supabase, light.flatMap(([, g]) => g.map((c) => c.id)))).map((c) => [c.id, c]));
    batch = light.map(([url, g]) => [url, g.map((c) => full.get(c.id)).filter(Boolean)]).filter(([, g]) => g.length);
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
  const totals = { pages: 0, contacts: 0, updated: 0, input: 0, output: 0, cost: 0, errors: 0 };

  async function handle([url, group]) {
    const club = group[0].club;
    const now = new Date().toISOString();
    let run = { import_id: group[0].imp, page_url: url, contacts: group.length, model: cfg.model, created_by: user.id };
    const rows = [];
    try {
      const text = await fetchPageText(url);
      // Pages très chargées : on envoie les contacts par paquets de 25.
      for (let s = 0; s < group.length; s += 25) {
        const part = group.slice(s, s + 25);
        const snip = snippetsFor(text, part);
        const { results, usage } = await askClaude({ model: cfg.model, club, url, pageText: snip.text, found: snip.found, contacts: part });
        run.input_tokens = (run.input_tokens || 0) + (usage.input_tokens || 0);
        run.output_tokens = (run.output_tokens || 0) + (usage.output_tokens || 0);
        const byId = new Map(results.map((r) => [r.id, r]));
        for (const c of part) {
          const r = byId.get(c.id);
          const ok = r && checkCitation(r.citation, snip.text);
          const conf = r ? (ok ? r.confiance : Math.min(r.confiance, 40)) : 0;
          const ai = { aiDone: true, aiError: '', aiSource: url, aiConfidence: conf, aiEvidence: ok ? String(r.citation).slice(0, 300) : '', aiFootball: r ? (r.football === false && conf >= 60 ? false : true) : null, aiFn: null, aiCat: null };
          if (r && conf >= 50 && r.fonction !== 'Fonction inconnue') ai.aiFn = r.fonction;
          if (r && conf >= 50 && r.categorie !== 'Non déterminé') ai.aiCat = r.categorie;
          rules.applyAi(c, ai);
          rows.push({ id: c.id, ...toDb(c), ai_at: now });
          if (ai.aiFn || ai.aiCat || ai.aiFootball === false) run.updated = (run.updated || 0) + 1;
        }
      }
    } catch (e) {
      run.error = String(e.message).slice(0, 300);
      totals.errors++;
      for (const c of group) { rules.applyAi(c, { aiDone: true, aiError: run.error, aiSource: url }); rows.push({ id: c.id, ...toDb(c), ai_at: now }); }
    }
    if (cfg.price_in != null && cfg.price_out != null) run.cost = ((run.input_tokens || 0) * cfg.price_in + (run.output_tokens || 0) * cfg.price_out) / 1e6;
    if (rows.length) {
      const { error } = await supabase.from('contacts').upsert(rows, { onConflict: 'id', defaultToNull: false });
      if (error) run.error = (run.error ? run.error + ' · ' : '') + 'enregistrement : ' + error.message;
    }
    await supabase.from('ai_runs').insert(run, { defaultToNull: false });
    totals.pages++; totals.contacts += group.length; totals.updated += run.updated || 0;
    totals.input += run.input_tokens || 0; totals.output += run.output_tokens || 0; totals.cost += run.cost || 0;
  }

  // 3 pages en parallèle au plus, pour rester poli avec les sites des clubs et sous les limites de l'API.
  for (let s = 0; s < batch.length; s += 3) await Promise.all(batch.slice(s, s + 3).map(handle));

  // Coût cumulé par import.
  const imps = [...new Set(batch.flatMap(([, g]) => g.map((c) => c.imp)))].filter(Boolean);
  for (const id of imps) {
    const { data: tt } = await supabase.rpc('ai_totals', { p_import: id });
    if (tt) await supabase.from('imports').update({ ai_cost: Number(tt.page?.cost || 0) + Number(tt.web?.cost || 0) }).eq('id', id);
    await supabase.from('imports').update({ ai_cost: sum }).eq('id', id);
  }
  return Response.json({ ok: true, ...totals, remainingPages: Math.max(0, pending.groups.length - batch.length), remainingContacts: Math.max(0, pending.contacts.length - totals.contacts), model: cfg.model });
}
