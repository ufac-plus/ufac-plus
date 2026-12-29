import { createHash } from 'node:crypto';

/**
 * Content-Security-Policy no _headers do build: o navegador só roda os scripts do próprio app e só fala com os
 * endereços daqui. Os scripts escritos dentro das páginas entram pelo resumo (hash), calculado a cada build.
 * Endereço novo no app (fetch)? Ponha em connect-src, senão o navegador bloqueia.
 */
export function politicaCsp(paginas, workerUrl) {
  const hashes = new Set();
  for (const html of paginas) {
    for (const [, atributos, codigo] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      // O navegador troca CRLF por LF antes de calcular.
      if (!/\bsrc\s*=/i.test(atributos)) hashes.add(`'sha256-${createHash('sha256').update(codigo.replace(/\r\n?/g, '\n')).digest('base64')}'`);
    }
  }
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes].join(' '),
    "style-src 'self' 'unsafe-inline'", // o app usa style="" nas telas
    "img-src 'self' data: blob:",
    "media-src 'self' https://ufac-plus.github.io", // tutorial em vídeo da página /instalar/
    `connect-src 'self' ${new URL(workerUrl).origin} https://classroom.googleapis.com https://www3.ufac.br`,
    "frame-src blob:", // PDF dos relatórios e da carteira
    "object-src 'self' blob:", // o Chrome mostra PDF por aqui
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
