import path from 'path';
import { fileURLToPath } from 'url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_DADOS = path.join(RAIZ, 'dados');
export const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export const VIAGEM = { checkin: '2027-02-05', checkout: '2027-02-12', noites: 7, adultos: 6, quartos: 3 };
// acima disso nem coleta (total das 7 noites): o pai ja achou caro acima de R$ 5.500
export const TETO = 10000;

// Centro aproximado de cada praia, usado para o zoom do mapa e para decidir a cidade de cada imovel.
export const CIDADES = [
  { id: 'ubatuba', nome: 'Ubatuba', airbnb: 'Ubatuba--SP', lat: -23.4400, lng: -45.0900, zoom: 11.2 , caixa: [-23.6, -45.25, -23.33, -44.83] },
  { id: 'caragua', nome: 'Caraguatatuba', airbnb: 'Caraguatatuba--SP', lat: -23.6350, lng: -45.4150, zoom: 12 , caixa: [-23.7, -45.47, -23.58, -45.24] },
  { id: 'ilhabela', nome: 'Ilhabela', airbnb: 'Ilhabela--SP', lat: -23.7900, lng: -45.3650, zoom: 11.6 , caixa: [-23.98, -45.42, -23.72, -45.2] },
  { id: 'maresias', nome: 'Maresias', airbnb: 'Maresias--SP', lat: -23.7900, lng: -45.5650, zoom: 12.6 , caixa: [-23.84, -45.66, -23.75, -45.45] },
  { id: 'juquehy', nome: 'Juquehy', airbnb: 'Juquehy--SP', lat: -23.7700, lng: -45.7350, zoom: 12.6 , caixa: [-23.8, -45.86, -23.74, -45.66] },
  { id: 'bertioga', nome: 'Bertioga', airbnb: 'Bertioga--SP', lat: -23.8300, lng: -46.0800, zoom: 11.6 , caixa: [-23.88, -46.2, -23.74, -45.86] },
  { id: 'guaruja', nome: 'Guarujá', airbnb: 'Guarujá--SP', lat: -23.9900, lng: -46.2500, zoom: 12.4 , caixa: [-24.06, -46.33, -23.9, -46.12] },
  { id: 'santos', nome: 'Santos', airbnb: 'Santos--SP', lat: -23.9700, lng: -46.3300, zoom: 12.8 , caixa: [-24.0, -46.42, -23.92, -46.3] },
  { id: 'praiagrande', nome: 'Praia Grande', airbnb: 'Praia Grande--SP', lat: -24.0200, lng: -46.4800, zoom: 11.8 , caixa: [-24.1, -46.56, -23.98, -46.38] },
  { id: 'mongagua', nome: 'Mongaguá', airbnb: 'Mongaguá--SP', lat: -24.1000, lng: -46.6300, zoom: 12.4 , caixa: [-24.16, -46.72, -24.06, -46.56] },
  { id: 'itanhaem', nome: 'Itanhaém', airbnb: 'Itanhaém--SP', lat: -24.1900, lng: -46.8000, zoom: 11.8 , caixa: [-24.27, -46.9, -24.13, -46.72] },
  { id: 'peruibe', nome: 'Peruíbe', airbnb: 'Peruíbe--SP', lat: -24.3100, lng: -46.9800, zoom: 12.2 , caixa: [-24.38, -47.06, -24.23, -46.9] },
];
