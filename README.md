# Carnaval no litoral

Mapa de aluguéis de temporada no litoral paulista para 05 a 12/02/2027, 6 pessoas, 3 quartos.

- `docs/`: o site (GitHub Pages). `docs/data.json` é gerado pelo robô.
- `robo/coletar.mjs`: coleta o Airbnb com o Chrome instalado, sem disfarce. Cidade que falhar usa a última coleta boa.
- `robo/navegador/booking.js` e `robo/navegador/olx.js`: extratores para rodar num navegador normal. Booking e OLX bloqueiam navegador automatizado, então esses dois são atualizados à mão.
- `robo/juntar.mjs`: junta os três sites, agrupa o mesmo imóvel (fotos parecidas ou mesmo lugar) e guarda o histórico de preços.
- `robo/rodar.sh`: rotina diária (coleta, junta, publica). Agendada pelo timer `carnaval-litoral.timer` do systemd do usuário, às 7h.
- `curadoria.json`: notas escritas à mão sobre os imóveis conferidos.

Comandos úteis:

```bash
systemctl --user list-timers carnaval-litoral.timer   # próxima execução
systemctl --user start carnaval-litoral.service       # rodar agora
tail -50 dados/rotina.log                             # o que aconteceu
systemctl --user disable --now carnaval-litoral.timer # desligar
```
