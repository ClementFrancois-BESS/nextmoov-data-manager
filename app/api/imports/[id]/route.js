import { requireUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Avancement d'un import (lignes traitées, en erreur, statut). */
export async function GET(request, { params }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const id = Number.parseInt((await params).id, 10);
  const { data, error } = await auth.supabase.from('imports').select('id,status,rows_total,rows_selected,rows_processed,rows_error').eq('id', id).single();
  if (error) return Response.json({ error: error.message }, { status: 404 });
  return Response.json(data);
}
