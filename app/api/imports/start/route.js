import { requireUser } from '@/lib/supabase/server';

/** Crée l'import et renvoie une adresse d'envoi signée : le fichier va directement dans le stockage, sans passer par le serveur web. */
export async function POST(request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const body = await request.json().catch(() => ({}));
  const fileName = String(body.fileName || 'import.csv').slice(0, 200);
  const { data: imp, error } = await supabase.from('imports')
    .insert({ file_name: fileName, rows_total: Number(body.rowsTotal) || 0, rows_selected: Number(body.rowsSelected) || 0, status: 'envoi du fichier', created_by: user.id })
    .select().single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const safe = fileName.normalize('NFD').replace(/[^\w.\-]+/g, '_');
  const path = `${new Date().toISOString().slice(0, 10)}/${imp.id}-${safe}`;
  const { data: up, error: e2 } = await supabase.storage.from('raw-csv').createSignedUploadUrl(path);
  if (e2) return Response.json({ error: e2.message }, { status: 500 });
  await supabase.from('imports').update({ storage_path: path }).eq('id', imp.id);
  return Response.json({ importId: imp.id, path, signedUrl: up.signedUrl, token: up.token });
}
