// Ordem dos cartões da Início escolhida pela pessoa, guardada só neste iPhone.
import { gravar, ler } from './armazenamento.js';
import { normalizarCartoes } from './dominio/inicioCartoes.js';

export const lerCartoes = async () => normalizarCartoes(await ler('inicioCartoes'));
export const gravarCartoes = (lista) => gravar('inicioCartoes', normalizarCartoes(lista));
