// @vitest-environment node
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route as Webhook } from '@/routes/lovable/email/auth/webhook';
import { Route as Preview } from '@/routes/lovable/email/auth/preview';

const TEST_KEY = 'synthetic-email-test-key-not-a-real-credential';
const delivery = vi.fn(async () => Response.json({ id: 'synthetic-delivery', success: true }));

beforeEach(() => {
  vi.stubEnv('LOVABLE_API_KEY', TEST_KEY);
  vi.stubEnv('LOVABLE_SEND_URL', 'https://email.example.test/send');
  vi.stubGlobal('fetch', delivery);
  delivery.mockClear();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function webhook(action: string, valid = true) {
  const body = JSON.stringify({ version: '1', type: 'auth', run_id: 'synthetic-run', data: {
    action_type: action, email: 'owner@example.test', old_email: 'old@example.test', new_email: 'owner@example.test',
    url: 'https://orion-hedera.app/wallet?setup=email', token: '654321', site_url: 'https://orion-hedera.app',
  } });
  const timestamp = String(Date.now());
  const signature = 'sha256=' + createHmac('sha256', valid ? TEST_KEY : 'wrong-synthetic-key').update(`${timestamp}.${body}`).digest('hex');
  const handlers = Webhook.options.server?.handlers;
  if (!handlers || typeof handlers === 'function' || typeof handlers.POST !== 'function') throw new Error('Missing email webhook');
  const response = await handlers.POST({ request: new Request('http://localhost/lovable/email/auth/webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-lovable-timestamp': timestamp, 'x-lovable-signature': signature }, body,
  }) } as never);
  if (!(response instanceof Response)) throw new Error('Missing webhook response');
  return response;
}

async function preview(type: string, authorized: boolean) {
  const handlers = Preview.options.server?.handlers;
  if (!handlers || typeof handlers === 'function' || typeof handlers.POST !== 'function') throw new Error('Missing email preview');
  const response = await handlers.POST({ request: new Request('http://localhost/lovable/email/auth/preview', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: `Bearer ${TEST_KEY}` } : {}) }, body: JSON.stringify({ type }),
  }) } as never);
  if (!(response instanceof Response)) throw new Error('Missing preview response');
  return response;
}

// Same requirement as the existing email verification flow; these tests exercise its sending boundary.
describe('A wallet can be verified with an email and restored from its email backup', () => {
  it('An unverified caller cannot trigger an email with an invalid webhook signature', async () => {
    expect((await webhook('signup', false)).status).toBe(401);
    expect(delivery).not.toHaveBeenCalled();
  });
  it('An unauthenticated visitor cannot access an authentication email preview', async () => {
    expect((await preview('signup', false)).status).toBe(401);
    expect(delivery).not.toHaveBeenCalled();
  });
  it.each([
    ['signup', 'An owner receives a confirmation email containing the emailed code and the existing confirmation link'],
    ['magiclink', 'A returning owner receives a sign-in email containing the emailed code and secure sign-in link'],
    ['invite', 'An invited owner receives a working invitation email'],
    ['recovery', 'An owner requesting account recovery receives a recovery link without a promise to reset wallet secrets'],
    ['email_change', 'An owner changing email receives both the old and new addresses in the confirmation'],
    ['reauthentication', 'An owner confirming a sensitive account action receives the verification code'],
  ])('%s: %s', async (action) => {
    const response = await webhook(action);
    expect(response.status).toBe(200);
    const sends = (delivery.mock.calls as unknown as [string, RequestInit][]).filter(([url]) => url === 'https://email.example.test/send');
    expect(sends).toHaveLength(1);
    const call = sends[0]!;
    expect(call[0]).toBe('https://email.example.test/send');
    const sent = JSON.parse(String(call[1].body));
    expect(sent.to).toBe('owner@example.test');
    expect(sent.from).toContain('noreply@orion-hedera.app');
    expect(sent.reply_to).toContain('support@orion-hedera.app');
    expect(sent.sender_domain).toBe('orion-hedera.app');
    expect(sent.html).toContain('ORION');
    if (['signup', 'magiclink', 'reauthentication'].includes(action)) expect(sent.text).toContain('654321');
    if (action !== 'reauthentication') expect(sent.html).toContain('https://orion-hedera.app/wallet?setup=email');
    if (action === 'email_change') { expect(sent.text).toContain('old@example.test'); expect(sent.text).toContain('owner@example.test'); }
    if (action === 'recovery') expect(sent.text).toContain('does not reset your wallet recovery passphrase');
  });
  it('An authorized preview renders the confirmation email without delivering a message', async () => {
    const response = await preview('signup', true);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('123456');
    expect(html).toContain('Confirm email');
    expect(delivery).not.toHaveBeenCalled();
  });
});
