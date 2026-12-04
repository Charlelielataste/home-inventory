import type { SQLiteDatabase } from 'expo-sqlite';

import { todayIso, addToToday, expiryWarningDays, freezerWarningMonths } from '@/lib/dates';
import { addToTotal, type MeasureUnit, quantityForTotal, totalForQuantity } from '@/lib/units';

// ---------- Types ----------

/** `icon`: custom icon key ("Personnalisé"), null = derived from the name. See `roomIconOf()`. */
export type Room = { id: number; name: string; icon: string | null; position: number };
export type RoomWithCounts = Room & { furniture_count: number; item_count: number };

export type Furniture = { id: number; room_id: number; name: string; icon: string | null; position: number };
export type FurnitureWithCount = Furniture & { item_count: number };
export type FurnitureWithRoom = Furniture & { room_name: string };

export type Item = {
  id: number;
  furniture_id: number;
  name: string;
  /** Custom icon key, null = derived from the category (see `itemIcon()`) */
  icon: string | null;
  /** Stock: number of items (whole number) */
  quantity: number;
  /** Optional size of ONE item (500 g); both null without size */
  size: number | null;
  size_unit: MeasureUnit | null;
  /** What is left in all (unit of the size), changed apart: use `totalOf()`. NULL = all full. */
  amount: number | null;
  category: string | null;
  subcategory: string | null;
  /** In items, like `quantity` */
  min_quantity: number | null;
  /** One date for the whole card: bought another day, the product gets another card */
  expires_at: string | null;
  frozen_at: string | null;
  frozen_snoozed_until: string | null;
  /** Servings of ONE item (a 1 kg chicken → 4), null = not given */
  servings: number | null;
  barcode: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  /**
   * Its product (same name and size in the same furniture, one card per expiry date), from
   * the item lists: items of all its cards, its stock minimum, its number of cards.
   */
  product_quantity?: number;
  product_min?: number | null;
  product_cards?: number;
  /** Shopping list (one row per product): ids of all its cards, comma-separated */
  product_ids?: string;
};
export type ItemWithLocation = Item & { furniture_name: string; room_id: number; room_name: string };

export type ItemInput = {
  furniture_id: number;
  name: string;
  icon: string | null;
  quantity: number;
  size: number | null;
  size_unit: MeasureUnit | null;
  amount: number | null;
  category: string | null;
  subcategory: string | null;
  min_quantity: number | null;
  expires_at: string | null;
  frozen_at: string | null;
  servings: number | null;
  barcode: string | null;
  notes: string | null;
};

export type KnownProduct = {
  name: string;
  size: number | null;
  size_unit: MeasureUnit | null;
  category: string | null;
  subcategory: string | null;
  barcode: string | null;
  icon: string | null;
  /** Items in one scanned pack (6 × 33 cl → 6), null = 1 */
  pack_quantity: number | null;
  use_count: number;
};

// ---------- Rooms ----------

export function listRooms(db: SQLiteDatabase) {
  return db.getAllAsync<RoomWithCounts>(`
    SELECT r.*,
      (SELECT COUNT(*) FROM furniture f WHERE f.room_id = r.id) AS furniture_count,
      (SELECT COUNT(*) FROM items i JOIN furniture f ON f.id = i.furniture_id WHERE f.room_id = r.id) AS item_count
    FROM rooms r
    ORDER BY r.position, r.id
  `);
}

export async function createRoom(db: SQLiteDatabase, name: string, icon: string | null = null) {
  const res = await db.runAsync(
    'INSERT INTO rooms (name, icon, position) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM rooms))',
    name,
    icon,
  );
  return res.lastInsertRowId;
}

/** Name + custom icon (null = back to the icon derived from the name). */
export function updateRoom(db: SQLiteDatabase, id: number, name: string, icon: string | null) {
  return db.runAsync('UPDATE rooms SET name = ?, icon = ? WHERE id = ?', name, icon, id);
}

export function deleteRoom(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM rooms WHERE id = ?', id);
}

// ---------- Furniture ----------

/** Every piece of furniture of the house with its item count (home screen sections). */
export function listFurnitureWithCounts(db: SQLiteDatabase) {
  return db.getAllAsync<FurnitureWithCount>(
    `SELECT f.*, (SELECT COUNT(*) FROM items i WHERE i.furniture_id = f.id) AS item_count
     FROM furniture f ORDER BY f.position, f.id`,
  );
}

export function listAllFurniture(db: SQLiteDatabase) {
  return db.getAllAsync<FurnitureWithRoom>(
    `SELECT f.*, r.name AS room_name FROM furniture f
     JOIN rooms r ON r.id = f.room_id
     ORDER BY r.position, r.id, f.position, f.id`,
  );
}

export function getFurniture(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<FurnitureWithRoom>(
    `SELECT f.*, r.name AS room_name FROM furniture f JOIN rooms r ON r.id = f.room_id WHERE f.id = ?`,
    id,
  );
}

export async function createFurniture(db: SQLiteDatabase, roomId: number, name: string, icon: string | null = null) {
  const res = await db.runAsync(
    `INSERT INTO furniture (room_id, name, icon, position)
     VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM furniture WHERE room_id = ?))`,
    roomId,
    name,
    icon,
    roomId,
  );
  return res.lastInsertRowId;
}

/** Name + custom icon (null = back to the icon derived from the name). */
export function updateFurniture(db: SQLiteDatabase, id: number, name: string, icon: string | null) {
  return db.runAsync('UPDATE furniture SET name = ?, icon = ? WHERE id = ?', name, icon, id);
}

export function moveFurniture(db: SQLiteDatabase, id: number, roomId: number) {
  return db.runAsync('UPDATE furniture SET room_id = ? WHERE id = ?', roomId, id);
}

export function deleteFurniture(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM furniture WHERE id = ?', id);
}

// ---------- Items ----------

/**
 * Same product as the item `i`: same furniture, same name (case-insensitive), same size.
 * One card per expiry date (bought twice: two cards); they share the stock minimum, and low
 * stock / the shopping list count their items together.
 */
const sameProduct = (p: string) =>
  `${p}.furniture_id = i.furniture_id AND ${p}.name = i.name COLLATE NOCASE AND ${p}.size IS i.size AND ${p}.size_unit IS i.size_unit`;

/** Product columns of an item row `i` (see `Item.product_*`) */
const PRODUCT_COLUMNS = `
  (SELECT SUM(p.quantity) FROM items p WHERE ${sameProduct('p')}) AS product_quantity,
  (SELECT MAX(p.min_quantity) FROM items p WHERE ${sameProduct('p')}) AS product_min,
  (SELECT COUNT(*) FROM items p WHERE ${sameProduct('p')}) AS product_cards`;

type ProductKey = Pick<Item, 'furniture_id' | 'name' | 'size' | 'size_unit'>;
const PRODUCT_WHERE = 'furniture_id = ? AND name = ? COLLATE NOCASE AND size IS ? AND size_unit IS ?';
const productArgs = (k: ProductKey) => [k.furniture_id, k.name, k.size, k.size_unit];

export function listItems(db: SQLiteDatabase, furnitureId: number) {
  return db.getAllAsync<Item>(
    `SELECT i.*, ${PRODUCT_COLUMNS} FROM items i WHERE i.furniture_id = ? ORDER BY i.name COLLATE NOCASE`,
    furnitureId,
  );
}

const ITEM_WITH_LOCATION = `
  SELECT i.*, f.name AS furniture_name, r.id AS room_id, r.name AS room_name, ${PRODUCT_COLUMNS}
  FROM items i
  JOIN furniture f ON f.id = i.furniture_id
  JOIN rooms r ON r.id = f.room_id
`;

export function listAllItems(db: SQLiteDatabase) {
  return db.getAllAsync<ItemWithLocation>(`${ITEM_WITH_LOCATION} ORDER BY i.name COLLATE NOCASE`);
}

export function getItem(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<ItemWithLocation>(`${ITEM_WITH_LOCATION} WHERE i.id = ?`, id);
}

/**
 * Item of this furniture matching a scanned barcode (quick scan): same barcode, or no barcode
 * but the name remembered for it. Several (frozen, one card per date): the not frozen one,
 * the latest. With the pack size remembered for the barcode (1 by default).
 */
export async function findScannedItem(db: SQLiteDatabase, furnitureId: number, barcode: string) {
  const item = await db.getFirstAsync<Item>(
    `SELECT * FROM items WHERE furniture_id = ? AND (barcode = ? OR (barcode IS NULL AND name = (
       SELECT name FROM known_products WHERE barcode = ? ORDER BY use_count DESC LIMIT 1) COLLATE NOCASE))
     ORDER BY frozen_at IS NOT NULL, updated_at DESC LIMIT 1`,
    furnitureId,
    barcode,
    barcode,
  );
  if (!item) return null;
  return { item, pack: (await findKnownByBarcode(db, barcode))?.pack_quantity ?? 1 };
}

/**
 * Card of the same product (same name, case-insensitive, and size, in the same furniture) that
 * a new item can be added to: same frozen state and same expiry date. `anyCard` (to buy): any
 * card of the product, whatever its date. With the product columns.
 */
export function findDuplicate(db: SQLiteDatabase, input: ItemInput, anyCard = false) {
  return db.getFirstAsync<Item>(
    `SELECT i.*, ${PRODUCT_COLUMNS} FROM items i
     WHERE ${PRODUCT_WHERE} AND (? OR ((i.frozen_at IS NOT NULL) = ? AND i.expires_at IS ?))
     ORDER BY i.quantity DESC, i.id LIMIT 1`,
    ...productArgs(input),
    anyCard ? 1 : 0,
    input.frozen_at ? 1 : 0,
    input.expires_at,
  );
}

// ---------- Item writes ----------

let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * Item writes touch several rows (the cards of a product) over several awaits: they run one at
 * a time (a held − / + fires faster than a write ends) and each in a transaction (app killed
 * halfway: nothing half done). A serialized write must never call another one (it would wait
 * for itself): share an inner, unserialized function instead.
 */
function serialized<A extends unknown[], T>(write: (db: SQLiteDatabase, ...args: A) => Promise<T>) {
  return (db: SQLiteDatabase, ...args: A): Promise<T> => {
    const run = writeQueue.then(async () => {
      let result!: T;
      await db.withTransactionAsync(async () => {
        result = await write(db, ...args);
      });
      return result;
    });
    writeQueue = run.catch(() => {});
    return run;
  };
}

function readProductKey(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<ProductKey>('SELECT furniture_id, name, size, size_unit FROM items WHERE id = ?', id);
}

/**
 * A card emptied while another card of the product is left (another date) is removed (user
 * choice): only the last card of a product stays « Épuisé », keeping it on the shopping list.
 * Every card empty: the oldest one stays.
 */
async function pruneEmptyCards(db: SQLiteDatabase, key: ProductKey | null) {
  if (!key) return;
  const cards = await db.getAllAsync<{ id: number; quantity: number }>(
    `SELECT id, quantity FROM items WHERE ${PRODUCT_WHERE} ORDER BY id`,
    ...productArgs(key),
  );
  if (cards.length < 2) return;
  const empty = cards.filter((c) => c.quantity <= 0);
  const gone = empty.slice(empty.length === cards.length ? 1 : 0).map((c) => c.id);
  if (gone.length) await db.runAsync(`DELETE FROM items WHERE id IN (${placeholders(gone)})`, gone);
}

/** The stock minimum is the product's: the same on every card. */
async function shareMinimum(db: SQLiteDatabase, key: ProductKey, min: number | null) {
  await db.runAsync(
    `UPDATE items SET min_quantity = ? WHERE ${PRODUCT_WHERE} AND min_quantity IS NOT ?`,
    min,
    ...productArgs(key),
    min,
  );
}

/** Stock minimum of the product (null: none), as `product_min` */
async function productMinimum(db: SQLiteDatabase, key: ProductKey) {
  const row = await db.getFirstAsync<{ min: number | null }>(
    `SELECT MAX(min_quantity) AS min FROM items WHERE ${PRODUCT_WHERE}`,
    ...productArgs(key),
  );
  return row?.min ?? null;
}

/**
 * Adds the stock of another card of the product (merged into the row updated): its full items,
 * and what is left of it when the product has a size. Arguments: `cardStockArgs()`.
 */
const ADD_CARD_STOCK = `amount = CASE WHEN size IS NULL THEN amount
    ELSE ROUND(COALESCE(amount, quantity * size) + COALESCE(?, ? * size), 3) END,
  quantity = quantity + ?`;
const cardStockArgs = (card: { quantity: number; amount: number | null }) => [
  card.amount,
  card.quantity,
  card.quantity,
];

/**
 * Merges a duplicate ("Additionner", same date): adds the quantity and completes the existing
 * item. Freezing: keep the earliest date (the safest one).
 * The rest (category, minimum, barcode, notes) is only filled if it was empty.
 */
export const mergeIntoItem = serialized(async (db: SQLiteDatabase, id: number, input: ItemInput) => {
  await db.runAsync(
    `UPDATE items SET
       ${ADD_CARD_STOCK},
       frozen_at = CASE WHEN frozen_at IS NULL OR ? < frozen_at THEN COALESCE(?, frozen_at) ELSE frozen_at END,
       icon = COALESCE(icon, ?),
       category = COALESCE(category, ?),
       subcategory = CASE WHEN category IS NULL THEN ? ELSE subcategory END,
       min_quantity = COALESCE(min_quantity, ?),
       servings = COALESCE(servings, ?),
       barcode = COALESCE(barcode, ?),
       notes = COALESCE(notes, ?),
       updated_at = datetime('now')
     WHERE id = ?`,
    ...cardStockArgs(input),
    input.frozen_at,
    input.frozen_at,
    input.icon,
    input.category,
    input.subcategory,
    input.min_quantity,
    input.servings,
    input.barcode,
    input.notes,
    id,
  );
  const key = await readProductKey(db, id);
  if (key) await shareMinimum(db, key, await productMinimum(db, key));
});

/**
 * A new card. Without a minimum, it takes its product's (another date of it); with one, the
 * other cards take it. An empty card of the product (« Épuisé ») goes once this one has stock.
 */
export const createItem = serialized(async (db: SQLiteDatabase, input: ItemInput) => {
  const min = input.min_quantity ?? (await productMinimum(db, input));
  const res = await db.runAsync(
    `INSERT INTO items (furniture_id, name, icon, quantity, size, size_unit, amount, category, subcategory,
       min_quantity, expires_at, frozen_at, servings, barcode, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.furniture_id,
    input.name,
    input.icon,
    input.quantity,
    input.size,
    input.size_unit,
    input.amount,
    input.category,
    input.subcategory,
    min,
    input.expires_at,
    input.frozen_at,
    input.servings,
    input.barcode,
    input.notes,
  );
  await shareMinimum(db, input, min);
  await pruneEmptyCards(db, input);
  return res.lastInsertRowId;
});

/**
 * One card per date: the card `id`, just saved, takes in the other card of its product with the
 * same date and frozen state (a date given to the card « Sans date », a card moved next to the
 * same product…). The fields just saved are kept; frozen: the earliest freezing date.
 */
async function joinSameDate(db: SQLiteDatabase, id: number) {
  const other = await db.getFirstAsync<{
    id: number;
    quantity: number;
    amount: number | null;
    frozen_at: string | null;
  }>(
    `SELECT o.id, o.quantity, o.amount, o.frozen_at FROM items i JOIN items o ON o.id <> i.id AND ${sameProduct('o')}
       AND o.expires_at IS i.expires_at AND (o.frozen_at IS NULL) = (i.frozen_at IS NULL)
     WHERE i.id = ? AND i.quantity > 0 AND o.quantity > 0
     ORDER BY o.id LIMIT 1`,
    id,
  );
  if (!other) return;
  await db.runAsync(
    `UPDATE items SET
       ${ADD_CARD_STOCK},
       frozen_at = CASE WHEN frozen_at IS NOT NULL AND ? < frozen_at THEN ? ELSE frozen_at END,
       updated_at = datetime('now')
     WHERE id = ?`,
    ...cardStockArgs(other),
    other.frozen_at,
    other.frozen_at,
    id,
  );
  await db.runAsync('DELETE FROM items WHERE id = ?', other.id);
}

/**
 * Saves the form. A changed minimum goes to every card of the product; unchanged and empty
 * (moved next to the same product, renamed like it), it takes the product's. Same date as
 * another card of the product: one card (`joinSameDate()`).
 */
export const updateItem = serialized(async (db: SQLiteDatabase, id: number, input: ItemInput) => {
  const before = await db.getFirstAsync<{ min_quantity: number | null }>(
    'SELECT min_quantity FROM items WHERE id = ?',
    id,
  );
  await db.runAsync(
    `UPDATE items SET furniture_id = ?, name = ?, icon = ?, quantity = ?, size = ?, size_unit = ?, amount = ?, category = ?,
       subcategory = ?,
       min_quantity = ?, expires_at = ?,
       -- the snoozed reminder is reset when the frozen state / date changes
       frozen_snoozed_until = CASE WHEN frozen_at IS ? THEN frozen_snoozed_until ELSE NULL END,
       frozen_at = ?, servings = ?, barcode = ?, notes = ?, updated_at = datetime('now')
     WHERE id = ?`,
    input.furniture_id,
    input.name,
    input.icon,
    input.quantity,
    input.size,
    input.size_unit,
    input.amount,
    input.category,
    input.subcategory,
    input.min_quantity,
    input.expires_at,
    input.frozen_at,
    input.frozen_at,
    input.servings,
    input.barcode,
    input.notes,
    id,
  );
  const changed = before?.min_quantity !== input.min_quantity;
  await shareMinimum(db, input, changed ? input.min_quantity : await productMinimum(db, input));
  await joinSameDate(db, id);
  await pruneEmptyCards(db, input);
});

type StockRow = ProductKey & { quantity: number; amount: number | null };

function readStock(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<StockRow>(
    'SELECT furniture_id, name, size, size_unit, quantity, amount FROM items WHERE id = ?',
    id,
  );
}

/** Writes the new stock; emptied, the card may go (`pruneEmptyCards()`). */
async function writeStock(db: SQLiteDatabase, id: number, before: StockRow, quantity: number, amount: number | null) {
  await db.runAsync(
    "UPDATE items SET quantity = ?, amount = ?, updated_at = datetime('now') WHERE id = ?",
    quantity,
    amount,
    id,
  );
  if (quantity <= 0) await pruneEmptyCards(db, before);
}

/** Not serialized: shared by `adjustQuantity()` and `addStock()`. */
async function changeQuantity(db: SQLiteDatabase, id: number, delta: number) {
  const item = await readStock(db, id);
  if (!item) return;
  const quantity = Math.max(0, item.quantity + delta);
  const amount = item.size
    ? totalForQuantity(item.quantity, item.amount ?? item.quantity * item.size, quantity, item.size)
    : item.amount;
  await writeStock(db, id, item, quantity, amount);
}

/**
 * Adds (or removes) items to the stock, never below 0. With a size, what is left follows
 * `totalForQuantity()`: one more = one more full item, one less = the started one is gone
 * (2 × 500 g with 800 g left, −1 → 1 × 500 g).
 */
export const adjustQuantity = serialized(changeQuantity);

/** Bought `quantity` full items; `expires_at` undefined: no date asked (frozen, nothing that expires). */
export type Restock = { quantity: number; expires_at?: string | null };

/**
 * Card of `product` getting items bought with this expiry date: the card of that date, else an
 * empty card (« Épuisé », it takes the date), else a new card (copy of the product, empty).
 */
async function restockCard(db: SQLiteDatabase, product: Item, expiresAt: string | null) {
  const args = productArgs(product);
  const same = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM items WHERE ${PRODUCT_WHERE} AND quantity > 0 AND expires_at IS ?
       AND (frozen_at IS NOT NULL) = ? ORDER BY id LIMIT 1`,
    ...args,
    expiresAt,
    product.frozen_at ? 1 : 0,
  );
  if (same) return same.id;
  const empty = await db.getFirstAsync<{ id: number }>(
    `SELECT id FROM items WHERE ${PRODUCT_WHERE} AND quantity <= 0 ORDER BY id LIMIT 1`,
    ...args,
  );
  if (empty) {
    await db.runAsync('UPDATE items SET expires_at = ? WHERE id = ?', expiresAt, empty.id);
    return empty.id;
  }
  const res = await db.runAsync(
    `INSERT INTO items (furniture_id, name, icon, quantity, size, size_unit, amount, category, subcategory,
       min_quantity, expires_at, frozen_at, servings, barcode, notes)
     SELECT furniture_id, name, icon, 0, size, size_unit, CASE WHEN size IS NULL THEN NULL ELSE 0 END, category,
       subcategory, min_quantity, ?, CASE WHEN frozen_at IS NULL THEN NULL ELSE ? END, servings, barcode, notes
     FROM items WHERE id = ?`,
    expiresAt,
    todayIso(),
    product.id,
  );
  return res.lastInsertRowId;
}

/**
 * Bought more (Courses, quick scan): full items, each date on its own card (`restockCard()`).
 * `id`: a card of the product. Returns the card written last (null: product gone).
 */
export const addStock = serialized(async (db: SQLiteDatabase, id: number, parts: Restock[]) => {
  const product = await db.getFirstAsync<Item>('SELECT * FROM items WHERE id = ?', id);
  if (!product) return null;
  let last: number | null = null;
  for (const part of parts) {
    if (part.quantity <= 0) continue;
    last = part.expires_at === undefined ? product.id : await restockCard(db, product, part.expires_at);
    await changeQuantity(db, last, part.quantity);
  }
  await pruneEmptyCards(db, product);
  return last;
});

/** Everything used up (« Épuisé »): 0 items, nothing left. */
export const emptyItem = serialized(async (db: SQLiteDatabase, id: number) => {
  const item = await readStock(db, id);
  if (item) await writeStock(db, id, item, 0, item.size ? 0 : null);
});

/**
 * Changes what is left (unit of the size), apart from the number of items: 200 g eaten
 * out of 2 × 500 g → 800 g, still 2. The number of items follows the total
 * (`quantityForTotal()`): down to 500 g, the started pack is finished → 1.
 */
export const adjustAmount = serialized(async (db: SQLiteDatabase, id: number, delta: number) => {
  const item = await readStock(db, id);
  if (!item?.size) return;
  const amount = addToTotal(item.amount ?? item.quantity * item.size, delta);
  await writeStock(db, id, item, quantityForTotal(amount, item.size), amount);
});

/** To buy (Courses +) a product already here: its minimum = its stock, so it is on the list now. */
export const listProduct = serialized(async (db: SQLiteDatabase, id: number) => {
  const key = await readProductKey(db, id);
  if (!key) return;
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT SUM(quantity) AS total FROM items WHERE ${PRODUCT_WHERE}`,
    ...productArgs(key),
  );
  await shareMinimum(db, key, row?.total ?? 0);
});

const placeholders = (ids: unknown[]) => ids.map(() => '?').join(', ');

/** Snoozes ("Ignorer") the freezer reminder for freezerWarningMonths() months. */
export function snoozeFrozen(db: SQLiteDatabase, ids: number[]) {
  if (ids.length === 0) return Promise.resolve();
  return db.runAsync(
    `UPDATE items SET frozen_snoozed_until = ? WHERE id IN (${placeholders(ids)})`,
    addToToday({ months: freezerWarningMonths() }),
    ...ids,
  );
}

export function deleteItem(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM items WHERE id = ?', id);
}

export function deleteItems(db: SQLiteDatabase, ids: number[]) {
  if (ids.length === 0) return Promise.resolve();
  return db.runAsync(`DELETE FROM items WHERE id IN (${placeholders(ids)})`, ids);
}

// ---------- Alerts ----------

/**
 * Products to buy: one row per product (its first card), with the stock of all its cards
 * (`quantity`, `amount`, `min_quantity` = the product's), at or below its minimum.
 * `product_ids`: every card, comma-separated (deleting the product from the list).
 * Columns listed one by one (not `i.*`: some come from the product `g`): a new `items`
 * column must be added here too.
 */
const LOW_STOCK = `
  SELECT i.id, i.furniture_id, i.name, i.icon, g.quantity, i.size, i.size_unit, g.amount, i.category, i.subcategory,
    g.min_quantity, g.expires_at, i.frozen_at, i.frozen_snoozed_until, i.servings, i.barcode, i.notes, i.created_at, i.updated_at,
    f.name AS furniture_name, r.id AS room_id, r.name AS room_name,
    g.quantity AS product_quantity, g.min_quantity AS product_min, g.cards AS product_cards, g.ids AS product_ids
  FROM (
    SELECT MIN(id) AS id, SUM(quantity) AS quantity,
      CASE WHEN COUNT(amount) = 0 THEN NULL ELSE ROUND(SUM(COALESCE(amount, quantity * size)), 3) END AS amount,
      MAX(min_quantity) AS min_quantity,
      MIN(CASE WHEN quantity > 0 AND frozen_at IS NULL THEN expires_at END) AS expires_at,
      COUNT(*) AS cards, group_concat(id) AS ids
    FROM items GROUP BY furniture_id, name COLLATE NOCASE, size, size_unit
  ) g
  JOIN items i ON i.id = g.id
  JOIN furniture f ON f.id = i.furniture_id
  JOIN rooms r ON r.id = f.room_id
  WHERE g.min_quantity IS NOT NULL AND g.quantity <= g.min_quantity
  ORDER BY i.category, i.subcategory, i.name COLLATE NOCASE
`;

export async function getAlerts(db: SQLiteDatabase) {
  const today = todayIso();
  const soon = addToToday({ days: expiryWarningDays() });
  const frozenLimit = addToToday({ months: -freezerWarningMonths() });
  // An empty card has nothing left to expire
  const [lowStock, expired, expiringSoon, frozenLong, partlyDated] = await Promise.all([
    db.getAllAsync<ItemWithLocation>(LOW_STOCK),
    db.getAllAsync<ItemWithLocation>(
      `${ITEM_WITH_LOCATION} WHERE i.quantity > 0 AND i.expires_at IS NOT NULL AND i.frozen_at IS NULL
         AND i.expires_at < ?
       ORDER BY i.expires_at`,
      today,
    ),
    db.getAllAsync<ItemWithLocation>(
      `${ITEM_WITH_LOCATION} WHERE i.quantity > 0 AND i.expires_at IS NOT NULL AND i.frozen_at IS NULL
         AND i.expires_at >= ? AND i.expires_at <= ?
       ORDER BY i.expires_at`,
      today,
      soon,
    ),
    db.getAllAsync<ItemWithLocation>(
      `${ITEM_WITH_LOCATION} WHERE i.quantity > 0 AND i.frozen_at IS NOT NULL AND i.frozen_at <= ?
         AND (i.frozen_snoozed_until IS NULL OR i.frozen_snoozed_until <= ?)
       ORDER BY i.frozen_at`,
      frozenLimit,
      today,
    ),
    // Missing dates: a card without a date while another card of the product has one (a date
    // forgotten when buying more). Only the home banner leads there (`/undated`).
    db.getAllAsync<ItemWithLocation & { other_dates: string }>(
      `SELECT * FROM (
         SELECT q.*, (SELECT GROUP_CONCAT(d, ',') FROM (
             SELECT DISTINCT o.expires_at AS d FROM items o WHERE ${sameProduct('o')} AND o.quantity > 0
               AND o.frozen_at IS NULL AND o.expires_at IS NOT NULL ORDER BY o.expires_at)) AS other_dates
         FROM (${ITEM_WITH_LOCATION} WHERE i.quantity > 0 AND i.expires_at IS NULL AND i.frozen_at IS NULL) q
         JOIN items i ON i.id = q.id
       ) WHERE other_dates IS NOT NULL
       ORDER BY name COLLATE NOCASE`,
    ),
  ]);
  return { lowStock, expired, expiringSoon, frozenLong, partlyDated };
}

export type Alerts = Awaited<ReturnType<typeof getAlerts>>;

export type ReminderItem = Pick<Item, 'name' | 'expires_at' | 'frozen_at' | 'frozen_snoozed_until'>;

/** What may need a future reminder: the cards in stock not expired yet (not frozen), and the frozen ones. */
export function listReminderItems(db: SQLiteDatabase) {
  return db.getAllAsync<ReminderItem>(
    `SELECT name, expires_at, frozen_at, frozen_snoozed_until FROM items
     WHERE quantity > 0 AND (frozen_at IS NOT NULL OR expires_at >= ?)
     ORDER BY name COLLATE NOCASE`,
    todayIso(),
  );
}

// ---------- Known products (autocomplete) ----------

export function listKnownProducts(db: SQLiteDatabase) {
  return db.getAllAsync<KnownProduct>(
    `SELECT name, size, size_unit, category, subcategory, barcode, icon, pack_quantity, use_count
     FROM known_products ORDER BY use_count DESC, last_used DESC`,
  );
}

export function findKnownByBarcode(db: SQLiteDatabase, barcode: string) {
  return db.getFirstAsync<KnownProduct>(
    `SELECT name, size, size_unit, category, subcategory, barcode, icon, pack_quantity, use_count
     FROM known_products WHERE barcode = ? ORDER BY use_count DESC`,
    barcode,
  );
}

export function rememberProduct(
  db: SQLiteDatabase,
  p: {
    name: string;
    size: number | null;
    size_unit: MeasureUnit | null;
    category: string | null;
    subcategory: string | null;
    barcode: string | null;
    icon: string | null;
    /** Items in one scanned pack; null = keep the remembered one */
    pack_quantity: number | null;
  },
) {
  return db.runAsync(
    `INSERT INTO known_products (name, size, size_unit, category, subcategory, barcode, icon, pack_quantity,
       use_count, last_used)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
     ON CONFLICT(name) DO UPDATE SET
       size = excluded.size,
       size_unit = excluded.size_unit,
       category = COALESCE(excluded.category, known_products.category),
       subcategory = CASE WHEN excluded.category IS NULL THEN known_products.subcategory ELSE excluded.subcategory END,
       barcode = COALESCE(excluded.barcode, known_products.barcode),
       -- latest choice wins, including going back to the automatic icon (null)
       icon = excluded.icon,
       pack_quantity = COALESCE(excluded.pack_quantity, known_products.pack_quantity),
       use_count = known_products.use_count + 1,
       last_used = excluded.last_used`,
    p.name,
    p.size,
    p.size_unit,
    p.category,
    p.subcategory,
    p.barcode,
    p.icon,
    p.pack_quantity,
  );
}

export function forgetKnownProducts(db: SQLiteDatabase) {
  return db.runAsync('DELETE FROM known_products');
}

// ---------- Misc ----------

export async function getStats(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ rooms: number; furniture: number; items: number; known: number }>(`
    SELECT
      (SELECT COUNT(*) FROM rooms) AS rooms,
      (SELECT COUNT(*) FROM furniture) AS furniture,
      (SELECT COUNT(*) FROM items) AS items,
      (SELECT COUNT(*) FROM known_products) AS known
  `);
  return row ?? { rooms: 0, furniture: 0, items: 0, known: 0 };
}

/** Empties every table (also used when importing a backup). */
export function wipeAll(db: SQLiteDatabase) {
  return db.execAsync('DELETE FROM items; DELETE FROM furniture; DELETE FROM rooms; DELETE FROM known_products;');
}

/** Every row of every table, as stored (backup export). */
export async function dumpAll(db: SQLiteDatabase) {
  return {
    rooms: await db.getAllAsync<Record<string, unknown>>('SELECT * FROM rooms'),
    furniture: await db.getAllAsync<Record<string, unknown>>('SELECT * FROM furniture'),
    items: await db.getAllAsync<Record<string, unknown>>('SELECT * FROM items'),
    known_products: await db.getAllAsync<Record<string, unknown>>('SELECT * FROM known_products'),
  };
}

/** Creates several rooms at once (single transaction). */
export async function createRooms(db: SQLiteDatabase, names: string[]) {
  await db.withTransactionAsync(async () => {
    for (const name of names) await createRoom(db, name);
  });
}
