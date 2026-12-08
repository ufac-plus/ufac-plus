import { expect, test } from '@playwright/test';

const RELEASE_PADRAO = {
  assets: [
    {
      name: 'maisufac-v0.1.18.apk',
      browser_download_url: 'https://github.com/ufac-plus/ufac-plus/releases/download/v0.1.18/maisufac-v0.1.18.apk',
    },
  ],
};

function interceptarGitHub(page, release = RELEASE_PADRAO) {
  return page.route('https://api.github.com/repos/ufac-plus/ufac-plus/releases/latest', (rota) =>
    rota.fulfill({ json: release }),
  );
}

test('favicons HD e zero chamadas de terceiros em index.html e privacidade.html', async ({ page, request }) => {
  const externos = [];
  page.on('request', (req) => {
    const u = new URL(req.url());
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') externos.push(u.hostname);
  });
  await interceptarGitHub(page);

  for (const caminho of ['/index.html', '/privacidade.html']) {
    await page.goto(caminho);
    await expect(page.locator('link[rel="icon"][sizes="32x32"]')).toHaveAttribute('href', 'assets/icone-32.png');
    await expect(page.locator('link[rel="icon"][sizes="192x192"]')).toHaveAttribute('href', 'assets/icone-192.png');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', 'assets/icone-180.png');
  }

  for (const asset of ['/assets/icone-32.png', '/assets/icone-192.png', '/assets/icone-180.png']) {
    expect((await request.get(asset)).ok()).toBe(true);
  }
  expect(externos.filter((h) => h !== 'api.github.com')).toEqual([]);
});

for (const [sistema, ua] of [
  ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'],
  ['Windows PC', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'],
]) {
  test(`Desktop (${sistema}): QR codes grandes para iPhone e Android, atualização de release e opção de prosseguir no computador`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: ua,
      hasTouch: false,
      colorScheme: 'dark',
    });
    const page = await context.newPage();
    await interceptarGitHub(page, {
      assets: [
        {
          name: 'maisufac-v0.1.99.apk',
          browser_download_url: 'https://github.com/ufac-plus/ufac-plus/releases/download/v0.1.99/maisufac-v0.1.99.apk',
        },
      ],
    });

    await page.goto('/index.html');

    // Seção #baixar: ambos os cartões visíveis com QR codes grandes sobre fundo branco
    const qrIphone = page.locator('#iphone .qr-bloco svg');
    const qrAndroid = page.locator('#android .qr-bloco svg');
    await expect(qrIphone).toBeVisible();
    await expect(qrAndroid).toBeVisible();

    const boxI = await qrIphone.boundingBox();
    const boxA = await qrAndroid.boundingBox();
    expect(boxI.width).toBeGreaterThanOrEqual(160);
    expect(boxI.height).toBeGreaterThanOrEqual(160);
    expect(boxA.width).toBeGreaterThanOrEqual(160);
    expect(boxA.height).toBeGreaterThanOrEqual(160);

    // Fundo branco garantido mesmo em modo escuro
    const fundoMoldura = await page.locator('#iphone .qr-moldura').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fundoMoldura).toBe('rgb(255, 255, 255)');

    // SVGs válidos e distintos, e Android atualizado para v0.1.99
    const pathI = await qrIphone.locator('path').first().getAttribute('d');
    const pathA = await qrAndroid.locator('path').first().getAttribute('d');
    expect(pathI?.length).toBeGreaterThan(20);
    expect(pathA?.length).toBeGreaterThan(20);
    expect(pathI).not.toBe(pathA);

    // Opção explícita de prosseguir no computador em ambos os cartões
    const linkWebPc = page.locator('#iphone a.prosseguir-pc');
    await expect(linkWebPc).toBeVisible();
    await expect(linkWebPc).toHaveAttribute('href', 'https://ufac-plus-ios.pages.dev/');

    const linkApkPc = page.locator('#android a.apk.prosseguir-pc');
    await expect(linkApkPc).toBeVisible();
    await expect(linkApkPc).toHaveAttribute(
      'href',
      'https://github.com/ufac-plus/ufac-plus/releases/download/v0.1.99/maisufac-v0.1.99.apk',
    );

    // Clicar em "Baixar o app" no herói abre o modal com os dois QR codes grandes + prosseguir no computador
    await page.locator('#ctaPrincipal').click();
    const modal = page.locator('#modalQr');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('open', '');

    const modalQrI = modal.locator('[data-qr="iphone"] svg');
    const modalQrA = modal.locator('[data-qr="android"] svg');
    await expect(modalQrI).toBeVisible();
    await expect(modalQrA).toBeVisible();
    expect((await modalQrI.boundingBox()).width).toBeGreaterThanOrEqual(168);
    expect((await modalQrA.boundingBox()).width).toBeGreaterThanOrEqual(168);

    await expect(modal.locator('a[href="https://ufac-plus-ios.pages.dev/"]')).toBeVisible();
    await expect(
      modal.locator('a.apk[href="https://github.com/ufac-plus/ufac-plus/releases/download/v0.1.99/maisufac-v0.1.99.apk"]'),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await context.close();
  });
}

test('Mobile (iPhone, Android e iPadOS) mantém fluxo direto sem QR desktop nem modal', async ({ browser }) => {
  // iPhone
  const ctxIos = await browser.newContext({
    viewport: { width: 393, height: 852 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    hasTouch: true,
  });
  const pIos = await ctxIos.newPage();
  await interceptarGitHub(pIos);
  await pIos.goto('/index.html');
  await expect(pIos.locator('#iphone')).toHaveClass(/sua/);
  await expect(pIos.locator('#iphone .qr-bloco')).toBeHidden();
  await expect(pIos.locator('#ctaPrincipal')).toHaveAttribute('href', 'https://ufac-plus-ios.pages.dev/instalar/');
  await expect(pIos.locator('#modalQr')).toBeHidden();
  await ctxIos.close();

  // Android
  const ctxAnd = await browser.newContext({
    viewport: { width: 412, height: 915 },
    userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    hasTouch: true,
  });
  const pAnd = await ctxAnd.newPage();
  await interceptarGitHub(pAnd);
  await pAnd.goto('/index.html');
  await expect(pAnd.locator('#android')).toHaveClass(/sua/);
  await expect(pAnd.locator('#android .qr-bloco')).toBeHidden();
  await expect(pAnd.locator('#ctaPrincipal')).toHaveAttribute('href', /\.apk$/);
  await ctxAnd.close();

  // iPadOS (MacIntel com maxTouchPoints > 1)
  const ctxIpad = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    hasTouch: true,
  });
  await ctxIpad.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
  });
  const pIpad = await ctxIpad.newPage();
  await interceptarGitHub(pIpad);
  await pIpad.goto('/index.html');
  await expect(pIpad.locator('#iphone')).toHaveClass(/sua/);
  await expect(pIpad.locator('#iphone .qr-bloco')).toBeHidden();
  await ctxIpad.close();
});

test('site: pedir uma função por e-mail (novidades, dúvidas e rodapé), sem pop-up nem formulário', async ({ page }) => {
  await interceptarGitHub(page);
  await page.goto('/index.html');
  const assunto = async (link) => new URL(await link.getAttribute('href')).searchParams.get('subject');
  const ehEmail = /^mailto:MaisUfacApp@gmail\.com\?/;

  const naNovidades = page.locator('#novidades').getByRole('link', { name: 'Sugerir uma função' });
  await expect(naNovidades).toHaveAttribute('href', ehEmail);
  expect(await assunto(naNovidades)).toBe('MaisUfac: sugestão de função');

  await page.getByText('Tenho uma ideia para o app. Como peço?').click();
  await expect(page.locator('#sobre').getByRole('link', { name: 'MaisUfacApp@gmail.com' }).first()).toBeVisible();

  const rodape = page.locator('footer');
  await expect(rodape.getByRole('link', { name: 'Sugerir uma função' })).toHaveAttribute('href', ehEmail);
  const problema = rodape.getByRole('link', { name: 'Relatar um problema' });
  await expect(problema).toHaveAttribute('href', ehEmail);
  expect(await assunto(problema)).toBe('MaisUfac: problema');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
});
