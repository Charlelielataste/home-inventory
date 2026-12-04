import type { SQLiteDatabase } from 'expo-sqlite';

import { addToToday } from '@/lib/dates';

import { addStock, createFurniture, createItem, createRoom, type ItemInput, type Restock } from './queries';

/**
 * Demo data, development builds only (Réglages, `__DEV__`): fills the Péremption and
 * Courses tabs (expired, expiring soon, long frozen, low stock, out of stock), and every case
 * of one card per expiry date: a product with several cards (one expired, one fine), cards
 * without a date next to dated ones (« Dates manquantes »), low stock counted on all the cards
 * of a product, an item added straight to the shopping list.
 * Added next to the current data, nothing is deleted.
 */

/** Date in `days` days (negative = in the past), ISO. */
const inDays = (days: number) => addToToday({ days });

type Demo = Partial<ItemInput> & Pick<ItemInput, 'name' | 'quantity'>;

const item = (furnitureId: number, demo: Demo): ItemInput => ({
  furniture_id: furnitureId,
  icon: null,
  size: null,
  size_unit: null,
  amount: null,
  category: 'Alimentaire',
  subcategory: null,
  min_quantity: null,
  expires_at: null,
  frozen_at: null,
  servings: null,
  barcode: null,
  notes: null,
  ...demo,
});

export async function seedDemoData(db: SQLiteDatabase) {
  // No outer transaction: each item write runs its own (see `serialized()` in queries.ts)
  const kitchen = await createRoom(db, 'Cuisine (démo)');
  const fridge = await createFurniture(db, kitchen, 'Frigo');
  const freezer = await createFurniture(db, kitchen, 'Congélateur');
  const cupboard = await createFurniture(db, kitchen, 'Placard');
  const bathroom = await createRoom(db, 'Salle de bain (démo)');
  const cabinet = await createFurniture(db, bathroom, 'Armoire à pharmacie');
  const garage = await createRoom(db, 'Garage (démo)');
  const shelf = await createFurniture(db, garage, 'Étagère');

  const items: ItemInput[] = [
    // Expired
    item(fridge, {
      name: 'Yaourts nature',
      quantity: 4,
      size: 125,
      size_unit: 'g',
      subcategory: 'Crèmerie',
      expires_at: inDays(-2),
    }),
    item(fridge, { name: 'Jambon', quantity: 1, subcategory: 'Viande', expires_at: inDays(-1) }),
    item(cabinet, {
      name: 'Sirop pour la toux',
      quantity: 1,
      size: 200,
      size_unit: 'ml',
      amount: 80,
      category: 'Pharmacie',
      expires_at: inDays(-30),
    }),
    // Expiring soon
    item(fridge, {
      name: 'Lait demi-écrémé',
      quantity: 2,
      size: 1,
      size_unit: 'l',
      amount: 1.5,
      category: 'Boissons',
      subcategory: 'Lait',
      min_quantity: 2,
      expires_at: inDays(0),
    }),
    item(fridge, {
      name: 'Poulet',
      quantity: 2,
      size: 500,
      size_unit: 'g',
      subcategory: 'Viande',
      expires_at: inDays(1),
      servings: 2,
    }),
    item(fridge, {
      name: 'Fromage râpé',
      quantity: 1,
      size: 200,
      size_unit: 'g',
      amount: 120,
      subcategory: 'Crèmerie',
      expires_at: inDays(3),
    }),
    // Fine for now
    item(cupboard, {
      name: 'Pâtes',
      quantity: 3,
      size: 500,
      size_unit: 'g',
      subcategory: 'Épicerie sèche',
      min_quantity: 1,
      expires_at: inDays(200),
    }),
    // Frozen for 4 months (default reminder: 3), and one frozen recently
    item(freezer, {
      name: 'Steaks hachés',
      quantity: 4,
      size: 100,
      size_unit: 'g',
      subcategory: 'Viande',
      expires_at: inDays(-90),
      frozen_at: addToToday({ months: -4 }),
    }),
    item(freezer, {
      name: 'Soupe maison',
      quantity: 2,
      size: 500,
      size_unit: 'ml',
      subcategory: 'Traiteur',
      frozen_at: inDays(-10),
    }),
    // Low stock / out of stock (Courses)
    item(cupboard, {
      name: 'Riz',
      quantity: 1,
      size: 1,
      size_unit: 'kg',
      amount: 0.3,
      subcategory: 'Épicerie sèche',
      min_quantity: 1,
    }),
    item(cupboard, {
      name: 'Café moulu',
      quantity: 0,
      size: 250,
      size_unit: 'g',
      amount: 0,
      category: 'Boissons',
      subcategory: 'Café & thé',
      min_quantity: 1,
    }),
    // More than 8 items in the Placard: shows its filter field
    item(cupboard, { name: 'Farine', quantity: 1, size: 1, size_unit: 'kg', subcategory: 'Épicerie sèche' }),
    item(cupboard, { name: 'Sucre en poudre', quantity: 1, size: 1, size_unit: 'kg', subcategory: 'Épicerie sèche' }),
    item(cupboard, { name: 'Lentilles', quantity: 2, size: 500, size_unit: 'g', subcategory: 'Épicerie sèche' }),
    item(cupboard, { name: 'Thon en boîte', quantity: 3, size: 140, size_unit: 'g', subcategory: 'Conserves' }),
    item(cupboard, { name: 'Tomates pelées', quantity: 2, size: 400, size_unit: 'g', subcategory: 'Conserves' }),
    item(cupboard, {
      name: 'Huile d’olive',
      quantity: 1,
      size: 1,
      size_unit: 'l',
      amount: 0.6,
      subcategory: 'Condiments & épices',
    }),
    item(cupboard, { name: 'Céréales', quantity: 1, size: 375, size_unit: 'g', subcategory: 'Petit-déjeuner' }),
    item(cabinet, { name: 'Dentifrice', quantity: 1, category: 'Hygiène', min_quantity: 2 }),
    item(shelf, { name: 'Piles AA', quantity: 2, category: 'Électronique', min_quantity: 4 }),
    item(shelf, {
      name: 'Liquide vaisselle',
      quantity: 0,
      size: 500,
      size_unit: 'ml',
      amount: 0,
      category: 'Entretien',
      min_quantity: 1,
    }),
  ];
  for (const i of items) await createItem(db, i);

  // One product, several cards (one per expiry date), created like the app does: a new card,
  // then more bought with other dates (`addStock`, as Courses and the quick scan)
  const product = async (first: ItemInput, more: Restock[]) => {
    await addStock(db, await createItem(db, first), more);
  };

  // Two dates side by side, both fine
  await product(
    item(fridge, { name: 'Yaourts aux fruits', quantity: 2, subcategory: 'Crèmerie', expires_at: inDays(10) }),
    [{ quantity: 1, expires_at: inDays(20) }],
  );
  // One card expired, one expiring soon, one fine: in Péremption apart, together in the furniture
  await product(
    item(fridge, {
      name: 'Saucisses',
      quantity: 1,
      size: 400,
      size_unit: 'g',
      subcategory: 'Viande',
      expires_at: inDays(-1),
    }),
    [
      { quantity: 2, expires_at: inDays(2) },
      { quantity: 1, expires_at: inDays(30) },
    ],
  );
  // Low stock on the whole product: 3 + 2 eggs for a minimum of 6 → one line in Courses (5 in
  // stock); « Ajouter » asks the dates (something that expires)
  await product(
    item(fridge, { name: 'Œufs', quantity: 3, subcategory: 'Crèmerie', min_quantity: 6, expires_at: inDays(6) }),
    [{ quantity: 2, expires_at: inDays(15) }],
  );
  // Dates manquantes: a dated card next to one without a date (home banner → /undated)
  await product(
    item(fridge, {
      name: 'Beurre',
      quantity: 1,
      size: 250,
      size_unit: 'g',
      amount: 100,
      subcategory: 'Crèmerie',
      expires_at: inDays(12),
    }),
    [{ quantity: 2, expires_at: null }],
  );
  await product(
    item(cabinet, {
      name: 'Paracétamol',
      quantity: 1,
      category: 'Pharmacie',
      expires_at: inDays(400),
    }),
    [{ quantity: 1, expires_at: null }],
  );
  // Not « Dates manquantes »: frozen cards (the date no longer counts), one without a date
  await createItem(
    db,
    item(freezer, { name: 'Pain de mie', quantity: 1, subcategory: 'Boulangerie', frozen_at: inDays(-20) }),
  );
  await createItem(
    db,
    item(freezer, {
      name: 'Pain de mie',
      quantity: 1,
      subcategory: 'Boulangerie',
      frozen_at: inDays(-5),
      expires_at: inDays(60),
    }),
  );
  // Added from Courses (+): 0 in stock, minimum 0, nothing that expires asked
  await createItem(
    db,
    item(cabinet, {
      name: 'Coton-tiges',
      quantity: 0,
      category: 'Hygiène',
      min_quantity: 0,
    }),
  );
}
