import { describe, expect, it } from 'vitest';
import { ehPeriodoEspecial, semestreParaMostrar } from '../src/lib/dominio/academico.js';
import { mensagemDoPortal } from '../src/lib/extratores/portal.js';

describe('período especial (DPLE) no "Período de Matrícula"', () => {
  it('reconhece DPLE e PLE, e não confunde com semestre comum', () => {
    expect(ehPeriodoEspecial('DPLE / 2027')).toBe(true);
    expect(ehPeriodoEspecial('PLE / 2027')).toBe(true);
    expect(ehPeriodoEspecial('2° Semestre / 2026')).toBe(false);
    expect(ehPeriodoEspecial(null)).toBe(false);
  });
  it('mostra o semestre das Notas no lugar do DPLE', () => {
    expect(semestreParaMostrar('DPLE / 2027', '2° Semestre / 2026')).toBe('2º / 2026');
    expect(semestreParaMostrar('DPLE / 2027', null)).toBe('Período especial / 2027');
    expect(semestreParaMostrar('2° Semestre / 2026', '1° Semestre / 2026')).toBe('2º / 2026');
  });
});

describe('mensagem do Portal no lugar do PDF', () => {
  it('lê a caixa de erro do Struts', () => {
    const html = '<html><body><ul class="actionError"><li><span> Aluno não possui matrícula no período. </span></li></ul></body></html>';
    expect(mensagemDoPortal(html)).toBe('Aluno não possui matrícula no período.');
  });
  it('lê o alert() da página de volta', () => {
    expect(mensagemDoPortal('<script>$(function(){ alert("Não há matrícula no período DPLE / 2027."); });</script>')).toBe('Não há matrícula no período DPLE / 2027.');
  });
  it('sem caixa de mensagem, ou com algo parecido com CPF/matrícula, devolve null', () => {
    expect(mensagemDoPortal('<html><body><p>Fulano de Tal 12345678901</p></body></html>')).toBeNull();
    expect(mensagemDoPortal('<div class="erro">Matrícula 12345678901 sem vínculo</div>')).toBeNull();
    expect(mensagemDoPortal('')).toBeNull();
  });
});
