# Carnaval no litoral

Mapa de aluguéis de temporada no litoral paulista para 05 a 12/02/2027, 6 pessoas, 3 quartos.

- `docs/`: o site (GitHub Pages). `docs/dados/` é gerado pelo robô: `resumo.json` (praias, carnaval, top 5 do dia) e um arquivo por praia.
- `robo/coletar.mjs`: coleta o Airbnb com o Chrome instalado, sem disfarce, por área do mapa e faixas de preço até R$ 10 mil (o Airbnb mostra no máximo 270 por busca). Cidade que falhar usa a última coleta boa.
- `robo/detalhes.mjs`: abre a página dos candidatos ao top e lê as camas de cada quarto e se o anúncio fala em ar em todos os quartos. Guarda em `dados/detalhes.json` por 30 dias.
- `carnaval.json`: nota de agito e passeio de cada praia, resumo da programação e os pontos da festa (para medir a distância).
- `robo/navegador/booking.js` e `robo/navegador/olx.js`: extratores para rodar num navegador normal. Booking e OLX bloqueiam navegador automatizado, então esses dois são atualizados à mão (o do Booking rola a busca até o fim e lê as camas de cada quarto).
- `robo/juntar.mjs`: junta os três sites, agrupa o mesmo imóvel (fotos parecidas ou mesmo lugar), guarda o histórico de preços, avalia as camas (2 quartos de casal + 1 quarto para 2) e escolhe o top 5 do dia: nota alta, camas certas, até 3 km do carnaval, preço ajustado pela distância e pelo agito da praia.
- `robo/rodar.sh`: rotina diária (coleta, junta, publica). Agendada pelo timer `carnaval-litoral.timer` do systemd do usuário, às 7h.
- `curadoria.json`: notas escritas à mão sobre os imóveis conferidos.

Comandos úteis:

```bash
systemctl --user list-timers carnaval-litoral.timer   # próxima execução
systemctl --user start carnaval-litoral.service       # rodar agora
tail -50 dados/rotina.log                             # o que aconteceu
systemctl --user disable --now carnaval-litoral.timer # desligar
```
