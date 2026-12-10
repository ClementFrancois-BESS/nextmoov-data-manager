import { requireUser } from '@/lib/supabase/server';
import { pendingContacts, getAiSettings, searchPool, searchCandidates, unitCosts } from '@/lib/ai-data';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Estimation avant lancement : lecture des pages sources, puis recherche internet. */
export async function GET(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const sp = new URL(request.url).searchParams;
  const importId = Number.parseInt(sp.get('import') || '', 10);
  const imp = Number.isInteger(importId) ? importId : null;
  const cfg = await getAiSettings(supabase);
  const [p, pool, unit] = await Promise.all([pendingContacts(supabase, imp), searchPool(supabase, imp), unitCosts(supabase, cfg)]);
  const fnNow = searchCandidates(pool, { fn: true }).length;
  const mailNow = searchCandidates(pool, { fn: false, mail: true }).length;
  // Part des contacts lus qui restent à vérifier après la lecture de leur page (mesurée, sinon 1 = pire cas).
  const { count: read } = await supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('ai_done', true);
  const { count: left } = await supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('ai_done', true).eq('status', 'v');
  const ratio = read >= 50 ? left / read : 1;
  const fnLikely = Math.round(fnNow + p.contacts.length * ratio);
  const fnMax = fnNow + p.contacts.length;
  const c = (n, u) => (u == null ? null : n * u);
  return Response.json({
    currency: cfg.currency, model: cfg.model,
    page: { contacts: p.contacts.length, pages: p.groups.length, unit: unit.page.cost, basis: unit.page.basis, cost: c(p.contacts.length, unit.page.cost) },
    web: {
      unit: unit.web.cost, basis: unit.web.basis,
      fnNow, fnLikely, fnMax, ratio: read >= 50 ? ratio : null,
      costLikely: c(fnLikely, unit.web.cost), costMax: c(fnMax, unit.web.cost),
      mail: mailNow, costMail: c(mailNow, unit.web.cost),
    },
    priceMissing: cfg.price_in == null || cfg.price_out == null || cfg.price_search == null,
  });
}
