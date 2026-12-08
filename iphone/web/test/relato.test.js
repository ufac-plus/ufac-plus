// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';

vi.mock('../src/lib/armazenamento.js', () => ({ ler: vi.fn(async () => undefined) }));
vi.mock('../src/lib/registro.js', () => ({ lerRegistro: vi.fn(async () => []) }));

import { CONTATO_EMAIL } from '../src/lib/config.js';
import { lerParametroRelato, linkEmail, montarRelato, textoTecnico } from '../src/lib/relato.js';

const TECNICO = 'MaisUfac 1.11 (iPhone/PWA) · iOS 18.2 · instalado · online\nPerfil: aluno · Tela: Menu\nEventos (mais recentes no fim):\n08/12 02:00 erro tela=notas';

describe('relato de problema', () => {
  test('cabeçalho técnico identifica o app como MaisUfac', async () => {
    const tecnico = await textoTecnico('Início');
    expect(tecnico.startsWith('MaisUfac ')).toBe(true);
    expect(tecnico).not.toContain('UFAC+');
  });

  test('montarRelato preserva a descrição e inclui o bloco técnico', () => {
    const corpo = montarRelato('  travou ao abrir  ', 'MaisUfac 1.11');
    expect(corpo).toContain('travou ao abrir');
    expect(corpo).toContain('MaisUfac 1.11');
  });
});

describe('contato por e-mail', () => {
  test('o e-mail padrão de pedidos e problemas é o do projeto', () => {
    expect(CONTATO_EMAIL).toBe('MaisUfacApp@gmail.com');
  });

  test('sugestão vai com assunto de sugestão de função', () => {
    const url = new URL(linkEmail('corpo da ideia', 'ideia'));
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('MaisUfacApp@gmail.com');
    expect(url.searchParams.get('subject')).toMatch(/^MaisUfac iPhone [\d.]+: sugestão de função$/);
    expect(url.searchParams.get('body')).toBe('corpo da ideia');
  });

  test('problema continua com assunto de problema', () => {
    const url = new URL(linkEmail('corpo', 'problema'));
    expect(url.searchParams.get('subject')).toMatch(/: problema$/);
  });
});

describe('sugestão de função', () => {
  test('rota "ideia/<origem>" abre como sugestão', () => {
    expect(lerParametroRelato('ideia/Menu')).toEqual({ tipo: 'ideia', origem: 'Menu' });
  });

  test('rota antiga (só a origem) continua abrindo como problema', () => {
    expect(lerParametroRelato(encodeURIComponent('Configurações'))).toEqual({ tipo: 'problema', origem: 'Configurações' });
    expect(lerParametroRelato('')).toEqual({ tipo: 'problema', origem: '' });
  });

  test('o texto da sugestão leva a ideia e só a versão do app, sem o registro de erros', () => {
    const corpo = montarRelato('  avisar quando sair nota nova ', TECNICO, 'ideia');
    expect(corpo).toContain('Que função você quer?');
    expect(corpo).toContain('avisar quando sair nota nova');
    expect(corpo).toContain('MaisUfac 1.11 (iPhone/PWA) · iOS 18.2');
    expect(corpo).not.toContain('Perfil:');
    expect(corpo).not.toContain('erro tela=notas');
  });
});
