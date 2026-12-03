#!/bin/sh
# Mostra o resumo das métricas anônimas (issue #25). Uso: sh scripts/ver-metricas.sh [dias]  (padrão 30)
# No navegador, mais fácil: https://ufac-plus-ios.ufacplus.workers.dev/metricas/painel
# A senha vem do .dev.vars (fora do git), linha METRICAS_SENHA="...". É a mesma do segredo do Worker.
cd "$(dirname "$0")/.." || exit 1
SENHA=$(sed -n 's/^METRICAS_SENHA="\(.*\)"$/\1/p' .dev.vars 2>/dev/null)
[ -z "$SENHA" ] && { echo 'Sem METRICAS_SENHA no .dev.vars desta pasta.'; exit 1; }
curl -s -H "Authorization: Bearer $SENHA" "https://ufac-plus-ios.ufacplus.workers.dev/metricas/resumo?dias=${1:-30}" | python3 -m json.tool
