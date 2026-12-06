import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTeamChat, type ChatRole, type TeamChatHandle } from '@/live/teamChat';
import { Text, TextInput } from '@/ui/Text';
import { radius, useColors } from '@/ui/tokens';

const timeOf = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Private team chat: scorer <-> camera phone for this match only. Viewers never see
 * it and it never appears on the stream overlay — it rides its own MQTT topic
 * (see src/live/teamChat.ts), separate from the score snapshot and the public card.
 */
export function TeamChatPanel({ chat, active = true }: { chat: TeamChatHandle; active?: boolean }) {
  const c = useColors();
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  // Callback ref: the RN ScrollView instance type does not line up with useRef's
  // RefObject under React 19 typings, so keep only the method this panel needs.
  const listRef = useRef<{ scrollToEnd: (options?: { animated?: boolean }) => void } | null>(null);
  const { markRead, messages } = chat;

  // While this panel is on screen, lines arriving are being read — do not count them unread.
  useEffect(() => {
    if (active) markRead();
  }, [active, markRead, messages]);

  const sendNow = () => {
    const result = chat.send(draft);
    if (result === 'ok') {
      setDraft('');
      setNotice(null);
    } else if (result === 'slow') {
      setNotice('Slow down — one message every few seconds.');
    } else if (result === 'offline') {
      setNotice('Not connected yet — try again in a moment.');
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={{ fontWeight: '800', fontSize: 13, color: c.muted }}>Team chat · private</Text>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: chat.connected ? c.good : c.muted }} />
        <Text style={{ fontSize: 12, color: c.muted }}>{chat.connected ? 'Connected' : 'Connecting…'}</Text>
      </View>

      <ScrollView
        ref={(el) => {
          listRef.current = el;
        }}
        nestedScrollEnabled
        style={{ maxHeight: 180, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, backgroundColor: c.surface2 }}
        contentContainerStyle={{ padding: 10, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      >
        {messages.length === 0 ? (
          <Text style={{ color: c.muted, fontSize: 12 }}>No messages yet. Only the scorer and the camera phone see this chat — never the viewers, never on the stream.</Text>
        ) : (
          messages.map((m) => {
            const mine = m.from === chat.role;
            return (
              <View key={`${m.from}-${String(m.at)}-${m.text}`} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                <View style={{ maxWidth: '85%', backgroundColor: mine ? c.primary : c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: mine ? '#FFFFFF' : c.muted }}>
                    {m.from === 'scorer' ? 'Scorer' : 'Camera'} · {timeOf(m.at)}
                  </Text>
                  <Text style={{ fontSize: 13, color: mine ? '#FFFFFF' : c.text }}>{m.text}</Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={sendNow}
          placeholder="Message the camera… e.g. replay lo"
          placeholderTextColor={c.muted}
          maxLength={280}
          returnKeyType="send"
          style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: c.text, backgroundColor: c.surface2 }}
        />
        <Pressable
          onPress={sendNow}
          disabled={!draft.trim()}
          style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: c.primary, opacity: draft.trim() ? 1 : 0.5 }}
        >
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Send</Text>
        </Pressable>
      </View>
      {chat.slowDown || notice ? <Text style={{ color: c.danger, fontSize: 12 }}>{notice ?? 'Slow down — one message every few seconds.'}</Text> : null}
    </View>
  );
}

/** Owns the MQTT chat for a code + role and renders the panel for it. */
export function TeamChat({ code, role }: { code: string; role: ChatRole }) {
  const chat = useTeamChat(code || undefined, role);
  if (!code) return null;
  return <TeamChatPanel chat={chat} />;
}
