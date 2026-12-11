import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import {
  encryptSecret,
  decryptSecret,
  verifyTelegramWebhookSecret,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  generateTelegramWebhookSecret,
  generateDeveloperApiKey,
  hashPassword,
  verifyPassword,
  sha256Hex,
} from './crypto';

const TEST_KEY = crypto.randomBytes(32).toString('hex');
const OTHER_KEY = crypto.randomBytes(32).toString('hex');

describe('AES-256-GCM Secret Encryption', () => {
  it('encrypts and decrypts BotFather tokens accurately', () => {
    const token = '7123456789:AAH_sample_secure_bot_token_for_unit_test';
    const enc = encryptSecret(token, TEST_KEY);
    assert.ok(enc.startsWith('v1:'));
    assert.notEqual(enc, token);
    assert.equal(decryptSecret(enc, TEST_KEY), token);
  });

  it('produces unique ciphertexts for identical plaintexts (random IV)', () => {
    const a = encryptSecret('same-secret', TEST_KEY);
    const b = encryptSecret('same-secret', TEST_KEY);
    assert.notEqual(a, b);
    assert.equal(decryptSecret(a, TEST_KEY), 'same-secret');
    assert.equal(decryptSecret(b, TEST_KEY), 'same-secret');
  });

  it('rejects tampered ciphertext or auth tags', () => {
    const enc = encryptSecret('bot-secret-value', TEST_KEY);
    const parts = enc.split(':');
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith('00') ? 'ff' : '00');
    assert.throws(() => decryptSecret(parts.join(':'), TEST_KEY));
  });

  it('rejects decryption with wrong key', () => {
    const enc = encryptSecret('bot-secret-value', TEST_KEY);
    assert.throws(() => decryptSecret(enc, OTHER_KEY));
  });

  it('rejects malformed encryption keys', () => {
    assert.throws(() => encryptSecret('hello', 'too-short'));
  });
});

describe('Telegram Webhook Secret Verification', () => {
  it('verifies matching cryptographic secret tokens', () => {
    const secret = generateTelegramWebhookSecret();
    assert.match(secret, /^[A-Za-z0-9_-]+$/);
    assert.equal(verifyTelegramWebhookSecret(secret, secret), true);
  });

  it('rejects mismatched, empty, or truncated secrets', () => {
    const secret = generateTelegramWebhookSecret();
    assert.equal(verifyTelegramWebhookSecret(secret + 'x', secret), false);
    assert.equal(verifyTelegramWebhookSecret(secret.slice(0, -1), secret), false);
    assert.equal(verifyTelegramWebhookSecret('', secret), false);
    assert.equal(verifyTelegramWebhookSecret(undefined, secret), false);
  });
});

describe('Razorpay HMAC-SHA256 Signature Verification', () => {
  it('validates real HMAC-SHA256 payment signatures', () => {
    const secret = 'rzp_live_secret_unit_test';
    const orderId = 'order_Q1234567890';
    const paymentId = 'pay_Q9876543210';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, validSig, secret), true);
    assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, 'bad_sig', secret), false);
  });

  it('validates webhook body HMAC signatures', () => {
    const secret = 'whsec_test_123';
    const body = JSON.stringify({ event: 'payment.captured' });
    const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
    assert.equal(verifyRazorpayWebhookSignature(body, sig, secret), true);
    assert.equal(verifyRazorpayWebhookSignature(body + ' ', sig, secret), false);
  });
});

describe('Developer API Keys & Password Hashing', () => {
  it('generates bdk_live_ API keys with matching SHA-256 hash', () => {
    const key = generateDeveloperApiKey();
    assert.ok(key.plaintextKey.startsWith('bdk_live_'));
    assert.equal(key.keyHash, sha256Hex(key.plaintextKey));
  });

  it('hashes and verifies passwords via scrypt', () => {
    const hash = hashPassword('Str0ng!Pass#2026');
    assert.equal(verifyPassword('Str0ng!Pass#2026', hash), true);
    assert.equal(verifyPassword('wrong-password', hash), false);
  });
});
