// Testa o PWA num iPhone emulado (WebKit), com um Worker falso que responde com as fixtures
// anonimizadas do projeto. Nenhum pedido vai para a Ufac.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const PRINTS = resolve(import.meta.dirname, 'prints');
mkdirSync(PRINTS, { recursive: true });

// O Worker falso (e2e/worker-falso.mjs) roda em localhost:8787 e guarda o estado do login.
const WORKER = 'http://localhost:8787';

async function workerFalso(page) {
  await page.request.get(`${WORKER}/__reset`);
  return { pedidos: async () => (await page.request.get(`${WORKER}/__pedidos`)).json() };
}

/** Print depois que a tela nova assumiu (uma só .tela, visível) e as animações terminaram. */
async function print(page, nome, opcoes = {}) {
  await page.waitForFunction(() => document.querySelectorAll('main.tela').length <= 1 && !document.querySelector('main.tela[style*="hidden"]'));
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
  await page.screenshot({ path: `${PRINTS}/${nome}.png`, ...opcoes });
}

async function entrar(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sou aluno' }).click();
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-de-teste');
  await expect(page.getByLabel('Conta salva no Chaves do iCloud')).toHaveValue('000.000.000-00 · Portal do Aluno');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  // Etapa 2: outra senha, outro item no Chaves.
  await expect(page.getByText('Agora, a senha do eTICKET')).toBeVisible();
  await expect(page.getByLabel('Conta salva no Chaves do iCloud')).toHaveValue('000.000.000-00 · eTICKET');
  await page.getByLabel('Senha do eTICKET').fill('senha-eticket');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  // Segunda-feira, 2/11/2026, 18h40 em Rio Branco.
  await page.clock.setFixedTime(new Date('2026-11-02T18:40:00-05:00'));
});

test('manifest e metas do iPhone', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('MaisUfac · MaisUfac');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'MaisUfac');
  // iOS 26: "black-translucent" encolhe a área do app e deixa faixa preta embaixo (WebKit 301994): não pode voltar.
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveCount(0);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icones/icone-180.png');
  await expect(page.locator('link[rel="icon"][sizes="32x32"]')).toHaveAttribute('href', '/icones/icone-32.png');
  expect((await request.get('/icones/icone-32.png')).ok()).toBe(true);
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'MaisUfac', short_name: 'MaisUfac', display: 'standalone', start_url: '/#/inicio', lang: 'pt-BR' });
  for (const icone of manifest.icons) expect((await request.get(icone.src)).ok()).toBe(true);
  expect((await request.get('/icones/icone-180.png')).ok()).toBe(true);
  await expect(page.getByRole('heading', { name: 'MaisUfac' })).toBeVisible();
  await expect(page.getByText('Não é um aplicativo oficial da Ufac')).toBeVisible();
  await print(page, '01-boas-vindas');
});

test('login em etapas, claro e escuro', async ({ page }) => {
  await workerFalso(page);
  await page.goto('/#/login/aluno');
  await page.getByLabel('CPF').fill('00000000000');
  await print(page, '12-login-portal');
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-de-teste');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  await expect(page.getByText('Agora, a senha do eTICKET')).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await print(page, '13-login-eticket-escuro');
  // Senha do Portal no eTICKET: o erro diz qual sistema recusou.
  await page.getByLabel('Senha do eTICKET').fill('senha-de-teste');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByText('O eTICKET não aceitou')).toBeVisible();
});

test('Chaves preenche o item de outro sistema: a senha é esvaziada (issue #4)', async ({ page }) => {
  await workerFalso(page);
  await page.goto('/#/login/aluno');
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-do-eticket');
  // O Safari escolhe o item "… · eTICKET" na etapa do Portal.
  await page.evaluate(() => {
    const c = document.querySelector('#conta');
    c.value = '000.000.000-00 · eTICKET';
    c.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.getByLabel('CPF')).toHaveValue('000.000.000-00');
  await expect(page.getByLabel('Conta salva no Chaves do iCloud')).toHaveValue('000.000.000-00 · Portal do Aluno');
  await expect(page.getByLabel('Senha do Portal do Aluno')).toHaveValue('');
  await expect(page.getByText('O Chaves preencheu a senha de outro sistema.')).toBeVisible();
  // Com o item certo, a senha é mantida.
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-de-teste');
  await page.evaluate(() => {
    const c = document.querySelector('#conta');
    c.value = '000.000.000-00 · Portal do Aluno';
    c.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.getByLabel('Senha do Portal do Aluno')).toHaveValue('senha-de-teste');
});

test('senha errada mostra erro humano', async ({ page }) => {
  await workerFalso(page);
  await page.goto('/#/login/aluno');
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do Portal do Aluno').fill('errada');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  await expect(page.getByText('O Portal não aceitou o CPF ou a senha')).toBeVisible();
  // Senha recusada (error=loginError): oferece o "Esqueci minha senha" do Portal, no Safari.
  await expect(page.getByText('pode ser diferente da do eTICKET')).toBeVisible();
  const [aba] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Recuperar a senha' }).click()]);
  expect(aba.url()).toContain('recuperacaosenha.action');
  expect(aba.url()).toContain('aplicacaoWeb=1');
});

test('Compartilhar no cabeçalho manda o link do site, e o login não tem o botão', async ({ page }) => {
  await workerFalso(page);
  await page.addInitScript(() => {
    navigator.share = (dados) => ((window.__compartilhado = dados), Promise.resolve());
  });
  await page.goto('/#/login/aluno');
  await expect(page.getByRole('button', { name: 'Entrar no Portal' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compartilhar o MaisUfac' })).toHaveCount(0);
  await entrar(page);
  const botao = page.getByRole('button', { name: 'Compartilhar o MaisUfac' });
  await expect(botao).toBeVisible();
  await botao.click();
  const dados = await page.evaluate(() => window.__compartilhado);
  expect(dados.url).toBe('https://ufac-plus.github.io/ufac-plus/');
  expect(dados.title).toBe('MaisUfac');
});

test('login em 2 etapas e telas do aluno', async ({ page }) => {
  const estado = await workerFalso(page);
  await entrar(page);
  // Os dois POSTs de login aconteceram, com a senha só no corpo.
  expect((await estado.pedidos()).filter((p) => p.startsWith('POST'))).toEqual(['POST /portal/aluno/j_security_check', 'POST /eticket/login/']);

  await expect(page.getByText('R$ 12,50').first()).toBeVisible();
  await expect(page.getByText('12345678901')).toBeVisible();
  await expect(page.getByText('Curso Exemplo · Ufac')).toBeVisible();
  await expect(page.getByText(/^Jantar · 18h$/)).toBeVisible();
  // Cápsula arredondada em Liquid Glass alinhada às margens laterais (20 px) e a 12 px da base sem safe-area, com lente de 52 px.
  const { width: larguraTela, height: alturaTela } = page.viewportSize();
  const abas = await page.locator('.abas').boundingBox();
  expect(Math.round(abas.x)).toBe(20);
  expect(Math.round(abas.width)).toBe(larguraTela - 40);
  expect(Math.round(abas.height)).toBe(64);
  expect(Math.round(abas.y + abas.height)).toBe(alturaTela - 12);
  await expect(page.locator('.abas')).toHaveCSS('border-radius', '999px');
  expect(Math.round((await page.locator('.abas .lente').boundingBox()).height)).toBe(52);
  await expect(page.getByText('Saldo baixo')).toHaveCount(0); // R$ 12,50: sem aviso
  await print(page, '02-inicio-claro', { fullPage: true });

  await page.getByRole('link', { name: 'Horários' }).click();
  // 02/11 é Finados: hoje aparece o feriado (como na Início), não a aula de segunda.
  await expect(page.getByText('Hoje é feriado · Finados')).toBeVisible();
  // O cartão Agora já diz que é feriado: a linha do tempo de hoje não repete o cartão vazio.
  await expect(page.locator('.hr-vazio')).toHaveCount(0);
  await expect(page.getByText('Toque em outro dia para ver as aulas.')).toBeVisible();
  await expect(page.getByText('Disciplina Segunda')).toHaveCount(0);
  // O cartão Agora aponta a próxima aula (terça); tocar nela escolhe a terça nas pílulas.
  await expect(page.getByText('Disciplina Terca')).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Segunda, 2 de novembro, hoje, feriado, Finados$/ })).toHaveAttribute('aria-selected', 'true');
  await print(page, '03-horarios');
  await page.getByRole('button', { name: /^Próxima aula: Disciplina Terca/ }).click();
  await expect(page.getByRole('tab', { name: /^Terça, 3 de novembro, 1 aula$/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.hr-aula')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Voltar para hoje' })).toBeVisible();
  await page.locator('.hr-aula').click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Disciplina Terca' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('toda terça')).toBeVisible();
  await print(page, '03b-horarios-aula');
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Voltar para hoje' }).click();
  await expect(page.getByRole('tab', { name: /hoje/ })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('link', { name: 'Notas' }).click();
  await expect(page.getByText('Disciplina Atual')).toBeVisible();
  await page.getByText('Disciplina Atual').click();
  await expect(page.getByRole('cell', { name: 'Média Final' })).toBeVisible();
  await expect(page.getByText('4 de 13 faltas permitidas').first()).toBeVisible();
  // Planejador: 13 permitidas − 4 = 9 (a conversão em noites depende da data dos Horários).
  await expect(page.getByText(/Você ainda pode faltar 9 aulas/).first()).toBeVisible();
  await print(page, '04-notas');

  await page.getByRole('link', { name: 'Relatórios' }).click();
  await expect(page.getByText('Histórico Escolar CR – Aprovados (SIE)')).toBeVisible();
  await page.getByRole('button', { name: 'Visualizar Atestado de Matrícula' }).click();
  await expect(page.locator('iframe[title="Atestado de Matrícula"]')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();
  await print(page, '05-relatorios');
  // Voltar do iPhone (histórico) leva à aba anterior.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Notas', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Relatórios', exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'RU' }).click();
  await expect(page.getByRole('radio', { name: /Jantar/ })).toHaveAttribute('aria-checked', 'true');
  // 18h40: o jantar já começou (18h às 19h30), então não promete que o cardápio "costuma aparecer perto do horário".
  await expect(page.getByText('O jantar já começou e o eTICKET não publicou o cardápio')).toBeVisible();
  await page.getByRole('radio', { name: /Café/ }).click();
  await expect(page.getByText('Café preto')).toBeVisible();
  await print(page, '06-ru');

  await page.getByRole('button', { name: 'Mostrar QR de entrada' }).click();
  const qr = page.getByRole('dialog', { name: 'QR do RU' });
  await expect(qr.locator('svg').first()).toBeVisible();
  await expect(qr.getByText('•••••••8901')).toBeVisible();
  await print(page, '07-qr');
});

test('Notas: trocar para um semestre anterior, lido só quando escolhido e guardado', async ({ page }) => {
  const worker = await workerFalso(page);
  await entrar(page);
  await page.getByRole('link', { name: 'Notas' }).click();
  await expect(page.getByText('Disciplina Atual')).toBeVisible();
  // A lista de semestres vem da mesma página: nenhum quadro do semestre antigo foi pedido.
  expect((await worker.pedidos()).some((p) => p.includes('idCurricAluno=900010003'))).toBe(false);
  // O nome acessível começa pelo texto visível (WCAG 2.5.3).
  await expect(page.getByRole('button', { name: '2º / 2026, trocar semestre' })).toBeVisible();
  const seletor = page.getByRole('button', { name: /trocar semestre/ });
  await expect(seletor).toContainText('2º / 2026');
  expect((await seletor.boundingBox()).height).toBeGreaterThanOrEqual(44);

  await seletor.click();
  const folha = page.getByRole('dialog', { name: 'Semestre' });
  await expect(folha.getByRole('button', { name: /2º \/ 2026/ })).toHaveAttribute('aria-current', 'true');
  await expect(folha.getByText('Atual')).toBeVisible();
  await print(page, '35-notas-semestres');
  await folha.getByRole('button', { name: /1º \/ 2026/ }).click();
  await expect(page.getByText('Disciplina Antiga')).toBeVisible();
  await expect(page.getByText('Disciplina Atual')).toHaveCount(0);
  await expect(seletor).toContainText('1º / 2026');
  await page.getByText('Disciplina Antiga').click();
  await expect(page.getByRole('cell', { name: 'Média Final' })).toBeVisible();
  const lidos = (await worker.pedidos()).filter((p) => p.includes('idCurricAluno=900010003')).length;
  expect(lidos).toBe(1);

  // Voltar ao atual e de novo ao antigo: o antigo sai do cache, sem pedido novo.
  await seletor.click();
  await page.getByRole('dialog', { name: 'Semestre' }).getByRole('button', { name: /2º \/ 2026/ }).click();
  await expect(page.getByText('Disciplina Atual')).toBeVisible();
  await seletor.click();
  await page.getByRole('dialog', { name: 'Semestre' }).getByRole('button', { name: /1º \/ 2026/ }).click();
  await expect(page.getByText('Disciplina Antiga')).toBeVisible();
  expect((await worker.pedidos()).filter((p) => p.includes('idCurricAluno=900010003')).length).toBe(1);
  await seletor.click();
  // A média geral das disciplinas saiu na 1.7: a folha só lista os semestres.
  await expect(page.getByRole('dialog', { name: 'Semestre' }).getByText('Média', { exact: false })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Semestre encerrado: nada de "quanto preciso no exame".
  await expect(page.getByText('no exame', { exact: false })).toHaveCount(0);

  // Esc fecha a folha sem trocar.
  await seletor.click();
  await expect(page.getByRole('dialog', { name: 'Semestre' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Semestre' })).toHaveCount(0);
  await expect(page.getByText('Disciplina Antiga')).toBeVisible();
});

test('Notas: falha no semestre anterior e "Tentar de novo" relê esse semestre', async ({ page }) => {
  const worker = await workerFalso(page);
  await entrar(page);
  await page.getByRole('link', { name: 'Notas' }).click();
  await expect(page.getByText('Disciplina Atual')).toBeVisible();
  await page.request.get(`${WORKER}/__falhar-antigo`);
  await page.getByRole('button', { name: /trocar semestre/ }).click();
  await page.getByRole('dialog', { name: 'Semestre' }).getByRole('button', { name: /1º \/ 2026/ }).click();
  const tentar = page.getByRole('button', { name: 'Tentar de novo' });
  await expect(tentar).toBeVisible();
  await expect(page.getByText('Disciplina Antiga')).toHaveCount(0);
  const antes = (await worker.pedidos()).filter((p) => p.includes('idCurricAluno=900010003')).length;
  await page.request.get(`${WORKER}/__falhar-antigo?ligado=nao`);
  await tentar.click();
  await expect(page.getByText('Disciplina Antiga')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  expect((await worker.pedidos()).filter((p) => p.includes('idCurricAluno=900010003')).length).toBe(antes + 1);
});

test('Notas: quanto preciso no exame, com a regra do Regimento', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('link', { name: 'Notas' }).click();
  await page.getByText('Outra Disciplina').click();
  await expect(page.getByText('Para passar, você precisa de pelo menos 6,5 no exame')).toBeVisible();
  await expect(page.getByText('Média parcial 3,50', { exact: false })).toBeVisible();
  await expect(page.getByText('arts. 319 e 320', { exact: false })).toBeVisible();
  await page.evaluate(() => document.querySelector('.exame-necessario').scrollIntoView({ block: 'center' }));
  await print(page, '36-notas-exame');
  // A disciplina com média 8 não pede exame.
  await page.getByText('Disciplina Atual').click();
  await expect(page.getByText('no exame', { exact: false })).toHaveCount(0);
});

test('Notas: anotar faltas à mão, juntas com as do portal sem contar duas vezes', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('link', { name: 'Notas' }).click();
  await expect(page.getByText('4 de 13 faltas permitidas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Anotar falta em Disciplina Atual' }).click();
  const folha = page.getByRole('dialog', { name: 'Anotar falta' });
  await expect(folha.getByRole('textbox', { name: 'Dia' })).toBeVisible();
  // Do mínimo (1) até 6 faltas nesse dia.
  for (let i = 0; i < 8; i++) if (await folha.getByRole('button', { name: 'Menos uma' }).isEnabled()) await folha.getByRole('button', { name: 'Menos uma' }).click();
  for (let i = 0; i < 5; i++) await folha.getByRole('button', { name: 'Mais uma' }).click();
  await expect(folha.locator('.passo-valor')).toHaveText('6');
  await print(page, '37-anotar-falta');
  await folha.getByRole('button', { name: 'Anotar', exact: true }).click();
  // Portal com 4, anotadas 6: vale 6, sem somar.
  await expect(page.getByText('6 de 13 faltas permitidas')).toBeVisible();
  // "Disciplina Atual" já está Aprovado na fixture: sem planejador de faltas em disciplina encerrada.
  await expect(page.getByText(/Você ainda pode faltar 7 aulas/)).toHaveCount(0);
  await expect(page.getByText('Anotadas por você: 6')).toBeVisible();
  await expect(page.getByText('Contando as suas anotações até o professor lançar no portal.')).toBeVisible();
  await page.evaluate(() => document.querySelector('.origem-faltas').scrollIntoView({ block: 'center' }));
  await print(page, '38-faltas-anotadas');
  // Fica guardada no iPhone: recarregar o app mantém a anotação.
  await page.reload();
  await page.getByRole('link', { name: 'Notas' }).click();
  await expect(page.getByText('6 de 13 faltas permitidas')).toBeVisible();
  // Apagar volta ao número do portal.
  await page.getByRole('button', { name: 'Anotar ou ver faltas anotadas em Disciplina Atual' }).click();
  await page.getByRole('button', { name: /^Apagar a falta de / }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByText('4 de 13 faltas permitidas').first()).toBeVisible();
  await expect(page.getByText('Anotadas por você')).toHaveCount(0);
});

test('Portal entra sozinho quando a sessão cai, e para quando a chave é desligada', async ({ page }) => {
  const estado = await workerFalso(page);
  const loginsDoPortal = async () => (await estado.pedidos()).filter((p) => p === 'POST /portal/aluno/j_security_check').length;
  await page.goto('/#/login/aluno');
  await expect(page.getByLabel('Entrar sozinho quando a sessão cair')).toBeChecked();
  await entrar(page);
  expect(await loginsDoPortal()).toBe(1);

  // A sessão do Portal cai; o PDF abre mesmo assim, sem tela de login.
  await page.request.get(`${WORKER}/__expirar-portal`);
  await page.getByRole('link', { name: 'Relatórios' }).click();
  await page.getByRole('button', { name: 'Visualizar Atestado de Matrícula' }).click();
  await expect(page.locator('iframe[title="Atestado de Matrícula"]')).toBeVisible();
  expect(await loginsDoPortal()).toBe(2);
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Desligar a chave apaga a senha: com a sessão caída de novo, o app pede login.
  await page.goto('/#/configuracoes');
  await expect(page.getByRole('button', { name: /Esquecer senha salva/ })).toBeVisible();
  await page.getByText('Entrar sozinho quando a sessão cair').click();
  await expect(page.getByRole('button', { name: /Esquecer senha salva/ })).toBeHidden();
  await page.request.get(`${WORKER}/__expirar-portal`);
  await page.goto('/#/relatorios');
  await page.getByRole('button', { name: 'Visualizar Atestado de Matrícula' }).click();
  await expect(page.getByText('Senha do Portal do Aluno')).toBeVisible();
  expect(await loginsDoPortal()).toBe(2);
});

test('saldo baixo no RU avisa no cartão e some quando a chave é desligada (issue #14)', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await expect(page.getByText('Saldo baixo')).toHaveCount(0);
  const gravarSaldo = (saldo) => page.evaluate((valor) => new Promise((ok) => {
    const r = indexedDB.open('ufacplus', 1);
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', 'readwrite');
      const st = tx.objectStore('kv');
      const g = st.get('ru');
      g.onsuccess = () => st.put({ ...g.result, saldo: valor, lidoEm: new Date().toISOString() }, 'ru');
      tx.oncomplete = () => ok();
    };
  }), saldo);
  await gravarSaldo(2);
  await page.reload();
  await expect(page.getByText('Saldo baixo · recarregue antes da próxima refeição')).toBeVisible();
  await page.getByRole('link', { name: 'RU' }).click();
  await expect(page.getByText('Saldo baixo · recarregue antes da próxima refeição')).toBeVisible();
  await gravarSaldo(2.01);
  await page.reload();
  await expect(page.getByText('Saldo baixo')).toHaveCount(0);
  // Chave nas Configurações.
  await gravarSaldo(1);
  await page.goto('/#/configuracoes');
  await page.getByText('Avisar sobre saldo baixo no RU').click();
  await page.goto('/#/inicio');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.getByText('Saldo baixo')).toHaveCount(0);
});

test('capivara na Início, e a chave "Mostrar a capivara" nas Configurações tira ela', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await expect(page.locator('.capivara-alca')).toHaveCount(1);
  await page.goto('/#/configuracoes');
  const chave = page.getByRole('switch', { name: 'Mostrar a capivara' });
  await expect(chave).toBeChecked();
  await page.getByText('Mostrar a capivara').click();
  await expect(chave).not.toBeChecked();
  await page.goto('/#/inicio');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.locator('.capivara-alca, .capivara-palco')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.locator('.capivara-alca, .capivara-palco')).toHaveCount(0);
});

test('capivara não aparece por cima da tela que está entrando', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await expect(page.locator('.capivara-alca')).toBeVisible();
  const visiveis = await page.evaluate(async () => {
    const quadro = () => new Promise(requestAnimationFrame);
    location.hash = '#/configuracoes';
    let vistos = 0;
    for (let i = 0; i < 600 && !document.querySelector('.anim-empurra'); i++) await quadro();
    if (!document.querySelector('.anim-empurra')) return 'sem transição';
    await quadro();
    while (document.querySelectorAll('main.tela').length > 1) {
      if (document.querySelector('.capivara-palco:not([hidden])')) vistos++;
      await quadro();
    }
    return vistos;
  });
  expect(visiveis).toBe(0);
});

test('nome da capivara: escolhido nas Configurações, vale na Início e sobrevive a recarregar (issue #64)', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  const alca = page.locator('.capivara-alca');
  await expect(alca).toHaveAttribute('aria-label', /^Capivara do MaisUfac/);
  await page.goto('/#/configuracoes');
  const campo = page.getByRole('textbox', { name: 'Nome da capivara' });
  await expect(campo).toHaveValue('');
  await campo.fill('Conceição Maria Silva');
  await campo.blur(); // ao fechar o teclado, o nome é arrumado
  await expect(campo).toHaveValue('Conceição Maria'); // 16 letras, sem o espaço que sobra
  await print(page, '43-configuracoes-nome-capivara');
  await page.goto('/#/inicio');
  await expect(alca).toHaveAttribute('aria-label', /^Conceição Maria\./);
  await expect(alca).toBeVisible();
  // Ela (44 px) e o nome (15 px) cabem entre o cabeçalho e o cartão, sem encostar nos botões do topo.
  const cartao = await page.locator('.cartao-identificacao').boundingBox();
  const botoes = await page.getByRole('button', { name: 'Menu' }).first().boundingBox();
  expect(cartao.y - (botoes.y + botoes.height)).toBeGreaterThanOrEqual(62);
  await print(page, '44-inicio-capivara-nome');
  await page.reload();
  await expect(alca).toHaveAttribute('aria-label', /^Conceição Maria\./);
  await page.goto('/#/configuracoes');
  await campo.fill('');
  await page.goto('/#/inicio');
  await expect(alca).toHaveAttribute('aria-label', /^Capivara do MaisUfac/);
});

test('sacudir a capivara: o toque nela nunca pede o sensor; só o botão das Configurações pede', async ({ page }) => {
  // O iPhone pergunta a cada requestPermission() depois de reaberto: conta os pedidos entre as aberturas.
  await page.addInitScript(() => {
    const pedidos = () => Number(localStorage.getItem('pedidosSensor') || 0);
    window.DeviceMotionEvent = class extends Event {
      static async requestPermission() {
        localStorage.setItem('pedidosSensor', pedidos() + 1);
        return 'granted';
      }
    };
  });
  const pedidos = () => page.evaluate(() => Number(localStorage.getItem('pedidosSensor') || 0));
  await workerFalso(page);
  await entrar(page);
  const alca = page.locator('.capivara-alca');
  for (let abertura = 0; abertura < 2; abertura++) {
    await expect(alca).toBeVisible();
    await alca.dispatchEvent('pointerdown', { pointerId: 1, button: 0, clientX: 200, clientY: 200 });
    await alca.dispatchEvent('pointerup', { pointerId: 1, button: 0, clientX: 200, clientY: 200 });
    expect(await pedidos()).toBe(0);
    await page.reload();
  }
  await page.goto('/#/configuracoes');
  await page.getByRole('button', { name: /Sacudir o celular/ }).click();
  await expect(page.getByText('Ligado até você fechar o app')).toBeVisible();
  expect(await pedidos()).toBe(1);
  await print(page, '45-configuracoes-sacudir');
});

test('calendário acadêmico: aviso na véspera, tela pelo Menu e chave nas Configurações (issue #16)', async ({ page }) => {
  // Terça, 22/12/2026: amanhã começa o recesso (e acaba o trancamento de 2026-2).
  await page.clock.setFixedTime(new Date('2026-12-22T18:40:00-05:00'));
  await workerFalso(page);
  await entrar(page);
  await expect(page.getByText('Amanhã começa o recesso acadêmico')).toBeVisible();
  await expect(page.getByText(/As aulas voltam em 16\/02\. Amanhã também é o último dia: Trancamento de matrícula/)).toBeVisible();
  await print(page, 'calendario-aviso-inicio');
  await page.getByRole('button', { name: 'Ver', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Calendário acadêmico' })).toBeVisible();
  await expect(page.getByText('Semestre 2026-2')).toBeVisible();
  await expect(page.getByText('Agora')).toBeVisible();
  await print(page, 'calendario', { fullPage: true });
  // Pelo Menu também.
  await page.goto('/#/menu');
  await page.getByRole('button', { name: /Calendário acadêmico/ }).click();
  await expect(page.getByRole('heading', { name: 'Calendário acadêmico' })).toBeVisible();
  // A chave desliga o aviso.
  await page.goto('/#/configuracoes');
  await page.getByText('Avisar sobre o calendário acadêmico').click();
  await page.goto('/#/inicio');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.getByText('Amanhã começa o recesso')).toHaveCount(0);
});

/** Troca o que está salvo no IndexedDB do app, para casos que as fixtures não cobrem. */
const salvar = (page, chave, valor) => page.evaluate(([k, v]) => new Promise((ok, erro) => {
  const r = indexedDB.open('ufacplus', 1);
  r.onerror = () => erro(r.error);
  r.onsuccess = () => {
    const t = r.result.transaction('kv', 'readwrite');
    t.objectStore('kv').put(v, k);
    t.oncomplete = () => { r.result.close(); ok(); };
    t.onerror = () => erro(t.error);
  };
}), [chave, valor]);

const QUADRO = [
  ['Direito Processual Penal II', 1, 1140, 1240], ['Direito Processual Penal II', 1, 1250, 1350],
  ['Direito Civil VI', 2, 1140, 1240], ['Direito Empresarial II', 2, 1250, 1350],
  ['Direito Processual Civil IV', 3, 1140, 1350],
  ['Direito Ambiental', 4, 1140, 1240], ['Direito do Trabalho II', 4, 1250, 1350],
].map(([disciplina, diaSemana, inicioMin, fimMin]) => ({ disciplina, diaSemana, inicioMin, fimMin, valeDe: '2026-10-26', valeAte: '2027-04-30' }));
const FALTAS = [['Direito Processual Penal II', '2', 72], ['Direito Civil VI', '4', 72], ['Direito Empresarial II', '', 72], ['Direito Processual Civil IV', '13', 72], ['Direito Ambiental', '9', 36], ['Direito do Trabalho II', '6', null]];

for (const tema of ['light', 'dark']) {
  test(`grade completa com faltas, na véspera do recesso (${tema})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.clock.setFixedTime(new Date('2026-12-22T18:18:00-05:00'));
    await workerFalso(page);
    await entrar(page);
    const lidoEm = '2026-12-22T09:40:00-05:00';
    const notas = { semestre: '2º Semestre / 2026', lidoEm, semestres: [], disciplinas: FALTAS.map(([disciplina, faltas, cargaHoraria]) => ({ disciplina, faltas, cargaHoraria, situacao: 'Matrícula', notas: [], resumo: [], media: '' })) };
    await salvar(page, 'horarios', { aulas: QUADRO, lidoEm });
    await page.getByRole('link', { name: 'Horários' }).click();
    await page.getByRole('button', { name: 'Ver grade completa' }).click();
    const folha = page.getByRole('dialog', { name: 'Grade completa' });
    // Notas nunca lidas: convite, e nenhum número inventado.
    await expect(folha.getByRole('button', { name: 'Abrir Notas para ver as faltas' })).toBeVisible();
    await expect(folha.locator('.hr-faltas')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Fechar' }).click();
    await expect(folha).toHaveCount(0);

    // Notas lidas antes de a turma começar são do semestre passado: convite de novo.
    await salvar(page, 'notas', { ...notas, lidoEm: '2026-10-01T09:40:00-05:00' });
    await page.getByRole('button', { name: 'Ver grade completa' }).click();
    await expect(folha.getByRole('button', { name: 'Abrir Notas para ver as faltas' })).toBeVisible();
    await expect(folha.locator('.hr-faltas')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Fechar' }).click();
    // Notas gravadas com Horários já aberta: a grade relê ao abrir.
    await salvar(page, 'notas', notas);
    await page.getByRole('button', { name: 'Ver grade completa' }).click();
    await expect(folha.locator('.hr-faltas')).toHaveCount(5);
    await folha.getByRole('button', { name: 'Fechar' }).click();
    await expect(folha).toHaveCount(0);

    await page.getByRole('link', { name: 'Início' }).click();
    await page.getByRole('link', { name: 'Horários' }).click();
    await expect(page.locator('.hr-agora')).toContainText('4 de 16 faltas');
    await print(page, `horarios-faltas-${tema}`, { fullPage: true });
    await page.getByRole('button', { name: 'Ver grade completa' }).click();
    await expect(folha.getByText('Recesso acadêmico a partir de 23/12. As aulas voltam em 16/02.')).toBeVisible();
    await expect(folha.getByRole('listitem')).toHaveCount(5);
    await expect(folha.getByRole('button', { name: /^Terça\s*, Hoje/ })).toContainText('Faltas ainda não lançadas');
    await expect(folha.getByRole('button', { name: /^Quinta/ })).toContainText('9 faltas, passou do limite de 8');
    await expect(folha.getByText('19h às 20h40 · 20h50 às 22h30')).toBeVisible(); // dois blocos, uma linha
    await print(page, `horarios-grade-${tema}`);
    // Tocar na quinta fecha a folha e mostra a quinta na agenda (que, no recesso, diz que não há aula).
    await folha.getByRole('button', { name: /^Quinta/ }).click();
    await expect(folha).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /^Quinta, 24 de dezembro/ })).toHaveAttribute('aria-selected', 'true');
    // Detalhe da aula de hoje.
    await page.getByRole('button', { name: 'Voltar para hoje' }).click();
    await page.getByRole('button', { name: /^Direito Civil VI, das 19h às 20h40.*4 de 16 faltas/ }).click();
    await expect(page.getByRole('dialog').getByText(/Você ainda pode faltar 12 aulas/)).toBeVisible();
    await print(page, `horarios-detalhe-${tema}`);
  });
}

test('modo escuro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await workerFalso(page);
  await entrar(page);
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await print(page, '08-inicio-escuro', { fullPage: true });
  await page.getByRole('link', { name: 'RU' }).click();
  await expect(page.getByRole('button', { name: 'Mostrar QR de entrada' })).toBeVisible();
  await print(page, '09-ru-escuro');
});

test('abre offline com o QR do RU', async ({ page, context }) => {
  await workerFalso(page);
  await entrar(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.getByText('R$ 12,50').first()).toBeVisible();
  // Sem internet, a faixa (quando aparece) não culpa o eTICKET nem oferece Relatar.
  await expect(page.getByText('Não consegui falar com o eTICKET agora')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Relatar', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar QR' }).click();
  await expect(page.getByRole('dialog', { name: 'QR do RU' }).getByText('Funciona offline')).toBeVisible();
  await print(page, '10-offline-qr');
});

test('sair apaga tudo', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page.getByRole('button', { name: 'Sou aluno' })).toBeVisible();
  const restou = await page.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('ufacplus', 1);
    r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').count(); q.onsuccess = () => ok(q.result); };
  }));
  expect(restou).toBe(0);
});

test('estatísticas anônimas: aviso único na Início, e "Desligar" vale depois do Sair (issue #25)', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  const aviso = page.getByText('O MaisUfac quer contar o uso, sem identificar você');
  await expect(aviso).toBeVisible();
  await print(page, '11-aviso-metricas');
  await page.getByRole('button', { name: 'Desligar', exact: true }).click();
  await expect(aviso).toBeHidden();
  // Sair e entrar de novo: o aviso não volta e a chave continua desligada.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair da conta' }).click();
  await entrar(page);
  await expect(aviso).toBeHidden();
  await page.goto('/#/configuracoes');
  await expect(page.getByRole('switch', { name: /Compartilhar estatísticas anônimas de uso/ }).or(page.getByLabel(/Compartilhar estatísticas anônimas de uso/))).not.toBeChecked();
});

test('estatísticas anônimas: "Entendi" esconde o aviso e mantém a chave ligada', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('button', { name: 'Entendi', exact: true }).click();
  await expect(page.getByText('O MaisUfac quer contar o uso, sem identificar você')).toBeHidden();
  await page.goto('/#/configuracoes');
  await expect(page.getByRole('switch', { name: /Compartilhar estatísticas anônimas de uso/ }).or(page.getByLabel(/Compartilhar estatísticas anônimas de uso/))).toBeChecked();
});

test('páginas de instalação e privacidade', async ({ page }) => {
  await page.goto('/instalar/');
  await expect(page.getByRole('heading', { name: 'Instale o MaisUfac no iPhone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Adicionar à Tela de Início' })).toBeVisible();
  await print(page, '11-instalar', { fullPage: true });
  // Tutorial em vídeo: abre na própria página, sem a CSP barrar.
  await page.route('https://ufac-plus.github.io/**', (r) => r.fulfill({ path: '../assets/videos/instalar-iphone.mp4', contentType: 'video/mp4' }));
  const bloqueios = [];
  page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) bloqueios.push(m.text()); });
  await page.getByRole('link', { name: /ver o tutorial/ }).click();
  await expect(page.getByLabel(/Tutorial em vídeo/)).toBeVisible();
  await expect(page.getByRole('link', { name: /ver o tutorial/ })).toBeHidden();
  expect(bloqueios).toEqual([]);
  await page.goto('/privacidade/');
  await expect(page.getByRole('heading', { name: 'Privacidade do MaisUfac no iPhone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O repassador (Cloudflare Worker)' })).toBeVisible();
});

test.describe('Classroom', () => {
  // O Playwright não intercepta pedidos que passam pelo service worker.
  test.use({ serviceWorkers: 'block' });
test('conecta pelo Google (simulado) e mostra as atividades', async ({ page }) => {
  await workerFalso(page);
  // Google simulado: confere o pedido e volta para o app com o código.
  await page.route('https://accounts.google.com/**', (rota) => {
    const u = new URL(rota.request().url());
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('scope')).toContain('classroom.coursework.me.readonly');
    const volta = `${u.searchParams.get('redirect_uri')}?code=codigo-falso&state=${u.searchParams.get('state')}`;
    return rota.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(volta)})</script>` });
  });
  await page.route('https://classroom.googleapis.com/**', (rota) => {
    if (rota.request().method() === 'OPTIONS') {
      return rota.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' } });
    }
    expect(rota.request().headers().authorization).toMatch(/^Bearer A/);
    const u = new URL(rota.request().url());
    let corpo = {};
    if (u.pathname === '/v1/courses') corpo = { courses: [{ id: 'T1', name: 'Direito Civil VII', alternateLink: 'https://classroom.google.com/c/T1' }] };
    else if (u.pathname.endsWith('/courseWork')) corpo = { courseWork: [{ id: 'W1', title: 'Fichamento do capítulo 3', dueDate: { year: 2026, month: 11, day: 3 }, dueTime: { hours: 23, minutes: 59 }, alternateLink: 'https://classroom.google.com/c/T1/a/W1' }] };
    else corpo = { studentSubmissions: [{ courseWorkId: 'W1', state: 'CREATED' }] };
    return rota.fulfill({ json: corpo, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await entrar(page);
  await page.getByRole('button', { name: 'Conectar o Classroom' }).click();
  await expect(page.locator('.aviso-toast').getByText('Classroom conectado.')).toBeVisible();
  await expect(page).toHaveURL(/\/#\/inicio$/);
  await expect(page.getByText('Fichamento do capítulo 3')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir o Classroom' })).toBeVisible();
  await print(page, '14-classroom', { fullPage: true });
  // Desconectar apaga a autorização e as atividades.
  await page.goto('/#/configuracoes');
  await page.getByText('Desconectar o Classroom').click();
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click();
  await expect(page.locator('.aviso-toast').getByText('Classroom desconectado.')).toBeVisible();
  expect(await (await page.request.get('http://localhost:8787/__pedidos')).json()).toContain('POST /google/desconectar');
});
});

/** Puxar para atualizar com o dedo (eventos de toque, como no iPhone). */
async function puxar(page) {
  await page.evaluate(() => {
    const tela = document.querySelector('main.tela');
    // O WebKit do teste não deixa criar Touch: um Event com as mesmas listas basta para o app.
    const toque = (tipo, y) => {
      const e = new Event(tipo, { bubbles: true });
      const lista = [{ identifier: 1, target: tela, clientX: 200, clientY: y }];
      Object.defineProperty(e, 'touches', { value: tipo === 'touchend' ? [] : lista });
      Object.defineProperty(e, 'changedTouches', { value: lista });
      tela.dispatchEvent(e);
    };
    toque('touchstart', 150);
    toque('touchmove', 300);
    toque('touchend', 300);
  });
}

test('atualizar com o eTICKET fora do ar não fica girando para sempre', async ({ page }) => {
  test.setTimeout(90000);
  await workerFalso(page);
  await entrar(page);
  await page.request.get(`${WORKER}/__eticket-mudo`);
  await puxar(page);
  await expect(page.locator('.puxar.girando')).toBeVisible();
  // O app desiste em 25 s, mostra a falha e mantém os dados salvos.
  await expect(page.locator('.puxar.girando')).toHaveCount(0, { timeout: 40000 });
  await expect(page.getByText('Não consegui falar com o eTICKET agora')).toBeVisible();
  await expect(page.getByText('R$ 12,50').first()).toBeVisible();
});

test('Início e RU atualizam sem recriar os cartões (sem piscar)', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  const marcar = () => page.evaluate(() => document.querySelectorAll('main.tela .pilha > *').forEach((e) => (e.__marca = true)));
  const mantidos = () => page.evaluate(() => [...document.querySelectorAll('main.tela .pilha > section')].every((e) => e.__marca));
  await marcar();
  await puxar(page);
  await expect(page.locator('.puxar.girando')).toHaveCount(0);
  expect(await mantidos()).toBe(true);

  await page.getByRole('link', { name: 'RU' }).click();
  await expect(page.getByRole('heading', { name: 'RU', exact: true })).toBeVisible();
  await marcar();
  await page.getByRole('radio', { name: /Café/ }).click();
  await expect(page.getByText('Café preto')).toBeVisible();
  expect(await mantidos()).toBe(true);
});

/** Etapa 1 (Portal) do primeiro login; para na etapa do eTICKET. */
async function entrarSoNoPortal(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sou aluno' }).click();
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-de-teste');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  await expect(page.getByText('Ainda não tem acesso ao eTICKET?')).toBeVisible();
}

test('entrar sem o eTICKET: aviso em todas as abas e conectar depois', async ({ page }) => {
  const worker = await workerFalso(page);
  await entrarSoNoPortal(page);
  // Senha errada no eTICKET: a faixa de erro oferece seguir só com o Portal.
  await page.getByLabel('Senha do eTICKET').fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByText('O eTICKET não aceitou o CPF ou a senha')).toBeVisible();
  await print(page, '30-login-sem-eticket');
  const antes = (await worker.pedidos()).length;
  await page.getByRole('button', { name: 'Continuar só com o Portal', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar sem o eTICKET' }).last().click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();

  // Na Início e no RU, o convite é o próprio cartão do saldo (uma chamada só); em Horários e Relatórios, uma faixa.
  // Em Notas não há convite (não tem relação com o RU).
  const conectarNoCartao = page.locator('main:not([style*="hidden"]) .tingido').getByRole('button', { name: 'Conectar o eTICKET' });
  await expect(conectarNoCartao).toHaveCount(1);
  await expect(page.locator('.faixa.eticket')).toHaveCount(0);
  await expect(page.getByText('Sua sessão do eTICKET terminou')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mostrar QR' })).toHaveCount(0);
  await print(page, '31-inicio-sem-eticket');
  for (const [aba, faixas] of [['Horários', 1], ['Notas', 0], ['Relatórios', 1], ['RU', 0]]) {
    await page.locator('.abas').getByText(aba, { exact: true }).click();
    await expect(page.locator('main[data-tela]').getByRole('heading', { name: aba, exact: true })).toBeVisible();
    await expect(page.locator('main:not([style*="hidden"]) .faixa.eticket')).toHaveCount(faixas);
  }
  await expect(conectarNoCartao).toHaveCount(1);
  // O cardápio vem da página pública, sem login.
  await page.getByRole('radio', { name: /Café/ }).click();
  await expect(page.getByText('Café preto')).toBeVisible();
  await print(page, '32-ru-sem-eticket');
  // Depois de pular, nenhum pedido ao eTICKET além do cardápio público.
  const depois = (await worker.pedidos()).slice(antes);
  expect(depois.some((p) => p.includes('/eticket/menuExterno/'))).toBe(true);
  expect(depois.filter((p) => /^\w+ \/eticket\//.test(p) && !p.includes('/eticket/menuExterno/'))).toEqual([]);

  // Conectar depois, pelo cartão do RU.
  await conectarNoCartao.click();
  await expect(page.getByText('Ainda não tem acesso ao eTICKET?')).toHaveCount(0); // no Conectar não se oferece pular
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do eTICKET').fill('senha-eticket');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Conectar o eTICKET' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mostrar QR' })).toBeVisible();
});

test('sem eTICKET pelo cartão: cancelar mantém a etapa; senha errada no Conectar mantém o aviso; Sair limpa', async ({ page }) => {
  await workerFalso(page);
  await entrarSoNoPortal(page);
  await page.getByRole('button', { name: 'Continuar sem o eTICKET' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByLabel('Senha do eTICKET')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar sem o eTICKET' }).first().click();
  await page.getByRole('button', { name: 'Continuar sem o eTICKET' }).last().click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();

  // Senha errada no Conectar: erro normal (Relatar), e o aviso continua na Início.
  await page.getByRole('button', { name: 'Conectar o eTICKET' }).click();
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do eTICKET').fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByRole('button', { name: 'Relatar', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar só com o Portal', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('button', { name: 'Conectar o eTICKET' })).toHaveCount(1);

  // Sair apaga a escolha: o próximo login completo não mostra o aviso.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(page.getByText('Conectar o eTICKET do RU')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page.getByRole('button', { name: 'Sou aluno' })).toBeVisible();
  await entrar(page);
  await expect(page.getByRole('button', { name: 'Conectar o eTICKET' })).toHaveCount(0);
});

test('Biblioteca: buscar no acervo e ver os exemplares, sem precisar do login do Portal', async ({ page }) => {
  const worker = await workerFalso(page);
  await entrar(page);
  await page.request.get(`${WORKER}/__expirar-portal`); // a pesquisa é pública
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /Biblioteca/ }).click();
  await expect(page.getByRole('heading', { name: 'Biblioteca' })).toBeVisible();
  await expect(page.getByText('Pesquise no acervo')).toBeVisible();
  // Meus empréstimos (precisa do login; o app entrou sozinho de novo): o histórico cruzado com a Renovação
  // separa o atrasado (prazo vencido, ainda com a pessoa) do devolvido (#32).
  await expect(page.getByRole('heading', { name: 'Meus empréstimos' })).toBeVisible();
  await expect(page.getByText(/2 livros com você/)).toBeVisible();
  const atrasadoLivro = page.locator('.emprestimos .item').filter({ hasText: 'Curso de direito civil de exemplo' });
  await expect(atrasadoLivro.getByText('Atrasado', { exact: true })).toBeVisible();
  await expect(atrasadoLivro).toContainText('Prazo venceu em sex, 23 de out');
  const noPrazo = page.locator('.emprestimos .item').filter({ hasText: 'Manual fictício de contratos' });
  await expect(noPrazo.getByText('Com você', { exact: true })).toBeVisible();
  await expect(noPrazo).toContainText('Com você · devolver até qui, 5 de nov');
  // Lembrar devolução, como no Android: o sino só aparece no livro com prazo e ainda com a pessoa.
  await expect(noPrazo.getByRole('button', { name: 'Lembrar a devolução de Manual fictício de contratos' })).toBeVisible();
  await expect(atrasadoLivro.getByRole('button', { name: /Lembrar a devolução/ })).toHaveCount(0);
  await print(page, '42-biblioteca-lembrete');
  const devolvido = page.locator('.emprestimos .item').filter({ hasText: 'Teoria geral de exemplo' });
  await expect(devolvido.getByText('Devolvido', { exact: true })).toBeVisible();
  await expect(devolvido).toContainText('Devolvido em sex, 28 de ago');
  expect((await worker.pedidos()).some((p) => p.includes('/biblioteca/usuario/renovacao/emprestimos.action'))).toBe(true);
  await expect(page.getByRole('link', { name: /Renovar empréstimos/ })).toHaveAttribute('href', 'https://portal.ufac.br/biblioteca/usuario/renovacao/emprestimos.action');
  await expect(page.getByRole('link', { name: /Reservas/ })).toHaveAttribute('href', 'https://portal.ufac.br/biblioteca/usuario/reserva/reservas.action');
  const antes = (await worker.pedidos()).length;
  await page.getByLabel('Título, autor ou assunto').fill('direito civil');
  await page.getByLabel('Título, autor ou assunto').press('Enter');
  const titulo = page.getByRole('button', { name: /Curso de direito civil de exemplo: parte geral/ });
  await expect(titulo).toBeVisible();
  await expect(page.getByText('2 títulos')).toBeVisible();
  await expect(titulo).toContainText('SOUZA, Maria de Teste. · 2019');
  await expect(titulo).toContainText('Biblioteca Central');
  await print(page, '40-biblioteca-resultado');
  await titulo.click();
  const folha = page.getByRole('dialog');
  await expect(folha.getByText('2 disponíveis · 3 no total')).toBeVisible();
  await expect(folha.getByText('CLA 00001-1').first()).toBeVisible();
  await expect(folha.getByText('Emprestado')).toBeVisible();
  await print(page, '41-biblioteca-exemplares');
  await folha.getByRole('button', { name: 'Fechar' }).click();
  // A mesma busca de novo vem do cache: nenhum pedido novo à Ufac.
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(titulo).toBeVisible();
  const pedidos = (await worker.pedidos()).slice(antes).filter((p) => p.includes('/biblioteca/'));
  expect(pedidos.filter((p) => p.includes('resultado.action'))).toHaveLength(1);
  expect(pedidos.filter((p) => p.includes('itens.action'))).toHaveLength(1);
  // Busca sem resultado: estado vazio em linguagem humana.
  await page.getByLabel('Título, autor ou assunto').fill('nada');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByText('Nada encontrado')).toBeVisible();
});

test('Histórico do RU: aba Gastos soma cada mês do histórico já lido (#18)', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.goto('/#/historico');
  await expect(page.getByRole('heading', { name: 'Histórico' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Refeições' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: 'Gastos' }).click();
  await expect(page.getByRole('heading', { name: 'Outubro de 2026' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Setembro de 2026' })).toBeVisible();
  await expect(page.getByText('2 refeições')).toBeVisible();
  await expect(page.getByText('Soma o que aparece no histórico do eTICKET.')).toBeVisible();
});

test('Créditos: quem faz o MaisUfac, aberto pelas Configurações', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.goto('/#/configuracoes');
  await page.getByRole('button', { name: /Créditos/ }).click();
  await expect(page.getByRole('heading', { name: 'Créditos' })).toBeVisible();
  await expect(page.getByText('Quem faz o MaisUfac', { exact: true })).toBeVisible();
  await expect(page.getByText('mariodesunga')).toBeVisible();
  await expect(page.getByText('Colaborador · versão iPhone')).toBeVisible();
  await print(page, '42-creditos', { fullPage: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await print(page, '43-creditos-escuro', { fullPage: true });
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible();
});

// O service worker do app deixa os pedidos a outros sites passarem direto, mas no WebKit o Playwright não consegue
// interceptar o que passa por ele: aqui ele fica desligado para o site da Ufac simulado responder.
test.describe('sem service worker', () => {
  test.use({ serviceWorkers: 'block' });
  test('Editais da Proaes, Prograd e Proex: lista pública lida direto do site da Ufac, com cache', async ({ page }) => {
    await workerFalso(page);
    // Site da Ufac simulado com as fixtures públicas (nenhum pedido sai para a Ufac).
    const pedidos = [];
    await page.route('https://www3.ufac.br/**', (rota) => {
      const u = new URL(rota.request().url());
      pedidos.push(u.pathname + u.search);
      expect(rota.request().headers().accept).toBe('application/json');
      const arquivo = u.pathname.startsWith('/prograd/') ? 'prograd_editais.json' : u.pathname.startsWith('/proex/') ? 'proex_editais.json' : 'proaes_editais.json';
      const corpo = readFileSync(resolve(import.meta.dirname, '../fixtures/public', arquivo), 'utf8');
      return rota.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: corpo });
    });
    await entrar(page);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('link', { name: /Mapa do campus/ })).toHaveAttribute('href', 'https://sistemas.ufac.br/mapa/');
    await page.getByRole('button', { name: /Editais/ }).click();
    await expect(page.getByRole('heading', { name: 'Editais' })).toBeVisible();
    const edital = page.getByRole('link', { name: /Edital Proaes nº 22\/2026 - Programa Pulsar Acolhe/ });
    await expect(edital).toBeVisible();
    await expect(edital).toHaveAttribute('href', 'https://www3.ufac.br/proaes/2026/edital-proaes-no-22-2026-programa-pulsar-acolhe');
    await expect(edital).toHaveAttribute('target', '_blank');
    await expect(edital).toContainText('Publicado em 6 de novembro · atualizado em 16 de novembro');
    await expect(page.getByText('6 editais de 2026')).toBeVisible();
    await print(page, '44-editais-proaes');
    await page.getByRole('radio', { name: 'Prograd' }).click();
    await expect(page.getByRole('link', { name: /Edital Prograd nº 47\/2026/ })).toBeVisible();
    await expect(page.getByText('4 editais de 2026')).toBeVisible();
    // Prograd: aviso de monitoria (neste teste o app não está instalado: o convite é para instalar).
    await expect(page.getByText('Avise-me quando abrir bolsa de monitoria')).toBeVisible();
    // Filtro "Horas complementares": some o que é só auxílio/transporte e fica o que rende horas, com a faixa.
    const horas = page.getByRole('button', { name: 'Horas complementares', exact: true });
    await expect(horas).toHaveAttribute('aria-pressed', 'false');
    await horas.click();
    await expect(horas).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('2 editais de 4')).toBeVisible();
    await expect(page.getByRole('link', { name: /PET Agronomia/ })).toContainText('~30 a 60 h complementares por semestre');
    await expect(page.getByRole('link', { name: /Brinquedotecas/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Concessão de Transporte/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Auxílio para Realização/ })).toHaveCount(0);
    await expect(page.getByText('Confira a carga no PDF')).toBeVisible();
    // O filtro vale também na Proex.
    await page.getByRole('radio', { name: 'Proex' }).click();
    await expect(page.getByRole('link', { name: /Semanas Acadêmicas/ })).toContainText('~10 a 40 h complementares (pelo certificado)');
    await expect(page.getByRole('link', { name: /Auxílio Pró-Esporte para estudantes Atletas/ })).toHaveCount(0);
    await print(page, '46-editais-horas');
    // Sem o filtro, a Proex mostra os 17 editais; monitoria só existe como filtro na Prograd.
    await horas.click();
    await expect(page.getByText('17 editais de 2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Monitoria', exact: true })).toHaveCount(0);
    await page.getByRole('radio', { name: 'Prograd' }).click();
    await page.getByRole('button', { name: 'Monitoria', exact: true }).click();
    await expect(page.getByText('Nenhum edital de monitoria agora')).toBeVisible();
    await page.getByRole('button', { name: 'Monitoria', exact: true }).click();
    await expect(page.getByText('4 editais de 2026')).toBeVisible();
    // Voltar à Proaes e reabrir a tela vem do cache: um pedido só por pró-reitoria.
    await page.getByRole('radio', { name: 'Proaes' }).click();
    await expect(edital).toBeVisible();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await page.getByRole('button', { name: /Editais/ }).click();
    await expect(edital).toBeVisible();
    expect(pedidos.filter((p) => p.startsWith('/proaes/@search'))).toHaveLength(1);
    expect(pedidos.filter((p) => p.startsWith('/prograd/@search'))).toHaveLength(1);
    expect(pedidos.filter((p) => p.startsWith('/proex/@search'))).toHaveLength(1);
    await page.emulateMedia({ colorScheme: 'dark' });
    await print(page, '45-editais-escuro');
  });
});

test('Menu: "Sugerir ou relatar" no lugar vago da grade abre a sugestão de função e troca para problema', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  const atalho = page.locator('.grade-2').getByRole('button', { name: 'Sugerir ou relatar' });
  await expect(atalho).toBeVisible();
  await print(page, '46-menu-sugerir');
  await atalho.click();
  await expect(page.getByRole('heading', { name: 'Sugerir uma função' })).toBeVisible();
  await expect(page.getByLabel('Que função você quer no app?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar por e-mail' })).toBeVisible();
  await page.getByLabel('Que função você quer no app?').fill('avisar quando sair nota nova');
  await print(page, '47-sugerir-funcao');
  // O mesmo lugar serve para bug: troca sem perder o que já foi escrito.
  await page.getByRole('radio', { name: 'Relatar problema' }).click();
  await expect(page.getByRole('heading', { name: 'Relatar um problema' })).toBeVisible();
  await expect(page.getByLabel('O que aconteceu?')).toHaveValue('avisar quando sair nota nova');
});

test('iPhone instalado sem black-translucent mantém folga de 20 px na barra inferior', async ({ page }) => {
  await workerFalso(page);
  await page.setViewportSize({ width: 393, height: 793 });
  await entrar(page);
  const { height: alturaTela } = page.viewportSize();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    Object.defineProperty(window, 'screen', { value: { width: 393, height: 852 }, configurable: true });
    window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(250);
  const vars = await page.evaluate(() => ({
    falta: document.documentElement.style.getPropertyValue('--falta'),
    piso: document.documentElement.style.getPropertyValue('--inset-piso'),
  }));
  expect(vars).toEqual({ falta: '0px', piso: '34px' });
  const abas = await page.locator('.abas').boundingBox();
  expect(Math.round(abas.y + abas.height)).toBe(alturaTela - 20);
});

// ---- Início personalizável e carteira de estudante ----
const ordemDosCartoes = (page) => page.locator('[data-cartao]').evaluateAll((els) => els.map((e) => e.dataset.cartao));
// PNG 40x25 azul, gerado aqui para não depender de arquivo de foto.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAZCAIAAADMuvsyAAAAKUlEQVR4nO3NIREAAAgEsPeEoyYxCYHA7G5+qZ4XEYvFYrFYLBaLxWcLX8Dv/ix2S5UAAAAASUVORK5CYII=', 'base64');

test('Início personalizável: modo edição estilo iPhone (tremer, tirar, pôr, reordenar e restaurar); identificação fixa', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await expect.poll(() => ordemDosCartoes(page)).toEqual(['saldo', 'aula', 'refeicao', 'classroom', 'carteira']);
  await expect(page.getByRole('button', { name: 'Adicionar carteira de estudante' })).toBeVisible();
  await page.getByRole('button', { name: 'Personalizar Início' }).scrollIntoViewIfNeeded();
  await print(page, '63-inicio-carteira-e-personalizar');

  await page.getByRole('button', { name: 'Personalizar Início' }).click();
  await expect(page.locator('.editando-inicio')).toBeVisible();
  await expect(page.locator('.vaga.editavel')).toHaveCount(5);
  // O cartão de identificação continua fixo, sem botão de tirar nem classe editável.
  await expect(page.locator('.cartao-identificacao.editavel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tirar Identificação/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Tirar Próxima aula da Início' }).click();
  await expect(page.getByRole('button', { name: 'Pôr Próxima aula na Início' })).toBeVisible();
  await page.getByRole('button', { name: 'Pôr Mapa do campus na Início' }).click();
  await expect(page.locator('.vaga[data-cartao="mapa"]')).toBeVisible();
  await page.locator('.vaga[data-cartao="carteira"]').focus();
  await page.locator('.vaga[data-cartao="carteira"]').press('ArrowUp');
  // Arrastar por ponteiro usando a alça (⋮⋮): move o cartão "mapa" acima de "carteira".
  const alcaMapa = page.locator('.vaga[data-cartao="mapa"] .cartao-alca');
  const alvoCarteira = page.locator('.vaga[data-cartao="carteira"]');
  await alvoCarteira.scrollIntoViewIfNeeded();
  await alcaMapa.scrollIntoViewIfNeeded();
  const boxMapa = await alcaMapa.boundingBox();
  const boxCarteira = await alvoCarteira.boundingBox();
  await page.mouse.move(boxMapa.x + boxMapa.width / 2, boxMapa.y + boxMapa.height / 2);
  await page.mouse.down();
  await page.mouse.move(boxMapa.x + boxMapa.width / 2, boxCarteira.y + 4, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => ordemDosCartoes(page)).toEqual(['saldo', 'refeicao', 'mapa', 'carteira', 'classroom']);
  await print(page, '60-personalizar-inicio', { fullPage: true });

  await page.getByRole('button', { name: 'Concluir' }).first().click();
  await expect(page.locator('.editando-inicio')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect.poll(() => ordemDosCartoes(page)).toEqual(['saldo', 'refeicao', 'mapa', 'carteira', 'classroom']);
  await expect(page.locator('.cartao-identificacao')).toBeVisible();
  await expect(page.locator('.capivara-alca')).toHaveCount(1);
  await expect(page.getByText('Próxima aula')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Mapa do campus/ })).toHaveAttribute('href', 'https://sistemas.ufac.br/mapa/');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await expect.poll(() => ordemDosCartoes(page)).toEqual(['saldo', 'refeicao', 'mapa', 'carteira', 'classroom']);

  // Atalhos novos levam à tela certa (e #/personalizar também abre o modo edição, voltando a #/inicio ao concluir).
  await page.goto('/#/personalizar');
  await expect(page.locator('.editando-inicio')).toBeVisible();
  await page.getByRole('button', { name: 'Pôr Biblioteca na Início' }).click();
  await page.getByRole('button', { name: 'Concluir' }).first().click();
  await expect(page).toHaveURL(/#\/inicio$/);
  await page.locator('[data-cartao="biblioteca"]').click();
  await expect(page).toHaveURL(/#\/biblioteca/);

  await page.goto('/#/personalizar');
  await page.getByRole('button', { name: 'Restaurar o padrão' }).click();
  await expect(page.getByRole('button', { name: 'Restaurar o padrão' })).toBeDisabled();
  await page.getByRole('button', { name: 'Concluir' }).first().click();
  await expect.poll(() => ordemDosCartoes(page)).toEqual(['saldo', 'aula', 'refeicao', 'classroom', 'carteira']);
});

test('carteira de estudante: escolher foto, ver em tela cheia, trocar por PDF e apagar', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.getByRole('button', { name: 'Adicionar carteira de estudante' }).click();
  await expect(page.getByRole('heading', { name: 'Carteira de estudante', level: 1 })).toBeVisible();
  await expect(page.getByText('Fica só neste iPhone').first()).toBeVisible();
  // Escanear abre a câmera direto; "Escolher arquivo" aceita PDF (o scanner do app Arquivos salva em PDF).
  await expect(page.locator('input[data-origem="camera"]')).toHaveAttribute('capture', 'environment');
  await expect(page.locator('input[data-origem="arquivo"]')).toHaveAttribute('accept', /application\/pdf/);
  await print(page, '61-carteira-vazia', { fullPage: true });

  const escolher = async (botao, arquivo) => {
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: botao }).click()]);
    await seletor.setFiles(arquivo);
  };
  await escolher('Escolher foto', { name: 'carteira.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: 'Sua carteira de estudante' })).toBeVisible();
  await expect(page.locator('.selo', { hasText: 'Carteira guardada' })).toBeVisible();

  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar carteira' }).scrollIntoViewIfNeeded();
  await print(page, '64-inicio-carteira-guardada');
  await page.getByRole('button', { name: 'Mostrar carteira' }).click();
  const tela = page.getByRole('dialog', { name: 'Carteira de estudante' });
  await expect(tela).toBeVisible();
  await expect(tela.getByRole('img', { name: 'Sua carteira de estudante' })).toBeVisible();
  await print(page, '62-carteira-tela-cheia');
  await tela.getByRole('button', { name: 'Fechar' }).click();
  await expect(tela).toHaveCount(0);

  // Continua lá depois de fechar o app.
  await page.reload();
  await page.getByRole('button', { name: 'Mostrar carteira' }).click();
  await expect(page.getByRole('dialog', { name: 'Carteira de estudante' })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Trocar por um PDF de 2 páginas (frente e verso digitalizados no app Arquivos).
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 120] >> endobj\n',
    '4 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 120] >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const o of objs) { offsets.push(pdf.length); pdf += o; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  await page.goto('/#/carteira');
  await escolher('Escolher arquivo', { name: 'Digitalizado.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf, 'utf8') });
  await expect(page.locator('.selo', { hasText: 'PDF guardado' })).toBeVisible();
  await print(page, '65-carteira-pdf');
  // Na Início, o PDF aparece como carteirinha desenhada (não mais a palavra "PDF" em vermelho).
  await page.goto('/#/inicio');
  await expect(page.locator('.carteira-mini .carteirinha')).toBeVisible();
  // O desenho ocupa a moldura inteira: sem borda nem fundo branco sobrando nas laterais.
  const encaixe = await page.locator('.carteira-mini').evaluate((m) => {
    const a = m.getBoundingClientRect();
    const b = m.querySelector('.cor-base').getBoundingClientRect();
    return [b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom];
  });
  for (const sobra of encaixe) expect(sobra).toBeLessThanOrEqual(0.01);
  await page.locator('.carteira-linha').scrollIntoViewIfNeeded();
  await print(page, '66-inicio-carteira-pdf');
  await page.goto('/#/carteira');
  await page.getByRole('button', { name: 'Mostrar em tela cheia' }).click();
  const telaPdf = page.getByRole('dialog', { name: 'Carteira de estudante' });
  await expect(telaPdf.locator('.carteira-pagina canvas')).toHaveCount(2);
  await expect(telaPdf.getByText('Página 1 de 2')).toBeVisible();
  await expect(telaPdf.getByText('Página 2 de 2')).toBeVisible();
  await telaPdf.getByRole('button', { name: 'Fechar' }).click();

  await page.getByRole('button', { name: 'Apagar carteira' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click();
  await expect(page.getByRole('button', { name: 'Escolher foto' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('button', { name: 'Adicionar carteira de estudante' })).toBeVisible();
});

test('carteira: imagem que não abre dá aviso humano e nada é guardado', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.goto('/#/carteira');
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Escolher foto' }).click()]);
  await seletor.setFiles({ name: 'quebrada.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('não é imagem') });
  await expect(page.getByText('Não consegui abrir essa imagem').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escolher foto' })).toBeVisible();
});

test('Personalizar com texto grande: sem transbordar na tela', async ({ page }) => {
  await workerFalso(page);
  await entrar(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#/personalizar');
  await expect(page.locator('.editando-inicio')).toBeVisible();
  await page.addStyleTag({ content: `html { font-size: 28px !important }` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await print(page, '65-personalizar-texto-grande');
});
