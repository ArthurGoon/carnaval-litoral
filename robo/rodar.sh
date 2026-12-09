#!/bin/bash
# Rotina diaria: coleta o Airbnb, junta com Booking e OLX e publica no GitHub Pages.
set -u
cd "$(dirname "$0")/.."
export PATH="/home/arthur/.nvm/versions/node/v24.21.0/bin:$PATH"
# depois do check-in nao faz mais sentido atualizar
if [ "$(date +%Y%m%d)" -gt 20270205 ]; then echo "viagem ja comecou, nada a fazer"; exit 0; fi
echo "=== $(date '+%d/%m/%Y %H:%M') ===" >> dados/rotina.log
node robo/coletar.mjs >> dados/rotina.log 2>&1
# bares, praias e linha da costa (so baixa de novo a cada 14 dias)
node robo/osm.mjs >> dados/rotina.log 2>&1
node robo/juntar.mjs >> dados/rotina.log 2>&1 || { echo "falhou ao juntar" >> dados/rotina.log; exit 1; }
# le as camas de cada quarto dos candidatos novos ao top e junta de novo
node robo/detalhes.mjs --max 400 --minutos 30 >> dados/rotina.log 2>&1
node robo/juntar.mjs >> dados/rotina.log 2>&1 || { echo "falhou ao juntar" >> dados/rotina.log; exit 1; }
git add -A docs
git commit -q -m "Precos de $(date +%d/%m)" || exit 0
git push -q >> dados/rotina.log 2>&1 || echo "falhou ao enviar ao GitHub" >> dados/rotina.log
