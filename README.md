# Carnaval no litoral

Mapa de aluguéis de temporada no litoral paulista para 05 a 12/02/2027, 6 pessoas, 3 quartos.

- `docs/`: o site (GitHub Pages). `docs/dados/` é gerado pelo robô: `resumo.json` (praias, carnaval, top 5 do dia) e um arquivo por praia.
- `robo/coletar.mjs`: coleta o Airbnb com o Chrome instalado, sem disfarce, por área do mapa e faixas de preço até R$ 10 mil (o Airbnb mostra no máximo 270 por busca). Cidade que falhar usa a última coleta boa.
- `robo/detalhes.mjs`: abre a página dos candidatos ao top e lê as camas de cada quarto e se o anúncio fala em ar em todos os quartos. Guarda em `dados/detalhes.json` por 30 dias.
- `carnaval.json`: nota de agito e passeio de cada praia, resumo da programação e os pontos da festa (para medir a distância).
- `robo/navegador/booking.js` e `robo/navegador/olx.js`: extratores para rodar num navegador normal. Booking e OLX bloqueiam navegador automatizado, então esses dois são atualizados à mão (o do Booking rola a busca até o fim e lê as camas de cada quarto).
- `robo/juntar.mjs`: junta os três sites, agrupa o mesmo imóvel (fotos parecidas ou mesmo lugar) e guarda o histórico de preços. Dá a cada imóvel a **nota da família** (0 a 100): preço 30, noite a pé (bares do OpenStreetMap e distância da festa) 25, praia 15, conforto (camas, ar em todos os quartos, apartamento) 20 e qualidade (nota, preferido, reformado) 10, menos até 2 pontos nas praias que mais chovem. A ordem é por preço: "cumpre tudo" (apartamento, camas, ar confirmado nos quartos, praia até 1 km, noite a pé, nota alta) do mais barato ao mais caro; o que falta confirmar pesa 6% por item e o que falha vai para o fim. Top 5: os 5 mais baratos que cumprem tudo. `docs/versao.txt` faz o celular recarregar quando a página muda. Booking e OLX com mais de 21 dias saem do site.
- `robo/osm.mjs`: baixa do OpenStreetMap os bares, restaurantes, praças, praias e a linha da costa do litoral todo para `dados/osm.json`. Vale por 14 dias; rodar de novo com `--forcar`.
- `robo/clima.mjs`: chuva e temperatura de 01 a 20 de fevereiro (2015 a 2025) de cada praia, pelo Open-Meteo, em `clima.json`. Rodar uma vez por ano.
- `robo/rodar.sh`: rotina diária (coleta, junta, publica). Agendada pelo timer `carnaval-litoral.timer` do systemd do usuário, às 9h. Booking e OLX: tarefa agendada no app Claude a cada 2 dias às 9h30, seguindo `robo/navegador/RECOLETA.md`.
- `curadoria.json`: notas escritas à mão sobre os imóveis conferidos.

Comandos úteis:

```bash
systemctl --user list-timers carnaval-litoral.timer   # próxima execução
systemctl --user start carnaval-litoral.service       # rodar agora
tail -50 dados/rotina.log                             # o que aconteceu
systemctl --user disable --now carnaval-litoral.timer # desligar
```
