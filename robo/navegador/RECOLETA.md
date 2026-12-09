# Recoleta do Booking e da OLX (a cada 2 dias)

Booking e OLX bloqueiam navegador automatizado, então a coleta é feita no **navegador embutido do Claude**
(ferramentas `mcp__Claude_Browser__*`), como uma pessoa navegando: abrir a busca, deixar a página carregar e ler o
que ela mostra. **Não driblar bloqueio**: se aparecer CAPTCHA, verificação de robô ou tela de login, pular aquele
site, seguir com o outro e avisar no resumo final. Não fazer login, não aceitar nada além do mínimo do banner de
cookies (recusar os não essenciais). Não guardar nome de vendedor da OLX.

Pasta do projeto: `/home/arthur/carnaval-litoral`. Datas da viagem: 05/02/2027 a 12/02/2027, 6 adultos.

## 1. Ligar o receptor

```bash
cd /home/arthur/carnaval-litoral && python3 robo/navegador/recoleta.py iniciar
```

Ele grava em `dados/<data de hoje>/booking.json` e `olx.json` o que a aba mandar para `http://127.0.0.1:8765`.

## 2. Booking

Para cada praia abaixo, abrir a busca (a primeira com `preview_start` e `url`, que abre uma aba nova; as seguintes com `navigate` nessa aba), trocando `SS` pelo termo da tabela:

```
https://www.booking.com/searchresults.pt-br.html?ss=SS&checkin=2027-02-05&checkout=2027-02-12&group_adults=6&no_rooms=1&group_children=0&nflt=entire_place_bedroom_count%3D3%3Bprivacy_type%3D3%3Broomfacility%3D11
```

| cidade (id) | SS |
|---|---|
| ubatuba | Ubatuba |
| caragua | Caraguatatuba |
| ilhabela | Ilhabela |
| maresias | Maresias |
| juquehy | Juquehy |
| bertioga | Bertioga |
| guaruja | Guaruj%C3%A1 |
| santos | Santos |
| praiagrande | Praia+Grande%2C+S%C3%A3o+Paulo |
| mongagua | Mongagu%C3%A1 |
| itanhaem | Itanha%C3%A9m |
| peruibe | Peru%C3%ADbe |

Na **primeira** página do Booking, instalar o extrator: rodar no terminal
`python3 robo/navegador/recoleta.py js booking` e passar a linha impressa, inteira, ao `javascript_tool` da aba.
Ela também apaga o que sobrou da recoleta anterior (só fazer isso uma vez por recoleta).

Em cada praia, depois de abrir a busca, rodar no `javascript_tool` (trocando `ID` pelo id da tabela). Leva até
1 minuto nas praias grandes; se a ferramenta der tempo esgotado, esperar 30 s e conferir com
`Object.keys(JSON.parse(localStorage.v2_bk||'{}')).length` quantos já estão guardados:

```js
JSON.stringify(await new Function('CIDADE', localStorage.getItem('v2_src'))('ID'))
```

Ao fim das 12 praias, mandar tudo ao receptor:

```js
const s = JSON.stringify(Object.values(JSON.parse(localStorage.v2_bk))); location.href = 'http://127.0.0.1:8765/#' + encodeURIComponent('booking|' + s); s.length
```

A aba vai para uma página que diz `saved ... ok`. Conferir com `python3 robo/navegador/recoleta.py conferir`
(o normal é de 500 a 900 imóveis; menos de 100 indica bloqueio ou erro).

## 3. OLX

Abrir `https://www.olx.com.br/imoveis/temporada/estado-sp/SLUG?ros=3` para cada SLUG:
`ubatuba, caraguatatuba, ilhabela, sao-sebastiao, bertioga, guaruja, santos, praia-grande, mongagua, itanhaem, peruibe`.

Na primeira página da OLX, instalar o extrator com a linha de `python3 robo/navegador/recoleta.py js olx`.
Em cada página rodar (trocando `N` pelo número da página, 1 na primeira):

```js
JSON.stringify(await new Function('PG', localStorage.getItem('v2_src'))(N))
```

Se a página veio com 50 anúncios, abrir a página seguinte do mesmo SLUG (`...?ros=3&o=2`, `o=3`, até 4
páginas) e repetir com o número dela. Ao fim, mandar ao receptor:

```js
const s = JSON.stringify(Object.values(JSON.parse(localStorage.v2_olx))); location.href = 'http://127.0.0.1:8765/#' + encodeURIComponent('olx|' + s); s.length
```

## 4. Juntar e publicar

```bash
cd /home/arthur/carnaval-litoral && python3 robo/navegador/recoleta.py terminar
```

Ele espera a rotina diária das 9h acabar (se ainda estiver rodando), junta os três sites e publica no GitHub
Pages. Se um site falhou hoje, o site usa a coleta anterior dele (que vale até 21 dias).

## 5. Resumo

Responder em português, em 3 a 5 linhas: quantos imóveis vieram do Booking e da OLX, se algo bloqueou, e se
publicou. Sem travessões.
