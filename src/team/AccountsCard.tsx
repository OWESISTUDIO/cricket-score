import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { connectFacebook, connectYouTube, disconnectFacebook, disconnectYouTube, facebookSaved, youTubeAccount } from '@/accounts/auth';
import { accountText } from '@/accounts/errors';
import type { FbTarget } from '@/accounts/facebookApi';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { LiveSetup } from '@/camera/LiveSetup';
import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { Card } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { radius, space, useColors } from '@/ui/tokens';

/** App settings: is YouTube / Facebook connected, connect or remove, and where live goes. */
export function AccountsCard() {
  const c = useColors();
  const [yt, setYt] = useState<string | null>(null);
  const [fb, setFb] = useState<FbTarget[]>([]);
  const [busy, setBusy] = useState<'yt' | 'fb' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [keys, setKeys] = useState<StreamKeys | null>(null);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [edit, setEdit] = useState(false);

  useEffect(() => {
    void youTubeAccount().then(setYt);
    void facebookSaved().then(setFb);
    void loadStreamKeys().then(async (k) => {
      setKeys(k);
      setPlan(await loadPlan({ youtube: !!k.youtube.trim(), facebook: !!k.facebook.trim() }));
    });
  }, []);

  const run = async (which: 'yt' | 'fb', job: () => Promise<void>) => {
    setBusy(which);
    setNote(null);
    try {
      await job();
    } catch (e) {
      setNote(accountText(which === 'yt' ? 'YouTube' : 'Facebook', e));
    } finally {
      setBusy(null);
    }
  };

  const row = (icon: 'logo-youtube' | 'logo-facebook', colour: string, name: string, who: string | null, connect: () => void, remove: () => void, b: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Ionicons name={icon} size={26} color={colour} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800' }}>{name}</Text>
        <Text style={{ color: who ? c.good : c.muted, fontSize: 13 }} numberOfLines={1}>
          {who ? `Juda hua: ${who}` : 'Juda nahi'}
        </Text>
      </View>
      {b ? (
        <ActivityIndicator color={c.primary} />
      ) : who ? (
        <Pressable onPress={remove} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface2 }}>
          <Text style={{ fontWeight: '700' }}>Hatayein</Text>
        </Pressable>
      ) : (
        <Pressable onPress={connect} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.primary }}>
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Jorein</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <Card style={{ gap: space(2) }}>
      <Text style={{ fontWeight: '800', fontSize: 17 }}>YouTube aur Facebook</Text>
      {row('logo-youtube', '#FF0000', 'YouTube', yt, () => void run('yt', async () => setYt(await connectYouTube())), () => void run('yt', async () => {
        await disconnectYouTube();
        setYt(null);
      }), busy === 'yt')}
      {row('logo-facebook', '#1877F2', 'Facebook', fb.length ? fb.map((t) => t.name).join(', ') : null, () => void run('fb', async () => setFb((await connectFacebook()) ?? [])), () => void run('fb', async () => {
        await disconnectFacebook();
        setFb([]);
      }), busy === 'fb')}
      {note ? <Text style={{ color: c.danger }}>{note}</Text> : null}
      <Pressable onPress={() => setEdit(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: c.surface2, marginTop: space(2) }}>
        <Ionicons name="options" size={20} color={c.primary} />
        <Text style={{ flex: 1, fontWeight: '700' }}>Live kahan jaye, privacy, quality, rukh</Text>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Pressable>
      <Modal visible={edit} transparent animationType="fade" onRequestClose={() => setEdit(false)}>
        {keys && plan ? (
          <LiveSetup
            keys={keys}
            plan={plan}
            title=""
            onClose={() => setEdit(false)}
            onSave={async (k, pl) => {
              await saveStreamKeys(k);
              await savePlan(pl);
              setKeys(k);
              setPlan(pl);
              setEdit(false);
              void youTubeAccount().then(setYt);
              void facebookSaved().then(setFb);
            }}
          />
        ) : null}
      </Modal>
    </Card>
  );
}
