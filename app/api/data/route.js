import { requireUser } from '@/lib/supabase/server';
import { fromDb, SELECT_LIST } from '@/lib/mapping';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Toute la base de travail : imports et contacts (sans la ligne brute, chargée à la demande). */
export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const { data: imports, error: e1 } = await supabase.from('imports').select('*').order('id');
  if (e1) return Response.json({ error: e1.message }, { status: 500 });
  const contacts = [];
  const PAGE = 1000;
  let last = 0;
  for (;;) {
    const { data, error } = await supabase.from('contacts').select(SELECT_LIST).gt('id', last).order('id').limit(PAGE);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    contacts.push(...data.map(fromDb));
    if (data.length < PAGE) break;
    last = data[data.length - 1].id;
  }
  return Response.json({ imports, contacts });
}
