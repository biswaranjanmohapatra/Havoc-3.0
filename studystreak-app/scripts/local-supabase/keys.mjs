// Generates a JWT secret plus anon/service_role keys for the local stack. Local use only.
import crypto from 'node:crypto';
import fs from 'node:fs';

const file = new URL('./.local-keys.json', import.meta.url);
if (fs.existsSync(file)) {
  process.stdout.write(fs.readFileSync(file, 'utf8'));
  process.exit(0);
}
const secret = crypto.randomBytes(32).toString('hex');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (payload) => {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}`;
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
};
const exp = Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600;
const keys = {
  jwtSecret: secret,
  anonKey: sign({ role: 'anon', iss: 'supabase-local', exp }),
  serviceKey: sign({ role: 'service_role', iss: 'supabase-local', exp }),
};
fs.writeFileSync(file, JSON.stringify(keys, null, 2));
process.stdout.write(JSON.stringify(keys, null, 2));
