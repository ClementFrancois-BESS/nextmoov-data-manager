import { requireUser } from '@/lib/supabase/server';
import { pendingContacts, getAiSettings } from '@/lib/ai-data';

export const dynamic = 'force-dynamic';

/** Ce qui reste à enrichir et ce que l'IA a déjà coûté. */
export async function GET(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const importId = Number.parseInt(new URL(request.url).searchParams.get('import') || '', 10);
  const p = await pendingContacts(supabase, Number.isInteger(importId) ? importId : null);
  let lq = supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('ai_done', true).eq('manual', false).eq('status', 'v').is('merged_into', null);
  if (Number.isInteger(importId)) lq = lq.eq('import_id', importId);
  const { count: leftAfterAi } = await lq;
  const { data: runs } = await supabase.from('ai_runs').select('kind,input_tokens,output_tokens,cost,contacts,updated,error');
  const t = (runs || []).filter((r) => r.kind !== 'web').reduce((a, r) => ({ pages: a.pages + 1, contacts: a.contacts + r.contacts, updated: a.updated + r.updated, input: a.input + r.input_tokens, output: a.output + r.output_tokens, cost: a.cost + Number(r.cost || 0), errors: a.errors + (r.error ? 1 : 0) }), { pages: 0, contacts: 0, updated: 0, input: 0, output: 0, cost: 0, errors: 0 });
  return Response.json({ pendingPages: p.groups.length, pendingContacts: p.contacts.length, leftAfterAi: leftAfterAi || 0, totals: t, settings: await getAiSettings(supabase), keyPresent: !!process.env.ANTHROPIC_API_KEY });
}
