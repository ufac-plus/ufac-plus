// O app da web num Android emulado (motor do Chrome), com o mesmo Worker falso. Nenhum pedido vai para a Ufac.
// O botão de voltar do aparelho não existe na emulação: page.goBack() é o voltar entre telas, e Esc aciona o mesmo
// CloseWatcher que o botão do Android aciona. O gesto de verdade se confere num celular.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const PRINTS = resolve(import.meta.dirname, 'prints');
mkdirSync(PRINTS, { recursive: true });
const print = async (page, nome) => {
  await page.waitForTimeout(500); // fim da animação de entrada
  await page.screenshot({ path: `${PRINTS}/android-${nome}.png` });
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-02T18:40:00-05:00'));
  await page.request.get('http://localhost:8787/__reset');
});

async function ateEtapa2(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sou aluno' }).click();
  await page.getByLabel('CPF').fill('00000000000');
  await page.getByLabel('Senha do Portal do Aluno').fill('senha-de-teste');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  await expect(page.getByText('Agora, a senha do eTICKET')).toBeVisible();
}
async function entrar(page) {
  await ateEtapa2(page);
  await page.getByLabel('Senha do eTICKET').fill('senha-eticket');
  await page.getByRole('button', { name: 'Entrar no eTICKET' }).click();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
}

test('nenhuma tela fala em iPhone, iOS, Safari ou iCloud', async ({ page }) => {
  test.setTimeout(60000);
  const conferir = async (onde) => {
    const texto = await page.evaluate(() => document.body.textContent + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' '));
    expect(texto, onde).not.toMatch(/iPhone|\biOS\b|Safari|iCloud|Tela de Início/);
  };
  await page.goto('/');
  await expect(page.getByText('Instale na tela inicial')).toBeVisible();
  await conferir('boas-vindas');
  await print(page, '01-boas-vindas');
  await entrar(page);
  for (const rota of ['inicio', 'horarios', 'notas', 'relatorios', 'ru', 'menu', 'configuracoes', 'historico', 'biblioteca', 'editais/prograd', 'calendario', 'relatar', 'relatar/ideia/Menu', 'personalizar', 'carteira', 'login/portal']) {
    await page.goto(`/#/${rota}`);
    await expect(page.locator(`main.tela[data-tela="${rota.split('/')[0]}"]`)).toBeVisible();
    await page.waitForTimeout(500);
    await conferir(rota);
    if (['configuracoes', 'relatar', 'inicio'].includes(rota)) await print(page, rota);
  }
});

test('voltar anda pelas telas e nunca fica em branco', async ({ page }) => {
  await entrar(page);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible();
  const soUma = page.locator('main.tela'); // durante a animação, a tela que sai ainda está na página
  await expect(soUma).toHaveCount(1);
  await page.goBack();
  await expect(soUma).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
  await page.goBack();
  await expect(soUma).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
});

test('voltar com o QR aberto fecha só o QR; trocar de tela também fecha', async ({ page }) => {
  await entrar(page);
  await page.getByRole('link', { name: 'RU' }).click();
  const qr = page.getByRole('dialog', { name: 'QR do RU' });
  await page.getByRole('button', { name: 'Mostrar QR de entrada' }).click();
  await expect(qr).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(qr).toHaveCount(0);
  await expect(page.locator('main[data-tela="ru"]')).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar QR de entrada' }).click();
  await expect(qr).toBeVisible();
  await page.goBack(); // navegador sem CloseWatcher: o voltar troca a tela de trás
  await expect(qr).toHaveCount(0);
  await expect(page.locator('main[data-tela="inicio"]')).toBeVisible();
});

test('voltar na etapa 2 do login vai para a etapa 1', async ({ page }) => {
  await ateEtapa2(page);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Senha do Portal do Aluno')).toBeVisible();
  await expect(page.getByLabel('CPF')).toHaveValue('000.000.000-00');
  await expect(page).toHaveURL(/#\/login\/aluno$/);
});

test('PDF: sem leitor no navegador, oferece baixar', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => false }));
  await entrar(page);
  await page.getByRole('link', { name: 'Relatórios' }).click();
  await page.getByRole('button', { name: 'Visualizar Atestado de Matrícula' }).click();
  await expect(page.getByText('PDF pronto')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await print(page, 'pdf');
  const [baixado] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Baixar o PDF' }).click()]);
  expect(baixado.suggestedFilename()).toMatch(/\.pdf$/);
});

test('abre offline com o QR do RU', async ({ page, context }) => {
  await entrar(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar QR' }).click();
  await expect(page.getByRole('dialog', { name: 'QR do RU' }).getByText('Funciona offline')).toBeVisible();
});

test('/instalar mostra os passos do Android, e dá para ver os do iPhone', async ({ page }) => {
  await page.goto('/instalar/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Instale o MaisUfac no.*Android/);
  await expect(page.getByRole('heading', { name: 'Toque nos três pontinhos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Adicionar à Tela de Início' })).toBeHidden();
  await page.screenshot({ path: `${PRINTS}/android-instalar.png`, fullPage: true });
  await page.getByRole('link', { name: 'Vai instalar no iPhone? Veja os passos' }).click();
  await expect(page.getByRole('heading', { name: 'Adicionar à Tela de Início' })).toBeVisible();
});
