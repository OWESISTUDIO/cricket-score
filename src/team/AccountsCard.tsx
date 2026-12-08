import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';
import { connectFacebook, connectYouTube, disconnectFacebook, disconnectYouTube, facebookSaved, youTubeAccount } from '@/accounts/auth';
import { accountText, AccountError } from '@/accounts/errors';
import { isFbTargetExpired, type FbTarget } from '@/accounts/facebookApi';
import { loadPlan, type LivePlan } from '@/accounts/plan';
import { saveLiveSetup } from '@/accounts/saveSetup';
import { LiveSetup } from '@/camera/LiveSetup';
import { loadStreamKeys, type StreamKeys } from '@/store/streamKeys';
import { Group, Row, RowButton } from '@/ui/SettingsKit';
import { Text } from '@/ui/Text';
import { space, useColors } from '@/ui/tokens';

const where = (r: LivePlan['youtube']) => (r === 'account' ? 'Account' : r === 'key' ? 'Stream key' : 'Off');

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
    void facebookSaved().then((list) => {
      setFb(list);
      if (list.some(isFbTargetExpired)) setNote(accountText('Facebook', new AccountError('expired')));
    });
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
    busy === which ? <ActivityIndicator color={c.primary} /> : joined ? <RowButton label="Remove" tone="plain" onPress={remove} /> : <RowButton label="Connect" onPress={connect} />;

  return (
    <>
      <Group title="Accounts">
        <Row
          first
          icon="logo-youtube"
          colour="#FF0000"
          title="YouTube"
          sub={yt ?? 'Not connected'}
          right={action('yt', !!yt, () => void run('yt', async () => setYt(await connectYouTube())), () => void run('yt', async () => {
            await disconnectYouTube();
            setYt(null);
          }))}
        />
        <Row
          icon="logo-facebook"
          colour="#1877F2"
          title="Facebook"
          sub={fb.length ? fb.map((t) => t.name).join(', ') : 'Not connected'}
          right={action('fb', fb.length > 0, () => void run('fb', async () => {
            const result = await connectFacebook();
            setFb(result?.targets ?? []);
            if (result?.pagesError) setNote(accountText('Facebook', result.pagesError));
          }), () => void run('fb', async () => {
            await disconnectFacebook();
            setFb([]);
          }))}
        />
        <Row icon="options-outline" colour="#6C4BD8" title="Go live to" sub={plan ? `YouTube: ${where(plan.youtube)} · Facebook: ${where(plan.facebook)}` : undefined} onPress={() => setEdit(true)} />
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
              const { keysWarning } = await saveLiveSetup(k, pl);
              setKeys(k);
              setPlan(pl);
              setEdit(false);
              if (keysWarning) setNote(keysWarning);
              void youTubeAccount().then(setYt);
              void facebookSaved().then(setFb);
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}
