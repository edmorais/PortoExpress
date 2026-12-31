import { ITEMS, SHOP_ITEMS, type Item, type ItemId } from './items.ts';
import type { QuarterId } from './quarters.ts';

/** Every quarter has a shop that sends its packages with the player once they have a good name there. What the shops are called is
 *  in src/text. None of them exists. */
export interface Shop {
  id: QuarterId;
  /** It is at the address of this street that is closest to this point. */
  street: string; lat: number; lon: number;
  goods: ItemId[];
}
export const SHOPS: Shop[] = [
  { id: 'ribeira', street: 'Rua de Mouzinho da Silveira', lat: 41.1432, lon: -8.6135, goods: ['guitar'] },
  { id: 'baixa', street: 'Rua de Passos Manuel', lat: 41.1471, lon: -8.6075, goods: ['books', 'papers'] },
  { id: 'cedofeita', street: 'Rua de Miguel Bombarda', lat: 41.1502, lon: -8.6205, goods: ['painting'] },
  { id: 'bonfim', street: 'Rua de Santos Pousada', lat: 41.1530, lon: -8.6000, goods: ['crockery', 'tiles'] },
  { id: 'campanha', street: 'Rua de Justino Teixeira', lat: 41.1525, lon: -8.5860, goods: ['bread', 'cake'] },
  { id: 'paranhos', street: 'Rua de Costa Cabral', lat: 41.1680, lon: -8.5965, goods: ['medicine'] },
  { id: 'ramalde', street: 'Rua de Francos', lat: 41.1660, lon: -8.6350, goods: ['computer', 'washer'] },
  { id: 'lordelo', street: 'Rua do Campo Alegre', lat: 41.1530, lon: -8.6330, goods: ['flowers'] },
  { id: 'foz', street: 'Rua de Diu', lat: 41.1530, lon: -8.6740, goods: ['cake'] },
  { id: 'matosinhos', street: 'Rua França Júnior', lat: 41.1830, lon: -8.6900, goods: ['tins', 'fish'] },
  { id: 'gaia', street: 'Rua do Choupelo', lat: 41.1365, lon: -8.6155, goods: ['port'] },
];
export const goodsOf = (id: QuarterId): Item[] => SHOPS.find((s) => s.id === id)!.goods.map((g) => [...ITEMS, ...SHOP_ITEMS].find((i) => i.id === g)!);
