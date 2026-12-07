import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { space, useColors } from './tokens';

/**
 * A bottom sheet over a dimmed screen, in the app's card language. The frame avoids the
 * keyboard: a sheet with a text field (the team picker, say) rides up above the keys
 * instead of being covered by them, and stays fully usable while typing.
 */
export function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,10,12,0.55)' }}>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
          <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space(5), paddingBottom: space(6), width: '100%', maxWidth: 520, alignSelf: 'center' }}>{children}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
