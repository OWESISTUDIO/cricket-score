import { Group, Row } from '@/ui/SettingsKit';

/** In a browser, accounts are connected in the phone app. */
export function AccountsGroup() {
  return (
    <Group title="YouTube aur Facebook" footer="Account sirf phone ki app mein judta hai. Browser se scoring, live score link aur OBS overlay chalte hain.">
      <Row first icon="logo-youtube" colour="#FF0000" title="YouTube" sub="Phone ki app mein jorein" />
      <Row icon="logo-facebook" colour="#1877F2" title="Facebook" sub="Phone ki app mein jorein" />
    </Group>
  );
}
