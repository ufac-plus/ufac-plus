import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { politicaCsp } from '../csp.js';

const WORKER = 'https://ufac-plus-ios.ufacplus.workers.dev';
const parte = (csp, nome) => csp.split('; ').find((p) => p.startsWith(nome));

test('scripts da página entram pelo resumo, sem unsafe-inline, e CRLF não muda o resumo', () => {
  const lf = politicaCsp(['<script>\nx()\n</script><script type="module" src="/a.js"></script>'], WORKER);
  const resumo = createHash('sha256').update('\nx()\n').digest('base64');
  expect(parte(lf, 'script-src')).toBe(`script-src 'self' 'sha256-${resumo}'`);
  expect(politicaCsp(['<script>\r\nx()\r\n</script>'], WORKER)).toBe(lf);
  expect(parte(lf, 'connect-src')).toContain(WORKER);
});

test('nenhuma tela usa onclick="" e parecidos, que a CSP bloquearia', () => {
  const raiz = resolve(import.meta.dirname, '..');
  const arquivos = readdirSync(resolve(raiz, 'src'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => resolve(raiz, 'src', f));
  arquivos.push(resolve(raiz, 'index.html'), ...['instalar', 'privacidade'].map((p) => resolve(raiz, '../docs', p, 'index.html')));
  for (const f of arquivos) expect(readFileSync(f, 'utf8'), f).not.toMatch(/<[a-z][^>]*\son[a-z]+=["']/i);
});

test('o vídeo do tutorial de instalação está no repositório e a CSP deixa tocar', () => {
  const html = readFileSync(resolve(import.meta.dirname, '../../docs/instalar/index.html'), 'utf8');
  const [, caminho] = html.match(/href="https:\/\/ufac-plus\.github\.io\/ufac-plus\/([^"]+\.mp4)"/);
  expect(existsSync(resolve(import.meta.dirname, '../../..', caminho))).toBe(true);
  expect(parte(politicaCsp([html], WORKER), 'media-src')).toContain('https://ufac-plus.github.io');
});
