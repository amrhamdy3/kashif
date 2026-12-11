#!/usr/bin/env node
/**
 * Generates the VAPID key pair the worker signs push messages with.
 *
 *   node vapid-keys.mjs
 *
 * Run it once per deployment. The public key goes in wrangler.toml (it is public
 * by design: every browser needs it to subscribe). The private key goes into a
 * Worker secret and never into the repository, a chat, or a config file:
 *
 *   npx wrangler secret put VAPID_PRIVATE_KEY
 *
 * Rotating the pair invalidates every existing subscription: devices have to
 * turn alerts off and on again. That is the cost of a rotation, not a bug.
 */
const { webcrypto } = await import('node:crypto');
const subtle = webcrypto.subtle;

const b64u = (bytes) => Buffer.from(bytes).toString('base64url');

const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await subtle.exportKey('jwk', pair.privateKey);
const publicPoint = new Uint8Array(65);
publicPoint[0] = 4;
publicPoint.set(Buffer.from(jwk.x, 'base64url'), 1);
publicPoint.set(Buffer.from(jwk.y, 'base64url'), 33);

const publicKey = b64u(publicPoint);
const privateKey = jwk.d;

console.log('');
console.log('VAPID public key  (put in wrangler.toml under [vars], safe to publish):');
console.log(`  VAPID_PUBLIC_KEY = "${publicKey}"`);
console.log('');
console.log('VAPID private key (a secret, never in the repository or in a chat):');
console.log('  npx wrangler secret put VAPID_PRIVATE_KEY');
console.log(`  ${privateKey}`);
console.log('');
console.log(`Lengths: public ${publicPoint.length} bytes, private ${Buffer.from(privateKey, 'base64url').length} bytes.`);
