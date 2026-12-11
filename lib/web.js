// Recherche internet : pour les contacts encore incomplets, Claude cherche sur le web
// la fonction, la catégorie, l'appartenance au football et, sur demande, l'email nominatif.
// Chaque information doit venir d'une page trouvée par la recherche et être retrouvée dans cette page.
import rules from '@/lib/rules';
import { fetchPageText, checkCitation, asList } from '@/lib/ai';

const SYSTEM = `Tu complètes des fiches de contacts de clubs de football pour NEXTMOOV, une plateforme qui aide des footballeurs à trouver un club.
Pour chaque contact, fais au plus une recherche sur internet (site du club, fédération, ligue, district, presse locale), puis enregistre le résultat avec l'outil enregistrer_recherche.
Pour chaque contact :
- fonction : sa fonction actuelle dans ce club, dans la nomenclature imposée ; « Fonction inconnue » si rien de sûr ;
- categorie : l'équipe concernée ; « Non déterminé » si rien de sûr ; moins de 14 ans (U13 à U6) = « École de foot » ;
- football : false si la personne relève d'une autre section sportive, d'un fan-club, ou d'un rôle sans lien avec le sportif ni la direction (presse, sécurité, billetterie, marketing, comptabilité, restauration…) ; true sinon ;
- email : seulement si demandé, l'adresse email nominative de cette personne telle qu'elle est écrite sur la page source ; sinon "" ;
- source_url : l'adresse exacte de la page trouvée par ta recherche qui prouve l'information ; "" si tu n'as rien trouvé ;
- citation : un extrait exact et court (20 mots maximum) de cette page, qui contient le nom de la personne ou son rôle ;
- confiance : de 0 à 100.
Règles absolues : n'invente jamais ; une homonymie dans un autre club ne compte pas ; si la page date de plusieurs saisons, baisse la confiance ; si tu ne trouves rien, renvoie « Fonction inconnue », « Non déterminé », source_url vide et confiance 0.
Traduis les titres étrangers : Trainer/Træner = Entraîneur, Sportschef/Sportdirektor = Directeur sportif, Jugendleiter/Ungdomsformand = Responsable jeunes, Vorsitzender/Formand = Président, Teammanager/Betreuer/Holdleder = Responsable de catégorie.`;

function saveTool() {
  return {
    name: 'enregistrer_recherche',
    description: 'Enregistre le résultat de la recherche pour chaque contact.',
    input_schema: {
      type: 'object',
      properties: {
        resultats: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              fonction: { type: 'string', enum: rules.FUNCS },
              categorie: { type: 'string', enum: rules.CATS },
              football: { type: 'boolean' },
              email: { type: 'string' },
              source_url: { type: 'string' },
              citation: { type: 'string' },
              confiance: { type: 'integer', minimum: 0, maximum: 100 },
            },
            required: ['id', 'fonction', 'categorie', 'football', 'email', 'source_url', 'citation', 'confiance'],
          },
        },
      },
      required: ['resultats'],
    },
  };
}

function describe(c, wantEmail) {
  const known = [c.fnRaw && 'fonction écrite : ' + c.fnRaw, c.fn && c.fn !== 'Fonction inconnue' && 'fonction actuelle : ' + c.fn, c.cat && c.cat !== 'Non déterminé' && 'catégorie : ' + c.cat, c.email && 'email connu : ' + c.email, c.phone && 'téléphone connu : ' + c.phone, c.source && 'page d\'origine : ' + c.source].filter(Boolean).join(' ; ');
  const need = [];
  if (c.fn === 'Fonction inconnue' || c.fn === 'Autre fonction') need.push('fonction');
  if (c.cat === 'Non déterminé') need.push('catégorie');
  if (wantEmail && c.etype !== 'nominatif') need.push('email nominatif');
  if (!need.length) need.push('confirmer la fonction');
  return `- id ${c.id} : ${c.nom || '(sans nom)'} · ${known || 'aucune autre information'} · à trouver : ${need.join(', ')}`;
}

async function call(body) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('API IA : ' + (j.error?.message || 'HTTP ' + r.status));
  return j;
}

/** Une requête par club (4 contacts au plus) ; une recherche au plus par contact. */
export async function searchClub({ model, club, pays, site, contacts, wantEmail }) {
  const user = `Club : ${club}${pays ? ' (' + pays + ')' : ''}${site ? ' · site connu : ' + site : ''}\nContacts à compléter :\n${contacts.map((c) => describe(c, wantEmail)).join('\n')}\n${wantEmail ? '' : 'Ne cherche pas d\'email : renvoie email "".'}`;
  const tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: contacts.length }, saveTool()];
  const messages = [{ role: 'user', content: user }];
  const usage = { input: 0, output: 0, searches: 0 };
  const urls = new Set();
  const cited = [];
  let results = null;
  for (let turn = 0; turn < 4 && !results; turn++) {
    const forced = turn > 0 && messages[messages.length - 1].role === 'user' && messages.length > 1;
    const j = await call({ model, max_tokens: 3000, system: SYSTEM, tools, ...(forced ? { tool_choice: { type: 'tool', name: 'enregistrer_recherche' } } : {}), messages });
    usage.input += j.usage?.input_tokens || 0;
    usage.output += j.usage?.output_tokens || 0;
    usage.searches += j.usage?.server_tool_use?.web_search_requests || 0;
    for (const b of j.content || []) {
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x.url) urls.add(normUrl(x.url));
      if (b.type === 'text' && Array.isArray(b.citations)) for (const ci of b.citations) if (ci.cited_text) cited.push({ url: normUrl(ci.url || ''), text: ci.cited_text });
      if (b.type === 'tool_use' && b.name === 'enregistrer_recherche') results = asList(b.input?.resultats);
    }
    if (results) break;
    messages.push({ role: 'assistant', content: j.content });
    if (j.stop_reason === 'pause_turn') continue; // la recherche continue côté serveur
    messages.push({ role: 'user', content: 'Enregistre maintenant le résultat de chaque contact avec l\'outil enregistrer_recherche, sans nouvelle recherche.' });
  }
  return { results: results || [], usage, urls, cited };
}

export function normUrl(u) {
  try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase(); } catch { return String(u || '').toLowerCase(); }
}

/** Vérifie une réponse : la page doit venir de la recherche (ou du club) et contenir la citation ou l'email. */
export async function verify(r, { urls, cited, pageCache, clubSite }) {
  const src = String(r.source_url || '').trim();
  if (!src || !/^https?:\/\//i.test(src)) return { ok: false, why: 'aucune source' };
  const n = normUrl(src);
  let host = '';
  try { host = new URL(src).hostname.replace(/^www\./, ''); } catch { /* adresse illisible */ }
  const fromSearch = urls.has(n) || [...urls].some((u) => u.startsWith(host + '/') && host);
  const fromClub = clubSite && host && clubSite.includes(host);
  if (!fromSearch && !fromClub) return { ok: false, why: 'source absente des résultats de recherche' };
  let text = pageCache.get(n);
  if (text === undefined) {
    try { text = await fetchPageText(src); } catch { text = null; }
    pageCache.set(n, text);
  }
  const email = String(r.email || '').trim().toLowerCase();
  const emailOk = email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) && (text ? text.toLowerCase().includes(email) : cited.some((c) => c.text.toLowerCase().includes(email)));
  let citeOk = false;
  if (r.citation) {
    if (text) citeOk = checkCitation(r.citation, text);
    if (!citeOk) citeOk = cited.some((c) => checkCitation(r.citation, c.text) || checkCitation(c.text.slice(0, 80), r.citation));
  }
  return { ok: citeOk || emailOk, citeOk, emailOk: !!emailOk, email: emailOk ? email : '', read: !!text, why: citeOk || emailOk ? '' : 'citation introuvable dans la page' };
}
