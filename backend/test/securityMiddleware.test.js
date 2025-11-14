import { jest } from '@jest/globals';

const loadMiddleware = async () => {
  jest.resetModules();
  return await import('../middleware/security.js');
};

describe('security middleware - enforceHttps', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('redirects insecure GET requests when HTTPS is enforced', async () => {
    process.env.ENFORCE_HTTPS = 'true';
    process.env.TRUST_PROXY = 'true';

    const { enforceHttps } = await loadMiddleware();

    const req = {
      method: 'GET',
      headers: {
        host: 'example.com'
      },
      secure: false,
      originalUrl: '/test'
    };
    const res = {
      redirect: jest.fn()
    };
    const next = jest.fn();

    enforceHttps(req, res, next);

    expect(res.redirect).toHaveBeenCalledWith(301, 'https://example.com/test');
    expect(next).not.toHaveBeenCalled();
  });

  it('allows secure requests to continue', async () => {
    process.env.ENFORCE_HTTPS = 'true';
    process.env.TRUST_PROXY = 'true';

    const { enforceHttps } = await loadMiddleware();

    const req = {
      method: 'GET',
      secure: true
    };
    const res = {
      redirect: jest.fn()
    };
    const next = jest.fn();

    enforceHttps(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('returns 403 for insecure POST when HTTPS is enforced', async () => {
    process.env.ENFORCE_HTTPS = 'true';
    process.env.TRUST_PROXY = 'true';

    const { enforceHttps } = await loadMiddleware();

    const statusMock = jest.fn().mockReturnThis();
    const jsonMock = jest.fn();

    const req = {
      method: 'POST',
      headers: {
        host: 'example.com'
      },
      secure: false,
      originalUrl: '/api/data'
    };
    const res = {
      status: statusMock,
      json: jsonMock
    };
    const next = jest.fn();

    enforceHttps(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith({
      success: false,
      error: 'HTTPS_REQUIRED',
      message: 'HTTPS is required for this endpoint'
    });
    expect(next).not.toHaveBeenCalled();
  });
});

