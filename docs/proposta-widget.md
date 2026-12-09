# Proposta: novo visual do widget "MaisUfac hoje" (Android)

Na fila desde 09/12/2026, depois da versão de estabilidade (0.1.22). Só visual: os dados são os mesmos de hoje
(`lib/data/widget_horarios.dart`), sem rede, sem matrícula, sem QR e sem saldo (regra 6).

## Como está hoje
- Um layout só (`res/layout/widget_horarios.xml`), de 4×4. Em tamanhos menores, as partes vão sendo escondidas
  pela altura (`WidgetHorarios.kt`).
- O resto do dia é um texto corrido de até 3 linhas. Os avisos são linhas soltas.
- Não há prévia na lista de widgets do Android: aparece só o ícone.
- Cantos fixos, que não seguem o arredondamento do sistema no Android 12 ou mais novo.

## Prioridades (decididas por Arthur em 09/12/2026), de cima para baixo
1. **Próxima refeição com o cardápio inteiro:** "Almoço · 11h às 14h" e os alimentos em lista, separados pelas
   vírgulas da frase do eTICKET, sem dizer o tipo de cada item. Sem cardápio publicado: "O cardápio do almoço
   ainda não saiu". Cardápio lido em outro dia nunca aparece como de hoje.
2. **Próxima aula com o local:** o portal nunca informa a sala (o campo existe, mas vem vazio; ver
   `docs/reconhecimento.md`). Por isso o local é **digitado pela pessoa** em Horários, uma vez por disciplina,
   e guardado só no celular. Sem local digitado, a linha mostra só o horário.
3. **Avisos de livro e atividade**, em pílulas: devolver livro (âmbar) e atividades do Classroom (azul).

## O que muda
1. **Três tamanhos com layout próprio**, em vez de um só que vai escondendo partes, sempre na ordem acima:
   - **Pequeno (2×2):** só a próxima refeição com os alimentos.
   - **Médio (4×2):** a refeição à esquerda e a próxima aula com o local à direita.
   - **Grande (4×4):** data, refeição com o cardápio inteiro, próxima aula com o local e os avisos em
     pílulas. As outras aulas do dia saem do widget.
   - No Android 12 ou mais novo, o sistema escolhe o layout pelo tamanho (`RemoteViews` com mapa de tamanhos).
     No Android 7 a 11, a escolha é feita pela altura, como hoje.
2. **Local da aula:** campo novo em Horários ("Onde é a aula?"), por disciplina, guardado no SQLite do celular.
3. **Destaque azul é a refeição** (decisão de Arthur, 09/12/2026): cartão na cor primária com texto branco e
   os alimentos em `onPrimaryMuted`, com o horário numa pílula âmbar. A próxima aula vai para um cartão claro
   (`navAtivoFundo`), com "em X min" no chip âmbar claro.
4. **Avisos em pílulas** com as cores dos tokens (chip âmbar para prazo, azul para atividade).
5. **Prévia na lista de widgets:** `previewLayout` no Android 12 ou mais novo e `previewImage` nos antigos,
   sempre com dados de exemplo (nunca dados reais).
6. **Cantos do sistema** no Android 12 ou mais novo (`system_app_widget_background_radius`).
7. **Professor:** o widget segue a cor do perfil (vermelho), se o professor usar o widget.
8. **Estados vazios** desenhados: "Sem aula hoje", "Abra o app para carregar seus horários".

## Cuidados
- Fonte: o widget usa a fonte do sistema (o Android não deixa usar a Plus Jakarta Sans em todas as versões).
- Testar no claro e no escuro (`values-night`), e nos três tamanhos, num Android antigo e no moto g35.
- Prints só com dados de exemplo.
