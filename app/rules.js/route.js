import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const dynamic = 'force-static';

export function GET() {
  const js = readFileSync(join(process.cwd(), 'lib', 'rules.js'), 'utf8');
  return new Response(js, { headers: { 'content-type': 'application/javascript; charset=utf-8' } });
}
