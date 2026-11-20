import { describe, expect, it } from 'vitest';
import { failureText } from '../src/camera/failureText';

describe('go-live failure text', () => {
  it('never shows the raw reason, and says what to do', () => {
    expect(failureText('Camera did not open: java.lang.RuntimeException: Fail to connect to camera service')).toBe('Camera did not open. Close the app and open it again.');
    expect(failureText('Add a stream key for YouTube or Facebook in Settings first')).toBe('Add a stream key for YouTube or Facebook in Settings first');
    expect(failureText('Connection refused')).toMatch(/^Could not reach the server/);
    expect(failureText('java.net.SocketTimeoutException: timeout')).toMatch(/Check your internet/);
    expect(failureText('Endpoint malformed, should be: rtmp://ip:port/appname/streamname')).toMatch(/address/);
    expect(failureText('Something odd 0x2f')).toBe('The live stopped. Check your internet and stream key, then try again.');
    for (const raw of ['Connection refused', 'Endpoint malformed', 'weird']) expect(failureText(raw)).not.toContain(raw);
  });
});
