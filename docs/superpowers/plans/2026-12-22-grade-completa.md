# Grade completa: plano

**Goal:** implementar `docs/superpowers/specs/2026-12-22-grade-completa-design.md`.
**Architecture:** regras puras em `lib/dominio/`, testadas sem DOM; `telas/horarios.js` só desenha. Execução nativa, com revisão da branch no fim.
**Tech Stack:** JS com Vite, Vitest e Playwright (WebKit).

## Global Constraints
- Nenhum pedido novo à Ufac. Cores só por tokens. Toque de 44 px ou mais. Textos em português.

## Review Focus
- Turma que já acabou ou ainda não começou na grade.
- A mesma disciplina em dois blocos no dia: faltas uma vez só.
- Notas nunca lidas, ou disciplina sem faltas lançadas.
- Acima do limite de faltas; carga horária desconhecida (estimativa).
- Recesso: a grade não pode ficar vazia.

## Tasks
- [x] 1. `calendario.js`: `pausaDeAulas(agora, dias = 7)` → `{ nome, inicio, volta } | null`; `avisoCalendario` com prioridade para a pausa. Teste: `calendario.test.js`.
- [x] 2. `icones.js`: engrenagem com dentes e `carteirinha()`; usar em `inicio.js` e `carteira.js`. Teste: `carteira.test.js`.
- [x] 3. `gradeCompleta.js`: `gradeDaSemana(aulas, agora)`, `faltasDaDisciplina(notas, anotacoes, disciplina)`, `textoDasFaltas(situacao)`. Teste: `grade_completa.test.js`.
- [x] 4. `horarios.js` e `app.css`: botão, folha e faltas no cartão Agora, na linha do tempo e no detalhe. Teste: e2e.
- [x] 5. Versão 1.19, README e `docs/decisoes.md`; suíte completa; revisão.
