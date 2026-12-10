import Papa from 'papaparse';
import rules from '@/lib/rules';
import { requireUser } from '@/lib/supabase/server';
import { toDb } from '@/lib/mapping';

export const maxDuration = 300;

/** Traitement côté serveur : lit le CSV brut stocké, applique les règles, enregistre les contacts par lots. */
export async function POST(request, { params }) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const id = Number.parseInt((await params).id, 10);
  const body = await request.json().catch(() => ({}));
  const { data: imp, error } = await supabase.from('imports').select('*').eq('id', id).single();
  if (error || !imp) return Response.json({ error: 'Import introuvable' }, { status: 404 });

  const fail = async (msg) => { await supabase.from('imports').update({ status: 'erreur : ' + msg.slice(0, 200) }).eq('id', id); return Response.json({ error: msg }, { status: 500 }); };

  const { data: file, error: e2 } = await supabase.storage.from('raw-csv').download(imp.storage_path);
  if (e2) return fail('fichier brut illisible (' + e2.message + ')');
  const enc = body.encoding === 'windows-1252' ? 'windows-1252' : 'utf-8';
  const text = new TextDecoder(enc).decode(await file.arrayBuffer());
  const parsed = Papa.parse(text, { skipEmptyLines: false });
  let data = parsed.data;
  while (data.length && data[data.length - 1].every((v) => !String(v).trim())) data.pop();
  if (!data.length) return fail('fichier vide');
  const headers = data[0].map((h) => String(h).trim());
  const rows = data.slice(1);
  const map = body.mapping && typeof body.mapping === 'object' ? body.mapping : rules.autoMap(headers, rows.slice(0, 200));
  const selected = Array.isArray(body.selected) ? body.selected.filter((i) => Number.isInteger(i) && i >= 0 && i < rows.length) : rows.map((_, i) => i);

  await supabase.from('imports').update({ columns: Object.keys(map), status: 'traitement', rows_total: rows.length, rows_selected: selected.length, rows_processed: 0, rows_error: 0 }).eq('id', id);
  let done = 0, errors = 0;
  const CHUNK = 500;
  for (let s = 0; s < selected.length; s += CHUNK) {
    const batch = [];
    for (const i of selected.slice(s, s + CHUNK)) {
      try {
        const row = rows[i];
        if (!row || row.every((v) => !String(v).trim())) { errors++; continue; }
        const c = rules.buildContact(rules.rowObj(headers, map, row));
        c.imp = id;
        batch.push(toDb(c, { withRaw: true }));
      } catch { errors++; }
    }
    if (batch.length) {
      const { error: e3 } = await supabase.from('contacts').insert(batch, { defaultToNull: false });
      if (e3) { errors += batch.length; } else done += batch.length;
    }
    await supabase.from('imports').update({ rows_processed: done, rows_error: errors }).eq('id', id);
  }
  await supabase.from('imports').update({ status: errors && !done ? 'erreur' : 'règles appliquées', rows_processed: done, rows_error: errors }).eq('id', id);
  return Response.json({ ok: true, processed: done, errors });
}
