import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Client Supabase lié à la session de l'utilisateur (les règles d'accès de la base s'appliquent). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* appelé depuis un rendu serveur : ignoré */ } },
    },
  });
}

/** Vérifie la session et la liste blanche ; renvoie { supabase, user } ou une réponse d'erreur. */
export async function requireUser() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: Response.json({ error: 'Non connecté' }, { status: 401 }) };
  const { data } = await supabase.from('allowed_users').select('email').limit(1);
  if (!data || !data.length) return { error: Response.json({ error: 'Accès non autorisé' }, { status: 403 }) };
  return { supabase, user };
}
