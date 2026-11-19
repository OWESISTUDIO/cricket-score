import { describe, expect, it } from 'vitest';
import { failureText } from '../src/camera/failureText';

describe('go-live failure text', () => {
  it('never shows the raw reason, and says what to do', () => {
    expect(failureText('Camera nahi khula: java.lang.RuntimeException: Fail to connect to camera service')).toBe(
      'Camera nahi khula. App band karke dobara kholein.',
    );
    expect(failureText('Stream key ghalat hai')).toBe('Stream key ghalat hai');
    expect(failureText('Connection refused')).toMatch(/^Server tak pohanch nahi/);
    expect(failureText('java.net.SocketTimeoutException: timeout')).toMatch(/Internet check/);
    expect(failureText('Endpoint malformed, should be: rtmp://ip:port/appname/streamname')).toMatch(/URL/);
    expect(failureText('Something odd 0x2f')).toBe('Live ruk gaya. Internet aur stream key check karke dobara koshish karein.');
    for (const raw of ['Connection refused', 'Endpoint malformed', 'weird']) expect(failureText(raw)).not.toContain(raw);
  });
});
