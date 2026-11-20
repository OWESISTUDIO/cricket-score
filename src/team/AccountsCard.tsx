import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';
import { connectFacebook, connectYouTube, disconnectFacebook, disconnectYouTube, facebookSaved, youTubeAccount } from '@/accounts/auth';
import { accountText } from '@/accounts/errors';
import type { FbTarget } from '@/accounts/facebookApi';
import { loadPlan, savePlan, type LivePlan } from '@/accounts/plan';
import { LiveSetup } from '@/camera/LiveSetup';
import { loadStreamKeys, saveStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { Group, Row, RowButton } from '@/ui/SettingsKit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

const where = (r: LivePlan['youtube']) => (r === 'account' ? 'Account se' : r === 'key' ? 'Stream key' : 'Band');

/** Settings: YouTube and Facebook connected or not (connect / remove), and where live goes. */
export function AccountsGroup() {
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

  const action = (which: 'yt' | 'fb', joined: boolean, connect: () => void, remove: () => void) =>
    busy === which ? <ActivityIndicator color={c.primary} /> : joined ? <RowButton label="Hatayein" tone="plain" onPress={remove} /> : <RowButton label="Jorein" onPress={connect} />;

  return (
    <>
      <Group title="YouTube aur Facebook" {...(note ? {} : { footer: 'Account jorne se bina stream key ke live hota hai. Login sirf is phone mein rehta hai.' })}>
        <Row
          first
          icon="logo-youtube"
          colour="#FF0000"
          title="YouTube"
          sub={yt ? `Juda hua · ${yt}` : 'Juda nahi'}
          right={action('yt', !!yt, () => void run('yt', async () => setYt(await connectYouTube())), () => void run('yt', async () => {
            await disconnectYouTube();
            setYt(null);
          }))}
        />
        <Row
          icon="logo-facebook"
          colour="#1877F2"
          title="Facebook"
          sub={fb.length ? `Juda hua · ${fb.map((t) => t.name).join(', ')}` : 'Juda nahi'}
          right={action('fb', fb.length > 0, () => void run('fb', async () => setFb((await connectFacebook()) ?? [])), () => void run('fb', async () => {
            await disconnectFacebook();
            setFb([]);
          }))}
        />
        <Row icon="options-outline" colour="#6C4BD8" title="Live kahan jaye" sub={plan ? `YouTube: ${where(plan.youtube)} · Facebook: ${where(plan.facebook)}` : undefined} onPress={() => setEdit(true)} />
      </Group>
      {note ? (
        <View style={{ marginTop: -space(4), marginBottom: space(6), marginHorizontal: space(1) }}>
          <Text style={{ color: c.danger, fontSize: 13 }}>{note}</Text>
        </View>
      ) : null}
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
    </>
  );
}
