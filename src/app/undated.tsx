import { FlatList } from 'react-native';

import { ItemRow } from '@/components/item-row';
import { useAlerts } from '@/lib/alerts';
import { isoToFr } from '@/lib/dates';
import { EmptyState, Hint, Separator } from '@/ui/components';
import { spacing } from '@/ui/theme';

/** « Sans date · les autres : 22/11/2026, 28/11/2026 » */
function otherDates(dates: string): string {
  const list = dates.split(',').map(isoToFr);
  return `Sans date · ${list.length > 1 ? 'les autres' : 'l’autre'} : ${list.join(', ')}`;
}

/**
 * Products of which a card has an expiry date and another, in stock, none (a date forgotten
 * when buying more). Only reached from the home banner; a tap opens the undated card to give it
 * its date (the date of another card: both become one).
 */
export default function UndatedScreen() {
  // Loaded by AlertsProvider and recomputed on every database change: a fixed card leaves the list
  const { alerts } = useAlerts();
  const items = alerts?.partlyDated ?? [];

  if (alerts && items.length === 0) {
    return (
      <EmptyState
        icon="check-mark"
        title="Tout est daté"
        text="Un produit dont une partie a une date de péremption et l’autre non apparaîtra ici."
      />
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => String(i.id)}
      contentInsetAdjustmentBehavior="automatic"
      ItemSeparatorComponent={Separator}
      contentContainerStyle={{ paddingBottom: spacing.xl }}
      ListHeaderComponent={
        <Hint style={{ padding: spacing.lg }}>
          Une partie de ces produits a une date de péremption, l’autre non. Touche un produit pour donner une date à
          ceux qui n’en ont pas.
        </Hint>
      }
      renderItem={({ item }) => <ItemRow item={item} subtitle={otherDates(item.other_dates)} showLocation />}
    />
  );
}
