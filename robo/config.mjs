import path from 'path';
import { fileURLToPath } from 'url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_DADOS = path.join(RAIZ, 'dados');
export const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export const VIAGEM = { checkin: '2027-02-05', checkout: '2027-02-12', noites: 7, adultos: 6, quartos: 3 };

// Centro aproximado de cada praia, usado para o zoom do mapa e para decidir a cidade de cada imovel.
export const CIDADES = [
  { id: 'ubatuba', nome: 'Ubatuba', airbnb: 'Ubatuba--SP', lat: -23.4400, lng: -45.0900, zoom: 11.2 },
  { id: 'caragua', nome: 'Caraguatatuba', airbnb: 'Caraguatatuba--SP', lat: -23.6350, lng: -45.4150, zoom: 12 },
  { id: 'ilhabela', nome: 'Ilhabela', airbnb: 'Ilhabela--SP', lat: -23.7900, lng: -45.3650, zoom: 11.6 },
  { id: 'maresias', nome: 'Maresias', airbnb: 'Maresias--SP', lat: -23.7900, lng: -45.5650, zoom: 12.6 },
  { id: 'juquehy', nome: 'Juquehy', airbnb: 'Juquehy--SP', lat: -23.7700, lng: -45.7350, zoom: 12.6 },
  { id: 'bertioga', nome: 'Bertioga', airbnb: 'Bertioga--SP', lat: -23.8300, lng: -46.0800, zoom: 11.6 },
  { id: 'guaruja', nome: 'Guarujá', airbnb: 'Guarujá--SP', lat: -23.9900, lng: -46.2500, zoom: 12.4 },
  { id: 'santos', nome: 'Santos', airbnb: 'Santos--SP', lat: -23.9700, lng: -46.3300, zoom: 12.8 },
  { id: 'praiagrande', nome: 'Praia Grande', airbnb: 'Praia Grande--SP', lat: -24.0200, lng: -46.4800, zoom: 11.8 },
  { id: 'mongagua', nome: 'Mongaguá', airbnb: 'Mongaguá--SP', lat: -24.1000, lng: -46.6300, zoom: 12.4 },
  { id: 'itanhaem', nome: 'Itanhaém', airbnb: 'Itanhaém--SP', lat: -24.1900, lng: -46.8000, zoom: 11.8 },
  { id: 'peruibe', nome: 'Peruíbe', airbnb: 'Peruíbe--SP', lat: -24.3100, lng: -46.9800, zoom: 12.2 },
];
