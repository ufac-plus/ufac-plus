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
2. **Próxima aula** com o horário. (O local digitado pela pessoa chegou a ser feito e foi retirado por decisão de
   Arthur em 09/12/2026: o portal não informa a sala.)
3. **Avisos de livro e atividade**, em pílulas: devolver livro (âmbar) e atividades do Classroom (azul).

## O que muda
1. **Três tamanhos com layout próprio**, em vez de um só que vai escondendo partes, sempre na ordem acima:
   - **Pequeno (2×2):** só a próxima refeição com os alimentos.
   - **Médio (4×2):** a refeição à esquerda e a próxima aula à direita.
   - **Grande (4×4):** data, refeição com o cardápio inteiro, próxima aula e os avisos em
     pílulas. As outras aulas do dia saem do widget.
   - No Android 12 ou mais novo, o sistema escolhe o layout pelo tamanho (`RemoteViews` com mapa de tamanhos).
     No Android 7 a 11, a escolha é feita pela altura, como hoje.
2. **Destaque azul é a refeição** (decisão de Arthur, 09/12/2026): cartão na cor primária com texto branco e
   os alimentos em `onPrimaryMuted`, com o horário numa pílula âmbar. A próxima aula vai para um cartão claro
   (`navAtivoFundo`), com o horário de início no chip âmbar claro (o widget só é redesenhado a cada 30 min).
3. **Avisos em pílulas** com as cores dos tokens (chip âmbar para prazo, azul para atividade).
4. **Prévia na lista de widgets:** `previewLayout` no Android 12 ou mais novo e `previewImage` nos antigos,
   sempre com dados de exemplo (nunca dados reais).
5. **Cantos do sistema** no Android 12 ou mais novo (`system_app_widget_background_radius`).
6. **Professor:** o widget segue a cor do perfil (vermelho), se o professor usar o widget.
7. **Estados vazios** desenhados: "Sem aula hoje", "Abra o app para carregar seus horários".

## Cuidados
- Fonte: o widget usa a fonte do sistema (o Android não deixa usar a Plus Jakarta Sans em todas as versões).
- Testar no claro e no escuro (`values-night`), e nos três tamanhos, num Android antigo e no moto g35.
- Prints só com dados de exemplo.
