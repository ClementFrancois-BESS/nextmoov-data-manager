// Enrichissement IA : lit la page source d'un groupe de contacts et demande à Claude
// la fonction, la catégorie et l'appartenance au football de chacun, avec une citation de la page.
import rules from '@/lib/rules';

const UA = 'Mozilla/5.0 (compatible; NextmoovDataManager/1.0; +https://nextmoov-data-manager.vercel.app)';

/** Télécharge une page et la réduit à du texte lisible. */
export async function fetchPageText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: ctrl.signal });
    if (!r.ok) throw new Error('page inaccessible (HTTP ' + r.status + ')');
    const type = r.headers.get('content-type') || '';
    if (!/html|text/.test(type)) throw new Error('contenu non lisible (' + type.split(';')[0] + ')');
    const html = (await r.text()).slice(0, 3_000_000);
    return htmlToText(html);
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'page trop lente (15 s)' : e.message);
  } finally { clearTimeout(timer); }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', aelig: 'æ', oslash: 'ø', aring: 'å', ndash: '–', mdash: '—', middot: '·' };
export function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a [^>]*href="mailto:([^"]+)"[^>]*>/gi, ' $1 ')
    .replace(/<a [^>]*href="tel:([^"]+)"[^>]*>/gi, ' $1 ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td|\/th)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, e) => ENT[e] ?? m)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Garde seulement les passages autour de chaque contact (nom, email, téléphone) pour limiter le coût. */
export function snippetsFor(text, contacts, maxChars = 24000) {
  const low = rules.strip(text);
  const spans = [];
  for (const c of contacts) {
    const needles = [];
    const nom = rules.strip(c.nom || '');
    if (nom) needles.push(nom, ...nom.split(/[\s-]+/).filter((w) => w.length >= 4));
    if (c.email) needles.push(rules.strip(c.email), rules.strip(c.email.split('@')[0]));
    const digits = String(c.phone || '').replace(/\D/g, '');
    if (digits.length >= 8) needles.push(digits.slice(-6));
    for (const n of needles) {
      let i = low.indexOf(n);
      let k = 0;
      while (i >= 0 && k < 3) { spans.push([Math.max(0, i - 700), Math.min(text.length, i + n.length + 500)]); i = low.indexOf(n, i + n.length); k++; }
    }
  }
  if (!spans.length) return { text: text.slice(0, 12000), found: false };
  spans.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const s of spans) { const last = merged[merged.length - 1]; if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
  let out = '';
  for (const [a, b] of merged) { if (out.length > maxChars) break; out += (out ? '\n[…]\n' : '') + text.slice(a, b); }
  return { text: out.slice(0, maxChars), found: true };
}

const SYSTEM = `Tu qualifies des contacts de clubs de football pour NEXTMOOV, une plateforme qui aide des footballeurs à trouver un club.
Pour chaque contact, tu lis uniquement le texte de la page fournie et tu détermines :
- fonction : la fonction réelle de la personne dans le club, choisie dans la nomenclature imposée ;
- categorie : l'équipe concernée, choisie dans la nomenclature imposée ;
- football : false si la page montre que la personne relève d'une autre section sportive (handball, golf, danse, aïkido, escalade…), d'un fan-club ou d'un club d'enfants supporters, ou si son rôle n'a aucun lien avec le sportif ni avec la direction du club : presse, communication, sécurité, billetterie, marketing, sponsoring, comptabilité, trésorerie, restauration, accueil, protection de l'enfance, anniversaires, voyages, location, ressources humaines ; true sinon ;
- citation : un extrait exact et court (20 mots maximum) de la page qui justifie ta réponse, ou une chaîne vide si rien ne la justifie ;
- confiance : de 0 à 100.
Règles absolues :
- N'invente jamais. Si la page ne dit pas la fonction de la personne, réponds « Fonction inconnue » et « Non déterminé ».
- La citation doit figurer mot pour mot dans le texte fourni.
- La citation doit contenir le titre ou le rôle qui justifie la fonction choisie, et se rapporter à cette personne. Un nom seul ne justifie aucune fonction : dans ce cas, « Fonction inconnue ».
- Si le titre cité ne correspond à aucune fonction de la nomenclature (catering, billetterie, administration du stade, engagement social…), choisis « Autre fonction », jamais une fonction proche.
- Si le contact n'a qu'un prénom et que plusieurs personnes de la page portent ce prénom, confiance 40 au plus.
- Les sous-catégories de moins de 14 ans (U13 à U6, Bambini, F-Junioren, E-Junioren, D-Junioren, børn, Kinderfußball) vont dans « École de foot ».
- Les titres étrangers se traduisent : Trainer/Træner = Entraîneur, Sportschef/Sportdirektor = Directeur sportif, Jugendleiter/Ungdomsformand = Responsable jeunes, Vorsitzender/Formand = Président, Teammanager/Betreuer/Holdleder = Responsable de catégorie, Scout = Recruteur.`;

function tool() {
  return {
    name: 'enregistrer_resultats',
    description: 'Enregistre la qualification de chaque contact.',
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
              citation: { type: 'string' },
              confiance: { type: 'integer', minimum: 0, maximum: 100 },
            },
            required: ['id', 'fonction', 'categorie', 'football', 'citation', 'confiance'],
          },
        },
      },
      required: ['resultats'],
    },
  };
}

/** Appelle Claude pour un groupe de contacts partageant la même page source. */
export function asList(v) {
  // Le modèle renvoie parfois la liste sous forme de texte JSON : on la relit, sinon liste vide.
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return []; } }
  if (v && !Array.isArray(v) && Array.isArray(v.resultats)) v = v.resultats;
  return Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : [];
}
export async function askClaude({ model, club, url, pageText, found, contacts }) {
  const list = contacts.map((c) => ({ id: c.id, nom: c.nom || '(sans nom)', email: c.email || '', telephone: c.phone || '', fonction_actuelle: c.fnRaw || '' }));
  const user = `Club : ${club}\nPage : ${url}\n${found ? 'Extraits de la page autour de chaque contact :' : 'Début de la page (les contacts n\'y ont pas été repérés automatiquement) :'}\n"""\n${pageText}\n"""\n\nContacts à qualifier :\n${JSON.stringify(list, null, 1)}`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      tools: [tool()],
      tool_choice: { type: 'tool', name: 'enregistrer_resultats' },
      messages: [{ role: 'user', content: user }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('API IA : ' + (j.error?.message || 'HTTP ' + r.status));
  const block = (j.content || []).find((b) => b.type === 'tool_use');
  const results = asList(block?.input?.resultats);
  return { results, usage: j.usage || {} };
}

/** Vérifie que la citation figure bien dans le texte : sinon elle est écartée et la confiance baisse. */
export function checkCitation(citation, text) {
  const cit = rules.strip(citation || '');
  if (!cit) return false;
  return rules.strip(text).includes(cit);
}
