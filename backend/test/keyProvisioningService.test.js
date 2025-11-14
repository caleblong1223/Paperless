import crypto from 'crypto';

import keyProvisioningService from '../services/keyProvisioningService.js';

describe('KeyProvisioningService (without DB)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('generates AES keys of 32 bytes', () => {
    const key = keyProvisioningService.generateAesKey();
    expect(key).toBeInstanceOf(Buffer);
    expect(key.length).toBe(32);
  });

  it('throws when wrapping without configured public key', () => {
    expect(() => keyProvisioningService.wrapKey(crypto.randomBytes(32))).toThrow(
      'KEY_WRAPPING_PUBLIC_KEY env not configured'
    );
  });

  it('throws when unwrapping without configured private key', () => {
    expect(() => keyProvisioningService.unwrapKey(Buffer.alloc(0))).toThrow(
      'KEY_WRAPPING_PRIVATE_KEY env not configured'
    );
  });
});

