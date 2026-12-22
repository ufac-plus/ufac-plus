// 429 do Worker (muitos logins em um minuto) não é senha errada: o login automático não pode desligar.
import { expect, test, vi } from 'vitest';

const banco = new Map();
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => banco.get(k),
  gravar: async (k, v) => void banco.set(k, v),
  apagar: async (k) => void banco.delete(k),
  apagarTudo: async () => banco.clear(),
}));
const cred = await import('../src/lib/credenciais.js');
const { lerPagina, MuitasTentativas } = await import('../src/lib/api.js');
await import('../src/lib/sessao.js');

test('429 no login automático: avisa para esperar e mantém a senha guardada', async () => {
  await cred.guardar('portal', '12345678901', 'senha');
  vi.stubGlobal('fetch', async (_, { method }) =>
    method === 'POST'
      ? new Response('{}', { status: 429 })
      : new Response('<form></form>', { status: 200, headers: { 'X-Url-Final': 'https://portal.ufac.br/aluno/login.action' } }),
  );
  await expect(lerPagina('portal', '/aluno/index.action')).rejects.toBeInstanceOf(MuitasTentativas);
  expect(await cred.paraLoginAutomatico('portal')).toEqual({ cpf: '12345678901', senha: 'senha' });
});
