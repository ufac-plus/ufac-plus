// Lembrar devolução, como no Android (issue #8): 2 dias antes do prazo, às 9h; o título não sai do iPhone.
import { describe, expect, test } from 'vitest';
import { chaveEmprestimo, lembreteDe, planejarDevolucoes, sincronizarDevolucoes } from '../src/lib/dominio/devolucao.js';
import { montarAgenda, PREFS_PADRAO } from '../src/lib/push.js';

const agora = new Date(2026, 11, 22, 10, 0);
const emprestimo = (extra = {}) => ({ titulo: 'Biologia Celular', retiradaEm: '2026-12-15T00:00:00', devolucaoEm: '2026-12-29T00:00:00', ...extra });

describe('lembrar devolução', () => {
  test('o lembrete guarda o prazo que o site informou', () => {
    expect(lembreteDe(emprestimo(), agora)).toEqual({ titulo: 'Biologia Celular', retiradaEm: '2026-12-15T00:00:00', prazo: '2026-12-29' });
  });

  test('avisa às 9h, 2 dias antes; o que já passou não entra', () => {
    const [d] = planejarDevolucoes([lembreteDe(emprestimo(), agora)], agora);
    expect(d.quando).toEqual(new Date(2026, 11, 27, 9, 0));
    expect(planejarDevolucoes([{ titulo: 'X', retiradaEm: 'r', prazo: '2026-12-23' }], agora)).toEqual([]);
  });

  test('renovou: segue o prazo novo; devolveu: sai; não apareceu na leitura: fica', () => {
    const l = lembreteDe(emprestimo(), agora);
    const outro = { titulo: 'Química', retiradaEm: 'r2', prazo: '2027-01-10' };
    const renovado = sincronizarDevolucoes([l, outro], [emprestimo({ devolucaoEm: '2027-01-05T00:00:00' })], agora);
    expect(renovado.map((x) => x.prazo)).toEqual(['2027-01-05', '2027-01-10']);
    const devolvido = emprestimo({ devolucaoEm: '2026-12-20T00:00:00', naRenovacao: false });
    expect(sincronizarDevolucoes([l], [devolvido], agora).map(chaveEmprestimo)).toEqual([]);
  });

  test('na agenda do Worker vai só a data e o tipo, nunca o título', () => {
    const agenda = montarAgenda({ prefs: PREFS_PADRAO, devolucoes: [lembreteDe(emprestimo(), agora)], agora });
    expect(agenda.unicos).toEqual([{ em: Math.floor(new Date(2026, 11, 27, 9, 0).getTime() / 60000), t: 'devolucao', r: '2026-12-29' }]);
    expect(JSON.stringify(agenda)).not.toContain('Biologia');
  });
});
