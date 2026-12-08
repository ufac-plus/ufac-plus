// Painel das métricas anônimas (issue #25): GET /metricas/painel.
// A página não traz dado nenhum: pede a senha das métricas, guarda no navegador de quem olha (localStorage)
// e lê /metricas/resumo do mesmo endereço. Nada de fora (sem CDN, sem fonte externa); CSP com nonce por pedido.

/**
 * Números dos cartões e do gráfico, a partir do resumo. Roda no navegador (vai para a página com toString),
 * então não pode usar nada de fora desta função.
 */
export function numerosDoPainel(resumo) {
  const porDia = new Map((resumo.ativosPorDia || []).map((l) => [l.dia, l.n]));
  const dias = [];
  const fim = new Date(`${resumo.periodo.ate}T00:00:00Z`);
  for (let d = new Date(`${resumo.periodo.de}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
    const dia = d.toISOString().slice(0, 10);
    dias.push({ dia, n: porDia.get(dia) || 0 });
  }
  const ultimos7 = dias.slice(-7);
  const pico = dias.reduce((melhor, l) => (l.n > 0 && (!melhor || l.n > melhor.n) ? l : melhor), null);
  return {
    dias,
    hoje: dias.at(-1)?.n || 0,
    ontem: dias.at(-2)?.n || 0,
    media7: ultimos7.length ? ultimos7.reduce((s, l) => s + l.n, 0) / ultimos7.length : 0,
    pico,
    totalLogins: resumo.totalLogins || 0,
  };
}

const CSS = `
:root{--bg:#F3F5F9;--surface:#FFFFFF;--text:#0E1726;--muted:#536074;--border:#E3E8F0;--chrome:#E6EBF2;--primary:#0B4FA8;--onPrimaryMuted:#D3E1F7;--accent:#F2A516;--accentText:#1A1300;--barra:#0B4FA8;--barraFundo:#E2ECFB;--perigo:#B42318;--perigoFundo:#FDE8E6}
@media (prefers-color-scheme:dark){:root{--bg:#0A0F1A;--surface:#141B2A;--text:#E9EEF6;--muted:#9AA6BA;--border:#232D40;--chrome:#1A2233;--primary:#16438C;--onPrimaryMuted:#C6D7F4;--accent:#F5B23A;--barra:#8DB4FF;--barraFundo:#1B2A47;--perigo:#FF9C8F;--perigoFundo:#3A1714}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:960px;margin:0 auto;padding:24px 20px 48px}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:18px}
h1{font-size:25px;font-weight:800;margin:0}
.sub{color:var(--muted);font-size:13px;margin-top:2px}
.acoes{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.seletor{display:flex;background:var(--chrome);border-radius:14px;padding:4px}
.seletor button{border:0;background:transparent;color:var(--muted);font-family:inherit;font-weight:600;font-size:13px;padding:8px 12px;border-radius:10px;cursor:pointer;min-height:36px}
.seletor button[aria-pressed=true]{background:var(--surface);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.botao{border:1px solid var(--border);background:var(--surface);color:var(--text);font-family:inherit;font-weight:600;font-size:13px;padding:9px 14px;border-radius:14px;cursor:pointer;min-height:44px}
.botao.primario{background:var(--primary);border-color:var(--primary);color:#fff}
.cartao{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:16px}
.cartoes{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-bottom:14px}
@media (max-width:420px){.valor{font-size:32px}.cartoes{gap:10px}}
.destaque{background:var(--primary);border-color:var(--primary);color:#fff}
.destaque .rotulo,.destaque .nota{color:var(--onPrimaryMuted)}
.rotulo{font-size:12px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.valor{font-size:36px;font-weight:800;line-height:1.1;margin:6px 0 2px;font-variant-numeric:tabular-nums}
.nota{font-size:12.5px;color:var(--muted)}
h2{font-size:18px;font-weight:700;margin:0 0 4px}
.grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:14px}
.grafico svg{display:block;width:100%;height:auto;margin-top:10px}
.grafico .eixo{fill:var(--muted);font-size:11px}
.grafico .coluna{fill:var(--barra);cursor:pointer}
.diaEscolhido{min-height:1.4em;margin-top:6px;font-weight:600;color:var(--text)}
.grafico .coluna.hoje{fill:var(--accent)}
.grafico .linha{stroke:var(--border);stroke-width:1}
.lista{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:10px}
.item .topo{display:flex;justify-content:space-between;gap:12px;font-size:14px}
.item .nome{overflow-wrap:anywhere}
.item .num{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.item .num small{font-weight:500;color:var(--muted);margin-left:6px}
.trilho{height:8px;border-radius:99px;background:var(--barraFundo);margin-top:5px;overflow:hidden}
.trilho span{display:block;height:100%;border-radius:99px;background:var(--barra)}
.vazio{color:var(--muted);font-size:14px;margin:10px 0 0}
.entrar{max-width:380px;margin:12vh auto 0}
.entrar label{display:block;font-size:13px;font-weight:600;margin:16px 0 6px}
.entrar input{width:100%;font:inherit;padding:12px;border-radius:14px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-height:44px}
.entrar .botao{width:100%;margin-top:12px}
.erro{background:var(--perigoFundo);color:var(--perigo);border-radius:14px;padding:10px 12px;font-size:14px;margin-top:12px}
.rodape{color:var(--muted);font-size:12.5px;margin-top:22px;line-height:1.55}
.esqueleto{height:96px;border-radius:20px;background:linear-gradient(90deg,var(--chrome),var(--surface),var(--chrome));background-size:200% 100%;animation:brilho 1.2s ease-in-out infinite}
.esqueleto.alto{height:240px}
.esquecer{margin-top:10px}
@keyframes brilho{from{background-position:200% 0}to{background-position:-200% 0}}
@media (prefers-reduced-motion:reduce){.esqueleto{animation:none}}
[hidden]{display:none!important}
`;

// Script da página. Monta tudo com textContent (os nomes de curso vêm do banco: nunca como HTML).
const SCRIPT = `
const numerosDoPainel = ${numerosDoPainel.toString()};
const CHAVE = 'ufacplus_metricas_senha';
const AREAS = {inicio:'Início',horarios:'Horários',notas:'Notas',biblioteca:'Biblioteca',ru:'Aba RU',qr:'QR do RU',recarga:'Recarga',historico:'Histórico do RU',relatorios:'Relatórios',classroom:'Classroom',editais:'Editais',mapa:'Mapa do campus',turmas:'Turmas'};
const PLATAFORMAS = {android:'Android',iphone:'iPhone'};
const PERFIS = {aluno:'Aluno',professor:'Professor'};
let dias = 30;

const $ = (id) => document.getElementById(id);
function el(tag, classe, texto) { const e = document.createElement(tag); if (classe) e.className = classe; if (texto != null) e.textContent = texto; return e; }
const num = (n, casas = 0) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });
const dataCurta = (dia) => new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(/\\./g, '');

function mostrarEntrada(mensagem) {
  $('painel').hidden = true; $('entrada').hidden = false;
  $('erroEntrada').hidden = !mensagem; $('erroEntrada').textContent = mensagem || '';
  $('senha').value = ''; $('senha').focus();
}

async function carregar() {
  const senha = localStorage.getItem(CHAVE);
  if (!senha) return mostrarEntrada();
  $('entrada').hidden = true; $('painel').hidden = false; $('erroPainel').hidden = true;
  $('conteudo').hidden = true; $('carregando').hidden = false;
  let r;
  try {
    r = await fetch('/metricas/resumo?dias=' + dias, { headers: { Authorization: 'Bearer ' + senha }, cache: 'no-store' });
  } catch {
    return falha('Não consegui falar com o servidor agora. Confira a internet e toque em Atualizar.');
  }
  if (r.status === 401) { localStorage.removeItem(CHAVE); return mostrarEntrada('Senha errada. Tente de novo.'); }
  if (!r.ok) return falha('O servidor não respondeu direito agora. Tente de novo em instantes.');
  desenhar(await r.json());
}

function falha(texto) { $('carregando').hidden = true; $('erroPainel').hidden = false; $('erroPainel').textContent = texto; }

function cartao(rotulo, valor, nota, destaque) {
  const c = el('div', 'cartao' + (destaque ? ' destaque' : ''));
  c.append(el('div', 'rotulo', rotulo), el('div', 'valor', valor), el('div', 'nota', nota));
  return c;
}

function grafico(lista) {
  const ns = 'http://www.w3.org/2000/svg';
  const L = window.innerWidth < 560 ? 360 : 640, A = 200, M = { e: 28, d: 6, t: 10, b: 24 };
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + L + ' ' + A);
  svg.setAttribute('role', 'img');
  const max = Math.max(1, ...lista.map((l) => l.n));
  const passo = (L - M.e - M.d) / lista.length;
  const alt = A - M.t - M.b;
  const t = (tag, at, texto) => { const e = document.createElementNS(ns, tag); for (const k in at) e.setAttribute(k, at[k]); if (texto != null) e.textContent = texto; svg.append(e); return e; };
  for (const f of [0, 0.5, 1]) {
    const y = M.t + alt * (1 - f);
    t('line', { x1: M.e, x2: L - M.d, y1: y, y2: y, class: 'linha' });
    t('text', { x: M.e - 6, y: y + 4, 'text-anchor': 'end', class: 'eixo' }, num(Math.round(max * f)));
  }
  lista.forEach((l, i) => {
    const h = (l.n / max) * alt;
    const r = t('rect', { x: M.e + i * passo + passo * 0.15, y: M.t + alt - h, width: Math.max(1, passo * 0.7), height: Math.max(h, l.n ? 2 : 0), rx: Math.min(4, passo * 0.25), class: 'coluna' + (i === lista.length - 1 ? ' hoje' : '') });
    const texto = dataCurta(l.dia) + ': ' + num(l.n) + (l.n === 1 ? ' pessoa' : ' pessoas');
    const titulo = document.createElementNS(ns, 'title'); titulo.textContent = texto; r.append(titulo);
    r.addEventListener('click', () => { $('diaEscolhido').textContent = texto; });
  });
  t('text', { x: M.e, y: A - 6, class: 'eixo' }, dataCurta(lista[0].dia));
  t('text', { x: L - M.d, y: A - 6, 'text-anchor': 'end', class: 'eixo' }, 'hoje');
  svg.setAttribute('aria-label', 'Pessoas que usaram o app por dia, de ' + dataCurta(lista[0].dia) + ' até hoje');
  return svg;
}

function barras(titulo, nota, mapa, rotulos, base) {
  const c = el('section', 'cartao');
  c.append(el('h2', null, titulo), el('div', 'nota', nota));
  const linhas = Object.entries(mapa || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  if (!linhas.length) { c.append(el('p', 'vazio', 'Ainda sem dados.')); return c; }
  const total = base || linhas.reduce((s, [, n]) => s + n, 0);
  const max = linhas[0][1];
  const ul = el('ul', 'lista');
  for (const [nome, n] of linhas) {
    const li = el('li', 'item');
    const topo = el('div', 'topo');
    const valor = el('span', 'num', num(n));
    if (total) valor.append(el('small', null, num((n / total) * 100) + '%'));
    topo.append(el('span', 'nome', (rotulos && rotulos[nome]) || nome || '—'), valor);
    const trilho = el('div', 'trilho'); const cheio = el('span'); cheio.style.width = Math.max(2, (n / max) * 100) + '%'; trilho.append(cheio);
    li.append(topo, trilho); ul.append(li);
  }
  c.append(ul);
  return c;
}

function desenhar(resumo) {
  const n = numerosDoPainel(resumo);
  const pessoasDia = n.dias.reduce((s, l) => s + l.n, 0);
  $('periodo').textContent = 'De ' + dataCurta(resumo.periodo.de) + ' a ' + dataCurta(resumo.periodo.ate) + ' · atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const cartoes = $('cartoes'); cartoes.replaceChildren(
    cartao('Hoje', num(n.hoje), 'pessoas até agora (o dia ainda está contando)', true),
    cartao('Ontem', num(n.ontem), n.ontem === 1 ? 'pessoa usou o app' : 'pessoas usaram o app'),
    cartao('Média de 7 dias', num(n.media7, 1), 'pessoas por dia'),
    cartao('Já fizeram login', num(n.totalLogins), 'instalações, desde o início'),
  );
  const g = $('grafico'); g.replaceChildren(el('h2', null, 'Pessoas por dia'),
    el('div', 'nota', n.pico ? 'Dia mais movimentado: ' + dataCurta(n.pico.dia) + ', com ' + num(n.pico.n) + (n.pico.n === 1 ? ' pessoa.' : ' pessoas.') + ' Toque numa coluna para ver o dia.' : 'Ainda ninguém usou o app neste período.'),
    grafico(n.dias), el('div', 'nota diaEscolhido', ''));
  g.lastChild.id = 'diaEscolhido';
  const u = resumo.usoPor || {}, l = resumo.loginsPor || {};
  $('grade').replaceChildren(
    barras('Áreas mais usadas', 'Em quantos dias de uso cada área foi aberta (% do total de ' + num(pessoasDia) + ' dias de uso).', u.area, AREAS, pessoasDia),
    barras('Quem já entrou, por curso', 'Instalações com login, desde o início.', l.curso),
    barras('Uso por curso e período', 'Dias de uso no período (quem usou em 3 dias conta 3).', u.curso_periodo),
    barras('Android e iPhone', 'Instalações com login, desde o início.', l.plataforma, PLATAFORMAS),
    barras('Versões em uso', 'Dias de uso no período, por versão do app.', u.versao),
    barras('Aluno e professor', 'Instalações com login, desde o início.', l.perfil, PERFIS),
  );
  $('carregando').hidden = true; $('conteudo').hidden = false;
}

$('formEntrada').addEventListener('submit', (e) => {
  e.preventDefault();
  const s = $('senha').value.trim();
  if (!s) return mostrarEntrada('Digite a senha das métricas.');
  localStorage.setItem(CHAVE, s); carregar();
});
for (const b of document.querySelectorAll('[data-dias]')) b.addEventListener('click', () => {
  dias = Number(b.dataset.dias);
  for (const o of document.querySelectorAll('[data-dias]')) o.setAttribute('aria-pressed', String(o === b));
  carregar();
});
$('atualizar').addEventListener('click', carregar);
$('esquecer').addEventListener('click', () => { localStorage.removeItem(CHAVE); mostrarEntrada(); });
carregar();
`;

const HTML = (nonce) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>MaisUfac · Métricas</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>
<main>
  <section id="entrada" class="entrar cartao" hidden>
    <h1>MaisUfac · Métricas</h1>
    <div class="sub">Estatísticas anônimas de uso do app. Só contadores por dia: nenhum nome, CPF ou matrícula.</div>
    <form id="formEntrada">
      <label for="senha">Senha das métricas</label>
      <input id="senha" type="password" autocomplete="current-password" required>
      <button class="botao primario" type="submit">Entrar</button>
    </form>
    <div id="erroEntrada" class="erro" role="alert" hidden></div>
    <p class="rodape">A senha fica só neste navegador. Para tirá-la, use "Esquecer senha" no painel.</p>
  </section>

  <div id="painel" hidden>
    <header>
      <div>
        <h1>MaisUfac · Métricas</h1>
        <div class="sub" id="periodo">Carregando…</div>
      </div>
      <div class="acoes">
        <div class="seletor" role="group" aria-label="Período">
          <button type="button" data-dias="7" aria-pressed="false">7 dias</button>
          <button type="button" data-dias="30" aria-pressed="true">30 dias</button>
          <button type="button" data-dias="90" aria-pressed="false">90 dias</button>
        </div>
        <button class="botao" id="atualizar" type="button">Atualizar</button>
      </div>
    </header>
    <div id="erroPainel" class="erro" role="alert" hidden></div>
    <div id="carregando"><div class="cartoes"><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div></div><div class="esqueleto alto"></div></div>
    <div id="conteudo" hidden>
      <div class="cartoes" id="cartoes"></div>
      <section class="cartao grafico" id="grafico"></section>
      <div class="grade" id="grade"></div>
      <p class="rodape">Cada celular manda no máximo um aviso por dia, quando a pessoa sai do app, e um aviso de login por instalação. Os dias seguem o horário do Acre. Quem desligou "Compartilhar estatísticas anônimas de uso" não aparece. Por isso, "Hoje" sobe ao longo do dia.
      <br><button class="botao esquecer" id="esquecer" type="button">Esquecer senha neste navegador</button></p>
    </div>
  </div>
</main>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;

export function paginaDoPainel() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return new Response(HTML(nonce), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
