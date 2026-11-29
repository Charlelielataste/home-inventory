import { Text, View } from 'react-native';

import { type ItemSort, setItemSort, SORT_OPTIONS } from '@/lib/item-sort';
import { Button, Chip, ModalCard } from '@/ui/components';
import { colors, font, spacing } from '@/ui/theme';

/**
 * Sort order of a furniture's items (sort button next to its search field): one row per
 * criterion, with both directions. A choice applies at once, for every furniture.
 */
export function SortModal({ visible, sort, onClose }: { visible: boolean; sort: ItemSort; onClose: () => void }) {
  const choose = (next: ItemSort) => {
    setItemSort(next);
    onClose();
  };
  return (
    <ModalCard visible={visible} title="Trier les objets" onClose={onClose}>
      <View>
        {SORT_OPTIONS.map((option, index) => (
          <View
            key={option.key}
            style={[
              { gap: spacing.sm, paddingVertical: spacing.md },
              index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
            ]}>
            <Text style={font.bodyStrong}>{option.label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {([false, true] as const).map((descending) => (
                <Chip
                  key={String(descending)}
                  label={descending ? option.descending : option.ascending}
                  selected={sort.key === option.key && sort.descending === descending}
                  onPress={() => choose({ key: option.key, descending })}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <Button title="Fermer" variant="ghost" feedback="close" onPress={onClose} />
      </View>
    </ModalCard>
  );
}
