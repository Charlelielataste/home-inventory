import { createKvPref } from '@/lib/kv-pref';
import { capitalize } from '@/lib/text';

/**
 * Whose home it is, in the home screen title: « Chez Marie » (« Chez moi » when empty).
 * A first name, a couple, « la famille Martin »… A preference of the phone: kv-store, not in backups.
 */
export const HOME_NAME_MAX = 20;

const pref = createKvPref<string>('home.name', (saved) =>
  typeof saved === 'string' ? capitalize(saved).slice(0, HOME_NAME_MAX) : '',
);

export const useHomeName = pref.use;
export const getHomeName = pref.get;

/** Saved trimmed and capitalized; empty = back to « Chez moi ». */
export function setHomeName(name: string) {
  pref.set(capitalize(name).slice(0, HOME_NAME_MAX));
}

export function homeTitle(name: string): string {
  return `Chez ${name || 'moi'}`;
}
