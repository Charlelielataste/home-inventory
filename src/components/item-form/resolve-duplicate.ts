import type { Item, ItemInput } from '@/db/queries';
import { isLowStock } from '@/lib/badges';
import { giveFeedback } from '@/lib/feedback';
import { formatNumber, formatStock } from '@/lib/units';
import { showDialog } from '@/ui/components';

export type DuplicateChoice = 'merge' | 'separate' | 'list' | 'cancel';

/**
 * A new item already here (same name, size, frozen state and expiry date: another date is
 * another card, no question): « Additionner » (merge) / « Créer à part » (separate).
 * To buy (`duplicate` = any card of the product): already on the list = just a message,
 * otherwise « Ajouter à la liste » (list: its minimum becomes its stock). Back / outside the
 * card = cancel.
 */
export function resolveDuplicate(duplicate: Item, input: ItemInput, toBuy: boolean): Promise<DuplicateChoice> {
  // The save key plays nothing (the save plays `success`): the dialog opening does
  giveFeedback('tap');
  return new Promise((resolve) => {
    const cancel = { text: 'Annuler', style: 'cancel' as const, onPress: () => resolve('cancel') };
    if (toBuy) {
      const total = duplicate.product_quantity ?? duplicate.quantity;
      const listed = isLowStock(duplicate);
      return showDialog({
        title: listed ? 'Déjà sur la liste' : 'Déjà présent',
        message: listed
          ? `« ${duplicate.name} » est déjà dans tes courses.`
          : `« ${duplicate.name} » est déjà ici (${formatNumber(total)} en stock). Le mettre sur la liste ?${total > 0 ? ` Son stock minimum passe à ${formatNumber(total)}.` : ''}`,
        buttons: listed
          ? [{ ...cancel, text: 'OK' }]
          : [{ text: 'Ajouter à la liste', style: 'primary', feedback: false, onPress: () => resolve('list') }, cancel],
      });
    }
    showDialog({
      title: 'Déjà présent',
      // The quantity saved (raised when more is left than the items typed can hold)
      message: `« ${duplicate.name} » est déjà ici avec la même date (${formatStock(duplicate)}). Ajouter ${formatNumber(input.quantity)} au stock existant ?`,
      buttons: [
        { text: 'Additionner', style: 'primary', feedback: false, onPress: () => resolve('merge') },
        { text: 'Créer à part', feedback: false, onPress: () => resolve('separate') },
        cancel,
      ],
    });
  });
}
