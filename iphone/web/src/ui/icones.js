// Uma única família de ícones de traço arredondado (24×24), desenhados aqui para não baixar nada.
const P = {
  // Barra de abas (desenho das demonstrações da aba Horários, 21/12/2026).
  abaInicio: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  abaHorarios: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  // Semana em colunas (Ver grade completa).
  quadroSemana: '<rect x="3.5" y="4.5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M9.2 9.5V20M14.8 9.5V20"/>',
  abaNotas: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  abaRu: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 7h3.5"/>',
  inicio: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
  horarios: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  notas: '<path d="M5 4.5h10.5L19 8v11.5H5z"/><path d="M8.5 11h7M8.5 14.5h7M8.5 7.5h4"/>',
  relatorios: '<path d="M7 3.5h7l4.5 4.5v12.5H7z"/><path d="M14 3.5V8h4.5"/><path d="M9.5 13h6M9.5 16.5h4"/>',
  ru: '<path d="M7 3.5v7a2 2 0 0 0 2 2v8"/><path d="M5 3.5v5M9 3.5v5"/><path d="M16.5 20.5v-17c-2 1-3 3.5-3 6.5 0 2 1 3 3 3"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  sino: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="14" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="14" width="6" height="6" rx="1.2"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19.5h1.5M19.5 14h.5"/>',
  carteira: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.2"/><circle cx="8.5" cy="11" r="1.8"/><path d="M6 15.5c.5-1.3 1.4-2 2.5-2s2 .7 2.5 2M13.5 10h4M13.5 13.5h3"/>',
  imagem: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 16.5"/>',
  subir: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  descer: '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>',
  menos: '<path d="M5 12h14"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  fechar: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  seta: '<path d="M9.5 6l6 6-6 6"/>',
  voltar: '<path d="M14.5 6l-6 6 6 6"/>',
  calendario: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  olho: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  baixar: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  compartilhar: '<path d="M12 15V4M8 7.5 12 4l4 3.5"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16"/>',
  sair: '<path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7"/><path d="M11 12h9.5M17 8.5l3.5 3.5-3.5 3.5"/>',
  engrenagem: '<path d="M10.16 5.35L10.44 2.93L13.56 2.93L13.84 5.35L15.4 6L17.31 4.49L19.51 6.69L18 8.6L18.65 10.16L21.07 10.44L21.07 13.56L18.65 13.84L18 15.4L19.51 17.31L17.31 19.51L15.4 18L13.84 18.65L13.56 21.07L10.44 21.07L10.16 18.65L8.6 18L6.69 19.51L4.49 17.31L6 15.4L5.35 13.84L2.93 13.56L2.93 10.44L5.35 10.16L6 8.6L4.49 6.69L6.69 4.49L8.6 6z"/><circle cx="12" cy="12" r="2.9"/>',
  camera: '<rect x="3.5" y="6.5" width="17" height="13" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6.5 10.5 4h3L15 6.5"/>',
  historico: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5v3.5h3.5"/><path d="M12 8v4.5l3 1.5"/>',
  livro: '<path d="M4.5 5.5c2.5-1 5-1 7.5.5v14c-2.5-1.5-5-1.5-7.5-.5zM19.5 5.5c-2.5-1-5-1-7.5.5v14c2.5-1.5 5-1.5 7.5-.5z"/>',
  megafone: '<path d="M4 10v4h3l7 4.5v-13L7 10z"/><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  grupo: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3.5 19c.5-3 2.8-4.5 5.5-4.5s5 1.5 5.5 4.5M15 15c2.5 0 4.5 1 5 3.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alerta: '<path d="M12 4 3 19.5h18z"/><path d="M12 10v4M12 17v.5"/>',
  atualizar: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 4.5V8h-3.5"/>',
  escola: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.5c3 2.5 8 2.5 11 0v-4.5M21.5 9.5v5"/>',
  quadro: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8 20.5l4-4 4 4M7.5 9h6M7.5 12h4"/>',
  semConexao: '<path d="M4 4l16 16"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.4M19 13a10 10 0 0 0-2.5-1.8M2 9.5a14 14 0 0 1 4.5-2.8M22 9.5A14 14 0 0 0 11 6"/><circle cx="12" cy="19.5" r=".5"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  celular: '<rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M10.5 18h3"/>',
  dinheiro: '<rect x="3" y="6.5" width="18" height="11" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v.5M17.5 14v.5"/>',
  pessoa: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5"/>',
  abrir: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13"/><path d="M17.5 13.5v5A1.5 1.5 0 0 1 16 20H6a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 6 7h5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.5"/>',
  lampada: '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2v1h5v-1c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3.5z"/>',
  envelope: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
};

export function icone(nome, rotulo) {
  const aria = rotulo ? `role="img" aria-label="${rotulo}"` : 'aria-hidden="true"';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ${aria}>${P[nome] ?? ''}</svg>`;
}

/**
 * Carteirinha desenhada (faixa, foto e linhas de texto), nas cores do perfil: o lugar da miniatura quando a carteira
 * é um PDF. A foto é um avatar genérico com o perfil de uma capivara.
 */
export const carteirinha = () =>
  '<svg class="carteirinha" viewBox="0 0 64 44" aria-hidden="true"><rect class="cor-base" width="64" height="44"/><rect class="cor-faixa" y="7" width="64" height="4"/><rect class="cor-claro" x="7" y="15.5" width="18" height="22" rx="3"/><path class="cor-base capivara" d="M7 38v-4c0-4.5 1-8.2 2.9-11-.6-1.6 0-3.1 1.3-3.1 1 0 1.6.7 1.7 1.5 2.2-.4 4.5-.3 6.6.2 2.4.6 3.8 1.8 3.8 3.9v2.7c0 2.1-1.3 3.2-3.4 3.2-.9 0-1.7 0-2.4.2 2.8 1 4.6 3.2 5.1 6.4z"/><circle class="cor-claro" cx="15.3" cy="24.2" r=".85"/><rect class="cor-claro" x="21.05" y="24.35" width=".9" height="1.8" rx=".45"/><path class="cor-linha" d="M31.5 20.5h24M31.5 27.5h18M31.5 34.5h10"/></svg>';
