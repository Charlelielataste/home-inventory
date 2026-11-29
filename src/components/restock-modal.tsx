import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import type { Restock } from '@/db/queries';
import { INVALID_DATE, parseOptionalDate } from '@/lib/dates';
import { giveFeedback } from '@/lib/feedback';
import { formatNumber } from '@/lib/units';
import { Button, Hint, IconButton, ModalCard, Stepper, TextField } from '@/ui/components';
import { colors, font, spacing } from '@/ui/theme';

import { ExpiryDateField } from './expiry-date-field';

/** One date of « Pas tous la même date ? »: how many, which date ('' = none) */
type Part = { count: number; dateText: string };

const countOf = (parts: Part[]) => parts.reduce((sum, p) => sum + p.count, 0);

/**
 * Bought again (Courses, quick scan) a product with an expiry date: asks the date of what was
 * just bought, optional. A date already in stock adds to its card, another one gets its own.
 * « Pas tous la même date ? » (2 or more): one line per date, never more in all than bought;
 * what no line takes is added without a date. `onDone`: what to add, per date (null = no date).
 */
export function RestockModal({
  visible,
  title,
  bought,
  onDone,
  onClose,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  /** Number of items just bought */
  bought: number;
  onDone: (parts: Restock[]) => void;
  onClose: () => void;
  /** iOS: fully closed (another modal may open now) */
  onDismiss?: () => void;
}) {
  const [dateText, setDateText] = useState('');
  /** null: one date for all */
  const [parts, setParts] = useState<Part[] | null>(null);
  // Shown in the card, not with showError(): on iOS a dialog cannot open over this modal
  const [invalid, setInvalid] = useState(false);
  // Empty on every open, even after « Annuler » (adjusted during render, no effect)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDateText('');
      setParts(null);
      setInvalid(false);
    }
  }

  const showInvalid = () => {
    giveFeedback('error');
    setInvalid(true);
  };
  const addAll = () => {
    const iso = parseOptionalDate(dateText);
    if (iso === undefined) return showInvalid();
    onDone([{ quantity: bought, expires_at: iso }]);
  };
  const addParts = (list: Part[]) => {
    const dates = list.map((p) => parseOptionalDate(p.dateText));
    if (dates.includes(undefined)) return showInvalid();
    const restocks = list.map((p, i) => ({ quantity: p.count, expires_at: dates[i] ?? null }));
    const left = bought - countOf(list);
    onDone(left > 0 ? [...restocks, { quantity: left, expires_at: null }] : restocks);
  };
  const setPart = (index: number, change: (p: Part) => Part) =>
    setParts((prev) => prev && prev.map((p, i) => (i === index ? change(p) : p)));
  const changeDate = (text: string) => {
    setDateText(text);
    setInvalid(false);
  };

  /** Bought but on no line yet: added without a date */
  const rest = parts ? bought - countOf(parts) : 0;
  /** Another line takes 1 from the rest, else from the largest line (hidden when all are at 1) */
  const largest = parts ? parts.reduce((best, p, i) => (p.count > parts[best].count ? i : best), 0) : 0;
  const canAddLine = !!parts && (rest > 0 || parts[largest].count > 1);
  const addLine = () =>
    setParts(
      (prev) =>
        prev && [
          ...(rest > 0 ? prev : prev.map((p, i) => (i === largest ? { ...p, count: p.count - 1 } : p))),
          { count: 1, dateText: '' },
        ],
    );
  const invalidText = invalid && (
    <Text style={[font.small, { color: colors.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {`${INVALID_DATE[0]}. ${INVALID_DATE[1]}`}
    </Text>
  );

  return (
    <ModalCard
      visible={visible}
      title={title}
      subtitle={
        parts
          ? 'Combien pour chaque date ? Une date vide = sans date.'
          : `${bought > 1 ? 'Leur' : 'Sa'} date de péremption ? Une date déjà en stock s’ajoute à sa carte, une autre a sa propre carte.`
      }
      onClose={onClose}
      onDismiss={onDismiss}
      avoidKeyboard>
      {parts ? (
        <>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ gap: spacing.md }}
            keyboardShouldPersistTaps="handled">
            {parts.map((part, index) => (
              <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Stepper
                  value={formatNumber(part.count)}
                  valueWidth={36}
                  decreaseLabel="Moins"
                  increaseLabel="Plus"
                  atMin={part.count <= 1}
                  atMax={rest <= 0}
                  onStep={(d) =>
                    setParts((prev) => {
                      if (!prev) return prev;
                      const left = bought - countOf(prev);
                      const count = Math.max(1, Math.min(prev[index].count + d, prev[index].count + left));
                      return prev.map((p, i) => (i === index ? { ...p, count } : p));
                    })
                  }
                />
                <View style={{ flex: 1 }}>
                  <TextField
                    value={part.dateText}
                    onChangeText={(text) => {
                      setPart(index, (p) => ({ ...p, dateText: text }));
                      setInvalid(false);
                    }}
                    placeholder="JJ/MM/AAAA"
                    keyboardType="numbers-and-punctuation"
                    accessibilityLabel={`Date ${index + 1}`}
                  />
                </View>
                {parts.length > 1 && (
                  <IconButton
                    icon="trash"
                    label={`Retirer la date ${index + 1}`}
                    onPress={() => setParts((prev) => prev && prev.filter((_, i) => i !== index))}
                  />
                )}
              </View>
            ))}
          </ScrollView>
          {rest > 0 && <Hint>{`Encore ${formatNumber(rest)} sans date.`}</Hint>}
          {invalidText}
          {canAddLine && <Button title="Une autre date" icon="add" variant="secondary" onPress={addLine} />}
          <Button
            title={`Ajouter ${formatNumber(bought)} au stock`}
            icon="cart-add"
            feedback={false}
            onPress={() => addParts(parts)}
          />
        </>
      ) : (
        <>
          <ExpiryDateField value={dateText} onChange={changeDate} />
          {invalidText}
          <Button title="Ajouter au stock" icon="cart-add" feedback={false} onPress={addAll} />
          <Button
            title="Sans date"
            variant="secondary"
            feedback={false}
            onPress={() => onDone([{ quantity: bought, expires_at: null }])}
          />
          {bought >= 2 && (
            <Button
              title="Pas tous la même date ?"
              icon="calendar"
              variant="secondary"
              onPress={() =>
                setParts([
                  { count: bought - 1, dateText },
                  { count: 1, dateText: '' },
                ])
              }
            />
          )}
        </>
      )}
      <Button title="Annuler" variant="ghost" feedback="close" onPress={onClose} />
    </ModalCard>
  );
}
