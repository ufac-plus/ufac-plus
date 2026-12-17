// Worker falso para os testes: responde como o Worker real, mas com as fixtures anonimizadas.
// Nenhum pedido vai para a Ufac. Uso: node e2e/worker-falso.mjs (porta 8787).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

const FIXTURES = resolve(import.meta.dirname, '../fixtures');
const fixture = (nome) => readFileSync(resolve(FIXTURES, nome), 'utf8');
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';

// Empréstimos da Biblioteca no dia dos testes (2/11/2026): um atrasado e um no prazo (os dois na Renovação) e
// um devolvido. Títulos e datas fictícios, na estrutura das fixtures biblioteca_historico e biblioteca_renovacao_atrasado.
const HISTORICO_BIBLIOTECA = JSON.stringify({
  firstResult: 0,
  rows: [
    { dataRetirada: '26/10/2026 10:00:12', dataEntrega: '05/11/2026 10:00:12', nome: 'Manual fictício de contratos /' },
    { dataRetirada: '13/10/2026 15:10:42', dataEntrega: '23/10/2026 15:10:42', nome: 'Curso de direito civil de exemplo : parte geral / Souza, Maria de Teste.' },
    { dataRetirada: '20/08/2026 10:00:00', dataEntrega: '28/08/2026 16:20:00', nome: 'Teoria geral de exemplo /' },
  ],
  totalPages: 1,
  totalRows: '3',
  page: 1,
});
const linhaRenovacao = (titulo, retirada, devolucao, atrasado) =>
  `<tr title="${atrasado ? 'atrasado' : ''}"><td><input type="checkbox"></td><td>0000001</td><td>${titulo}</td><td>${retirada}</td><td>CENTRAL</td><td>${devolucao}</td><td>${atrasado ? '<div class="atrasado-devolucao"></div>' : ''}</td></tr>`;
const RENOVACAO_BIBLIOTECA = fixture('biblioteca_renovacao_atrasado.html').replace(
  /<tbody>[\s\S]*<\/tbody>/,
  `<tbody>${linhaRenovacao('Curso de direito civil de exemplo : parte geral', '13/10/2026 às 15:10', '23/10/2026 às 15:10', true)}${linhaRenovacao('Manual fictício de contratos', '26/10/2026 às 10:00', '05/11/2026 às 10:00', false)}</tbody>`,
);

let estado = { portal: false, eticket: false, eticketMudo: false, falharAntigo: false, pedidos: [] };

createServer((req, res) => {
  let corpo = '';
  req.on('data', (c) => (corpo += c));
  req.on('end', () => {
    const url = new URL(req.url, 'http://localhost:8787');
    const caminho = url.pathname + url.search;
    const cors = {
      'Access-Control-Allow-Origin': req.headers.origin ?? '*',
      'Access-Control-Expose-Headers': 'X-Sessao, X-Url-Final, Content-Disposition',
      'Access-Control-Allow-Headers': 'Content-Type, X-Sessao, X-Requested-With, X-Nova-Biblioteca',
      'Access-Control-Allow-Methods': 'GET, POST',
    };
    const responder = (status, conteudo, final = '', tipo = 'text/html; charset=utf-8') => {
      res.writeHead(status, { ...cors, 'Content-Type': tipo, 'X-Sessao': 'sessao-cifrada-falsa', 'X-Url-Final': final });
      res.end(conteudo);
    };
    if (req.method === 'OPTIONS') return responder(204, '');
    if (url.pathname === '/__reset') {
      estado = { portal: false, eticket: false, eticketMudo: false, falharAntigo: false, pedidos: [] };
      return responder(200, 'ok');
    }
    // Derruba a sessão do Portal (como quando ela cai em menos de 1 hora).
    if (url.pathname === '/__expirar-portal') {
      estado.portal = false;
      return responder(200, 'ok');
    }
    // Simula o eTICKET sem responder à Cloudflare (o pedido fica pendurado para sempre).
    if (url.pathname === '/__eticket-mudo') {
      estado.eticketMudo = true;
      return responder(200, 'ok');
    }
    // Liga e desliga a falha do Portal no quadro do semestre anterior (para o "Tentar de novo").
    if (url.pathname === '/__falhar-antigo') {
      estado.falharAntigo = url.searchParams.get('ligado') !== 'nao';
      return responder(200, 'ok');
    }
    if (estado.eticketMudo && url.pathname.startsWith('/eticket')) return;
    if (url.pathname === '/__pedidos') return responder(200, JSON.stringify(estado.pedidos), '', 'application/json');
    estado.pedidos.push(`${req.method} ${caminho}`);
    if (url.pathname === '/push/chave') return responder(200, JSON.stringify({ chave: 'x' }), '', 'application/json');
    if (url.pathname.startsWith('/push/')) return responder(200, '{"ok":true}', '', 'application/json');
    if (url.pathname === '/google/trocar') {
      const ok = corpo.includes('"code":"codigo-falso"') && corpo.includes('"verifier"');
      return responder(ok ? 200 : 401, JSON.stringify(ok ? { access_token: 'A', expires_in: 3600, cofre: 'cofre-cifrado-falso' } : { erro: 'invalid_grant' }), '', 'application/json');
    }
    if (url.pathname === '/google/renovar') return responder(200, JSON.stringify({ access_token: 'A2', expires_in: 3600 }), '', 'application/json');
    if (url.pathname === '/google/desconectar') return responder(200, '{"ok":true}', '', 'application/json');

    if (url.pathname.startsWith('/eticket')) {
      const e = url.pathname.slice('/eticket'.length);
      const base = 'https://sistemas.ufac.br/eticket';
      if (e === '/login/' && req.method === 'POST') {
        estado.eticket = corpo.includes('csrfmiddlewaretoken=TOKEN_FALSO') && corpo.includes('password=senha-eticket');
        return estado.eticket ? responder(200, fixture('eticket_home.html'), `${base}/`) : responder(200, fixture('public/eticket_login.html'), `${base}/login/`);
      }
      // Página pública do cardápio: abre sem login (é o que o app usa para quem entrou sem o eTICKET).
      if (e === '/menuExterno/') return responder(200, fixture('eticket_menu.html'), base + e);
      if (e === '/login/' || !estado.eticket) return responder(200, fixture('public/eticket_login.html'), `${base}/login/?next=/eticket/`);
      const mapa = { '/': 'eticket_home.html', '/menu/': 'eticket_menu.html', '/historico/': 'eticket_historico.html', '/historico/refeicoes/': 'eticket_refeicoes.html' };
      if (mapa[e]) return responder(200, fixture(mapa[e]), base + e);
    }
    if (url.pathname.startsWith('/portal')) {
      const q = caminho.slice('/portal'.length);
      if (q.startsWith('/aluno/j_security_check')) {
        estado.portal = corpo.includes('j_password=senha-de-teste');
        return estado.portal
          ? responder(200, fixture('portal_inicio.html'), 'https://portal.ufac.br/aluno/index.action')
          : responder(200, fixture('public/portal_login.html'), 'https://portal.ufac.br/aluno/login.action?error=loginError');
      }
      // Biblioteca: pesquisa pública, abre sem o login do Portal. "nada" devolve a busca sem resultado.
      if (q.startsWith('/biblioteca/pesquisa/resultado.action')) {
        const termo = url.searchParams.get('keyword') ?? '';
        return responder(200, fixture(termo === 'nada' ? 'biblioteca_resultado_vazio.html' : 'biblioteca_resultado.html'), `https://portal.ufac.br${q}`);
      }
      if (q.startsWith('/biblioteca/ajax/exemplar/itens.action')) return responder(200, fixture('biblioteca_itens.html'), `https://portal.ufac.br${q}`);
      if (!estado.portal) return responder(200, fixture('public/portal_login.html'), 'https://portal.ufac.br/aluno/login.action');
      const final = `https://portal.ufac.br${q}`;
      // Biblioteca com login: a página de entrada, o histórico de empréstimos (JSON) e a Renovação.
      if (q.startsWith('/biblioteca/pesquisa/pesquisar.action')) return responder(200, fixture('biblioteca_resultado_vazio.html'), final);
      if (q.startsWith('/biblioteca/usuario/index.action')) return responder(200, '<html><body>Meu Espaço</body></html>', final);
      if (q.startsWith('/biblioteca/usuario/emprestimo/historico.action')) return responder(200, '<html><body>Histórico</body></html>', final);
      if (q.startsWith('/biblioteca/usuario/emprestimo/gridhistorico.action')) return responder(200, `<html><body><pre>${HISTORICO_BIBLIOTECA}</pre></body></html>`, final);
      if (q.startsWith('/biblioteca/usuario/renovacao/emprestimos.action')) return responder(200, RENOVACAO_BIBLIOTECA, final);
      if (q.startsWith('/aluno/index.action')) return responder(200, fixture('portal_inicio.html'), final);
      if (q.includes('relatorio/relatorios.action')) return responder(200, fixture('portal_relatorios.html'), final);
      if (q.includes('relatorio/')) return responder(200, PDF, final, 'application/pdf');
      if (q.includes('quadrohorario')) return responder(200, fixture('portal_horarios_ajax.html'), final);
      if (q.includes('nota/nota.action')) return responder(200, fixture('portal_notas.html'), final);
      // A segunda disciplina do semestre atual tem média parcial abaixo de 8 e o exame ainda sem nota.
      if (estado.falharAntigo && q.includes('notaturma.action') && q.includes('idCurricAluno=900010003')) {
        return responder(500, 'erro', '');
      }
      if (q.includes('notaturma.action') && q.includes('idCurricAluno=900010002')) return responder(200, fixture('portal_notaturma_exame_ajax.html'), final);
      if (q.includes('notaturma.action')) return responder(200, fixture('portal_notaturma_ajax.html'), final);
      if (q.includes('turma.action')) return responder(200, fixture('portal_turma.html'), final);
    }
    responder(404, 'sem fixture');
  });
}).listen(8787, () => console.log('Worker falso em http://localhost:8787'));
