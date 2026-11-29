import { addToToday, describeExpiry, isoToFr, parseOptionalDate } from '@/lib/dates';
import { Chip, ChipRow, Hint, TextField } from '@/ui/components';

const EXPIRY_SHORTCUTS: [string, Parameters<typeof addToToday>[0]][] = [
  ['+3 j', { days: 3 }],
  ['+1 sem.', { days: 7 }],
  ['+1 mois', { months: 1 }],
  ['+6 mois', { months: 6 }],
  ['+1 an', { years: 1 }],
];

/**
 * Expiry date typed as JJ/MM/AAAA, with shortcuts (+3 j, +1 mois…) and, once valid, what it
 * means (« Périme dans 3 jours »). Rendered as siblings (fragment): the parent's gap applies.
 * The text is the caller's: parse it with `parseOptionalDate()`.
 */
export function ExpiryDateField({
  value,
  onChange,
  label = 'Date de péremption (optionnel)',
  showDescription = true,
  clearable,
}: {
  value: string;
  onChange: (text: string) => void;
  label?: string;
  /** Shows « Périme dans N jours » under a valid date (false: frozen, the date no longer counts down) */
  showDescription?: boolean;
  /** Adds an « Aucune » chip that empties the field, once something is typed */
  clearable?: boolean;
}) {
  const iso = parseOptionalDate(value);
  return (
    <>
      <TextField
        label={label}
        value={value}
        onChangeText={onChange}
        placeholder="JJ/MM/AAAA"
        keyboardType="numbers-and-punctuation"
      />
      <ChipRow>
        {EXPIRY_SHORTCUTS.map(([shortcut, amount]) => (
          <Chip key={shortcut} label={shortcut} onPress={() => onChange(isoToFr(addToToday(amount)))} />
        ))}
        {clearable && !!value && <Chip label="Aucune" onPress={() => onChange('')} />}
      </ChipRow>
      {iso && showDescription && <Hint>{describeExpiry(iso)}</Hint>}
    </>
  );
}
