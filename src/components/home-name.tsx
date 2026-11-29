import { useState } from 'react';
import { Text, View } from 'react-native';

import { withFeedback } from '@/lib/feedback';
import { capitalize } from '@/lib/text';
import { getHomeName, HOME_NAME_MAX, homeTitle, setHomeName, useHomeName } from '@/lib/home-name';
import { Button, Hint, ModalCard, TextField } from '@/ui/components';
import { colors, fonts, spacing } from '@/ui/theme';

/** Typing « Chez … »: empty = « Chez moi » again. Opened from Réglages › Accueil. */
export function HomeNameModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [value, setValue] = useState(getHomeName);
  // Starts from the saved name on every open (adjusted during render, no effect)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setValue(getHomeName());
  }

  const save = withFeedback('success', () => {
    setHomeName(value);
    onClose();
  });

  return (
    <ModalCard
      visible={visible}
      title="Chez qui ?"
      subtitle="Ton prénom (ou celui de la maison) s’affiche en haut de l’accueil."
      onClose={onClose}
      avoidKeyboard>
      <TextField
        value={value}
        // No leading spaces: they would take room in the 20 characters
        onChangeText={(text) => setValue(text.trimStart())}
        placeholder="moi"
        maxLength={HOME_NAME_MAX}
        autoCapitalize="words"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <Hint>{`Aperçu : « ${homeTitle(capitalize(value))} » · ${value.length}/${HOME_NAME_MAX}`}</Hint>
      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end', marginTop: spacing.md }}>
        <Button title="Annuler" variant="ghost" feedback="close" onPress={onClose} />
        <Button title="Enregistrer" feedback={false} onPress={save} />
      </View>
    </ModalCard>
  );
}

/** Home screen header title « Chez … » (changed in Réglages › Accueil). */
export function HomeTitle() {
  return (
    <Text
      style={{ fontFamily: fonts.bold, fontSize: 26, color: colors.text }}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      accessibilityRole="header">
      {homeTitle(useHomeName())}
    </Text>
  );
}
