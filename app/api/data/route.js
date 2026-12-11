import { requireUser } from '@/lib/supabase/server';
import { fromDb, SELECT_LIST } from '@/lib/mapping';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Toute la base de travail : imports et contacts (sans la ligne brute, chargée à la demande). */
export async function GET() {
  try { return await handler(); } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
}
async function handler() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const { data: imports, error: e1 } = await supabase.from('imports').select('*').order('id');
  if (e1) return Response.json({ error: e1.message }, { status: 500 });
  // Tranches d'identifiants lues en parallèle (6 à la fois) : 32 000 contacts en quelques secondes.
  const { data: lo } = await supabase.from('contacts').select('id').order('id').limit(1);
  const { data: hi } = await supabase.from('contacts').select('id').order('id', { ascending: false }).limit(1);
  const contacts = [];
  if (lo?.length) {
    const STEP = 1000, ranges = [];
    for (let a = lo[0].id; a <= hi[0].id; a += STEP) ranges.push([a, a + STEP - 1]);
    for (let s = 0; s < ranges.length; s += 6) {
      const parts = await Promise.all(ranges.slice(s, s + 6).map(async ([a, b]) => {
        const { data, error } = await supabase.from('contacts').select(SELECT_LIST).gte('id', a).lte('id', b).order('id').limit(STEP);
        if (error) throw new Error(error.message);
        return data;
      }));
      for (const d of parts) contacts.push(...d.map(fromDb));
    }
  }
  return Response.json({ imports, contacts });
}
