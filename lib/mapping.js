// Correspondance entre les champs de l'interface (camelCase) et les colonnes de la base (snake_case).
export const FIELDS = [
  ['imp', 'import_id'], ['ref', 'ref'], ['club', 'club'], ['pays', 'pays'], ['nom', 'nom'],
  ['fnRaw', 'fn_raw'], ['fn', 'fn'], ['fnRule', 'fn_rule'], ['cat', 'cat'], ['catWhy', 'cat_why'],
  ['email', 'email'], ['etype', 'etype'], ['bad', 'bad_email'], ['phone', 'phone'], ['ptype', 'ptype'],
  ['niveau', 'niveau'], ['source', 'source'], ['avis', 'avis'], ['valider', 'valider'],
  ['official', 'official'], ['nameMatch', 'name_match'], ['lowRel', 'low_rel'],
  ['score', 'score'], ['why', 'why'], ['status', 'status'], ['manual', 'manual'], ['validated', 'validated'],
  ['needsAI', 'needs_ai'], ['webMail', 'web_mail'], ['webFn', 'web_fn'], ['webCat', 'web_cat'], ['webNone', 'web_none'],
  ['dup', 'dup_of'], ['dupWhy', 'dup_why'], ['notDup', 'not_dup'], ['merged', 'merged_into'], ['siblings', 'siblings'],
  ['aiDone', 'ai_done'], ['aiFn', 'ai_fn'], ['aiCat', 'ai_cat'], ['aiFootball', 'ai_football'], ['aiConfidence', 'ai_confidence'],
  ['srchDone', 'srch_done'], ['srchFn', 'srch_fn'], ['srchCat', 'srch_cat'], ['srchFootball', 'srch_football'], ['srchConfidence', 'srch_confidence'], ['srchEvidence', 'srch_evidence'], ['srchSource', 'srch_source'], ['srchEmail', 'srch_email'], ['srchError', 'srch_error'],
  ['motif', 'motif'], ['catSrc', 'cat_src'], ['aiEvidence', 'ai_evidence'], ['aiSource', 'ai_source'], ['aiError', 'ai_error'],
];
const BOOL = new Set(['srchDone', 'aiDone', 'official', 'nameMatch', 'lowRel', 'manual', 'validated', 'needsAI', 'webMail', 'webFn', 'webCat', 'webNone']);
const INT = new Set(['imp', 'score', 'dup', 'merged', 'siblings', 'aiConfidence', 'srchConfidence']);
const NULLABLE_BOOL = new Set(['aiFootball', 'srchFootball']);
const STATUS = new Set(['q', 'v', 'r']);

/** Contact de l'interface vers une ligne de la base (champs connus uniquement, types contrôlés). */
export function toDb(c, { withRaw = false } = {}) {
  const row = {};
  for (const [k, col] of FIELDS) {
    if (!(k in c)) continue;
    let v = c[k];
    if (BOOL.has(k)) v = !!v;
    else if (NULLABLE_BOOL.has(k)) v = v === null || v === undefined ? null : !!v;
    else if (INT.has(k)) v = v === null || v === undefined || v === '' ? null : Number.parseInt(v, 10);
    else if (k === 'why') v = Array.isArray(v) ? v.slice(0, 40).map((x) => [String(x[0]).slice(0, 2), String(x[1]).slice(0, 500)]) : [];
    else if (k === 'notDup') v = Array.isArray(v) ? v.map((x) => Number.parseInt(x, 10)).filter(Number.isFinite) : [];
    else if (k === 'status') v = STATUS.has(v) ? v : 'v';
    else v = v === null || v === undefined ? null : String(v).slice(0, 2000);
    row[col] = v;
  }
  if (withRaw) row.raw = c.raw && typeof c.raw === 'object' ? c.raw : {};
  return row;
}

/** Ligne de la base vers un contact de l'interface. */
export function fromDb(row) {
  const c = { id: row.id };
  for (const [k, col] of FIELDS) if (col in row) c[k] = row[col] ?? (BOOL.has(k) ? false : NULLABLE_BOOL.has(k) ? null : k === 'notDup' ? [] : k === 'why' ? [] : INT.has(k) ? null : '');
  if (c.dup === undefined) c.dup = null;
  return c;
}

export const SELECT_LIST = ['id', ...FIELDS.map(([, col]) => col)].join(',');
