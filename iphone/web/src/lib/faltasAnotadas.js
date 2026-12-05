// Faltas anotadas pelo aluno, guardadas só neste iPhone (IndexedDB), por semestre e disciplina.
// "Limpar dados salvos" não apaga (não vêm da Ufac, não dá para ler de novo); "Sair" apaga, como todo o resto.
import { gravar, ler } from './armazenamento.js';
import { nomeDeDisciplinaComparavel } from './dominio/academico.js';

const CHAVE = 'faltasAnotadas';
export const MAXIMO_POR_DIA = 8;

const chaveDe = (semestre, disciplina) => `${semestre}|${nomeDeDisciplinaComparavel(disciplina)}`;

export async function lerTodasAnotacoes() {
  return (await ler(CHAVE)) ?? {};
}

/** Anotações de uma disciplina já lidas de `lerTodasAnotacoes`, sem ir ao banco. */
export const anotacoesDe = (todas, semestre, disciplina) => todas[chaveDe(semestre, disciplina)] ?? [];

export async function lerAnotacoes(semestre, disciplina) {
  return anotacoesDe(await lerTodasAnotacoes(), semestre, disciplina);
}

async function alterar(semestre, disciplina, fn) {
  const todas = await lerTodasAnotacoes();
  const chave = chaveDe(semestre, disciplina);
  const lista = fn(todas[chave] ?? []).sort((a, b) => a.data.localeCompare(b.data));
  if (lista.length) todas[chave] = lista;
  else delete todas[chave];
  await gravar(CHAVE, todas);
}

/** Um registro por dia: anotar de novo no mesmo dia troca a quantidade. */
export async function anotarFalta(semestre, disciplina, { data, quantidade }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Data inválida');
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > MAXIMO_POR_DIA) throw new Error('Quantidade inválida');
  await alterar(semestre, disciplina, (lista) => [...lista.filter((a) => a.data !== data), { data, quantidade }]);
}

export async function removerFalta(semestre, disciplina, data) {
  await alterar(semestre, disciplina, (lista) => lista.filter((a) => a.data !== data));
}
