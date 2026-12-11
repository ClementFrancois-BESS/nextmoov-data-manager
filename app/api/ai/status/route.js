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
  const { data: tt } = await supabase.rpc('ai_totals', { p_import: Number.isInteger(importId) ? importId : null });
  const pg = tt?.page || {};
  const t = { pages: +pg.pages || 0, contacts: +pg.contacts || 0, updated: +pg.updated || 0, input: +pg.input || 0, output: +pg.output || 0, cost: +pg.cost || 0, errors: +pg.errors || 0 };
  return Response.json({ pendingPages: p.groups.length, pendingContacts: p.contacts.length, leftAfterAi: leftAfterAi || 0, totals: t, settings: await getAiSettings(supabase), keyPresent: !!process.env.ANTHROPIC_API_KEY });
}
