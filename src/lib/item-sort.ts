import { CATEGORIES, DEFAULT_CATEGORY } from '@/lib/catalog';
import { createKvPref, savedRecord } from '@/lib/kv-pref';
import { normalize } from '@/lib/text';

/**
 * Sort order of the items of a furniture screen (sort button next to the search field).
 * Every criterion goes both ways. A preference: kv-store, the same for every furniture,
 * not in backups.
 */
export type SortKey = 'name' | 'created' | 'expiry';
export type ItemSort = { key: SortKey; descending: boolean };

export const DEFAULT_SORT: ItemSort = { key: 'name', descending: false };

/** Options of the sort modal, in order: label of the criterion, then of each direction */
export const SORT_OPTIONS: { key: SortKey; label: string; ascending: string; descending: string }[] = [
  { key: 'name', label: 'Nom', ascending: 'De A à Z', descending: 'De Z à A' },
  { key: 'created', label: 'Date d’ajout', ascending: 'Plus anciens', descending: 'Plus récents' },
  { key: 'expiry', label: 'Péremption', ascending: 'Plus proche', descending: 'Plus lointaine' },
];

const SORT_KEYS = SORT_OPTIONS.map((o) => o.key);

const pref = createKvPref<ItemSort>('furniture.sort', (saved) => {
  const s = savedRecord(saved);
  return {
    key: SORT_KEYS.includes(s.key as SortKey) ? (s.key as SortKey) : DEFAULT_SORT.key,
    descending: s.descending === true,
  };
});

export const useItemSort = pref.use;
export const setItemSort = pref.set;

/** "Péremption · plus proche" */
export function describeSort(sort: ItemSort): string {
  const option = SORT_OPTIONS.find((o) => o.key === sort.key) ?? SORT_OPTIONS[0];
  return `${option.label} · ${(sort.descending ? option.descending : option.ascending).toLowerCase()}`;
}

type Sortable = {
  id: number;
  name: string;
  expires_at: string | null;
  created_at: string;
};

const compareText = (a: string, b: string) => {
  const na = normalize(a);
  const nb = normalize(b);
  return na < nb ? -1 : na > nb ? 1 : 0;
};

/**
 * Sorted copy. Items without the value sorted on (no expiry date) always
 * come last, whatever the direction; ties are broken by name (A → Z), then by id.
 */
export function sortItems<T extends Sortable>(items: readonly T[], sort: ItemSort): T[] {
  const sign = sort.descending ? -1 : 1;
  // Same product (one card per date): earliest date first whatever the order, no date last
  const byDate = (a: T, b: T) =>
    a.expires_at === b.expires_at
      ? 0
      : a.expires_at == null
        ? 1
        : b.expires_at == null
          ? -1
          : compareText(a.expires_at, b.expires_at);
  const tie = (a: T, b: T) => byDate(a, b) || a.id - b.id;
  const byName = (a: T, b: T) => compareText(a.name, b.name) || tie(a, b);
  /** Main criterion, null = value missing (sorted last) */
  const value = (i: T): string | null => {
    switch (sort.key) {
      case 'name':
        return i.name;
      case 'created':
        return i.created_at;
      case 'expiry':
        return i.expires_at;
    }
  };
  return [...items].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va == null || vb == null) return va == null && vb == null ? byName(a, b) : va == null ? 1 : -1;
    // Same creation date: the last inserted (higher id) is the most recent
    const main = sort.key === 'created' ? compareText(va, vb) || a.id - b.id : compareText(va, vb);
    if (main) return sign * main;
    // Name: same name = same product, by date; other criteria: ties by name A → Z
    return sort.key === 'name' ? tie(a, b) : byName(a, b);
  });
}

// ---------- Category filter (chips under the search field) ----------

/** Category of an item for the filter: none = "Autre", like the item form */
export function itemCategory(item: { category: string | null }): string {
  return item.category ?? DEFAULT_CATEGORY;
}

/** Categories of these items, in the app's order (unknown ones, from old imports, last) */
export function presentCategories(items: readonly { category: string | null }[]): string[] {
  const present = new Set(items.map(itemCategory));
  const known: readonly string[] = CATEGORIES;
  const others = [...present].filter((c) => !known.includes(c)).sort((a, b) => compareText(a, b));
  return [...known.filter((c) => present.has(c)), ...others];
}
