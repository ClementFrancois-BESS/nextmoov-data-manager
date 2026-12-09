import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function POST(request) {
  const { email } = await request.json().catch(() => ({}));
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return Response.json({ error: 'Adresse email invalide' }, { status: 400 });
  // Liste blanche vérifiée avant tout envoi : aucune adresse inconnue ne reçoit de lien.
  const { data, error } = await supabaseAdmin().from('allowed_users').select('email').eq('email', clean).maybeSingle();
  if (error) return Response.json({ error: 'Vérification impossible, réessayez.' }, { status: 500 });
  if (!data) return Response.json({ error: "Cette adresse n'est pas autorisée." }, { status: 403 });
  const supabase = await supabaseServer();
  const origin = new URL(request.url).origin;
  const { error: e2 } = await supabase.auth.signInWithOtp({ email: clean, options: { emailRedirectTo: origin + '/auth/callback' } });
  if (e2) return Response.json({ error: "Envoi impossible : " + e2.message }, { status: 500 });
  return Response.json({ ok: true });
}
