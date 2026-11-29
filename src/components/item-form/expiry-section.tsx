import { View } from 'react-native';

import { ExpiryDateField } from '@/components/expiry-date-field';
import { daysUntil, freezerWarningMonths, isoToFr } from '@/lib/dates';
import { thawNote } from '@/lib/freezer';
import { Checkbox, Hint } from '@/ui/components';
import { spacing } from '@/ui/theme';

/**
 * Expiry (one date for the whole card: bought another day, the product gets another card)
 * and « Congelé », each only when the category has it.
 */
export function ExpirySection({
  showExpiry,
  showFrozen,
  expiresText,
  onExpiresChange,
  frozenAt,
  onFrozenChange,
  thawedUntil,
}: {
  showExpiry: boolean;
  showFrozen: boolean;
  expiresText: string;
  onExpiresChange: (text: string) => void;
  frozenAt: string | null;
  onFrozenChange: (frozen: boolean) => void;
  /** Taken out of the freezer in this form: the expiry date it was given */
  thawedUntil: string | null;
}) {
  if (!showExpiry && !showFrozen) return null;
  const frozen = showFrozen && !!frozenAt;

  return (
    <View style={{ gap: spacing.sm }}>
      {showExpiry && (
        <ExpiryDateField value={expiresText} onChange={onExpiresChange} clearable showDescription={!frozen} />
      )}
      {showFrozen && (
        <>
          <Checkbox label="Congelé" checked={!!frozenAt} onChange={onFrozenChange} />
          <Hint>
            {frozenAt
              ? frozenHint(frozenAt)
              : `À cocher si tu l’as mis toi-même au congélateur : la péremption n’est plus surveillée et tu seras prévenu après ${freezerWarningMonths()} mois. Acheté déjà surgelé ? Choisis plutôt la catégorie « Surgelés ».`}
          </Hint>
        </>
      )}
      {!!thawedUntil && <Hint>{thawNote(thawedUntil)}</Hint>}
    </View>
  );
}

/** "Congelé le 12/11/2026 (il y a 3 j) · …" */
function frozenHint(frozenAt: string): string {
  const days = -daysUntil(frozenAt);
  const since = days <= 0 ? 'aujourd’hui' : `il y a ${days} j`;
  return `Congelé le ${isoToFr(frozenAt)} (${since}). La date de péremption n’est plus surveillée ; tu seras prévenu après ${freezerWarningMonths()} mois.`;
}
