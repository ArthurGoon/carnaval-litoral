# Aluguel de temporada no litoral paulista

Mapa que junta anúncios do Airbnb, do Booking e da OLX para o carnaval, reconhece o mesmo imóvel em sites diferentes e mostra os melhores do dia.

**[Abrir o mapa](https://arthurgoon.github.io/carnaval-litoral/)**

## O que faz

- **Coleta diária.** Uma rotina agendada lê o Airbnb por área do mapa e faixa de preço, porque cada busca mostra no máximo 270 anúncios. Se uma cidade falha, vale a última coleta boa. Booking e OLX são atualizados a cada dois dias.
- **Um imóvel, vários sites.** Fotos parecidas ou o mesmo endereço viram um registro só, com o histórico de preços.
- **Nota de cada imóvel.** Preço (30), vida noturna a pé (25), distância da praia (15), conforto (20) e avaliações (10).
- **Contexto da praia.** Bares, restaurantes e linha da costa vêm do OpenStreetMap. Chuva e temperatura de fevereiro, de 2015 a 2025, vêm do Open-Meteo.

## Ferramentas

Node.js, automação do Chrome, systemd, MapLibre, OpenStreetMap, Open-Meteo e GitHub Pages.

Os scripts ficam em `robo/`, com a explicação de cada etapa em [robo/README.md](robo/README.md). O site fica em `docs/`.
