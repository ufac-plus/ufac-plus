// Calendário acadêmico da graduação (issue #16), da lista local conferida no PDF oficial.
// Porte de android/lib/screens/calendario.dart: só os semestres que ainda não acabaram.
import { CONFERIDO_CALENDARIO, FONTE_CALENDARIO, periodoCurto, semestreAtual, semestresVisiveis, URL_CALENDARIO } from '../lib/dominio/calendario.js';
import { noNavegador } from '../lib/plataforma.js';
import { botaoRedondo, cabecalho, html, ic, item, montar, notaRodape } from '../ui/componentes.js';

function linhaEtapa(e, hoje) {
  const semAula = e.tipo === 'semAula';
  const passou = e.fim.getTime() < hoje;
  return html`<div class="item etapa-calendario ${semAula ? 'sem-aula' : ''} ${passou ? 'passou' : ''}">
    <span class="icone" aria-hidden="true">${ic(semAula ? 'fechar' : 'calendario')}</span>
    <span class="cresce titulo">${semAula ? `Sem aula · ${e.nome}` : e.nome}</span>
    <span class="data-etapa">${periodoCurto(e)}</span>
  </div>`;
}

export default async function calendario(tela, { voltar, acoes }, agora = new Date()) {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const atual = semestreAtual(agora);
  montar(tela, html`<div class="pilha entra">
    ${cabecalho({ titulo: 'Calendário acadêmico', sub: 'Graduação · Ufac', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
    ${semestresVisiveis(agora).map((s) => html`<section class="cartao lista" aria-label="Semestre ${s.nome}">
      <div class="cabecalho-secao linha"><h2 class="cresce">Semestre ${s.nome}</h2>${s.nome === atual?.nome ? html`<span class="selo verde">Agora</span>` : ''}</div>
      ${s.etapas.map((e) => linhaEtapa(e, hoje))}
    </section>`)}
    ${notaRodape(`Fonte: ${FONTE_CALENDARIO}. Conferido em ${CONFERIDO_CALENDARIO}. Se a Ufac mudar alguma data, vale o calendário oficial.`)}
    <section class="cartao lista">${item({ icone: 'relatorios', titulo: 'Abrir o PDF oficial', sub: `Site da Ufac · abre ${noNavegador()}`, href: URL_CALENDARIO })}</section>
  </div>`);
  acoes.voltar = voltar;
}
