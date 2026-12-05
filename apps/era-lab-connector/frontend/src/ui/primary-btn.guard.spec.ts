import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const login = fs.readFileSync(path.join(root, 'screens', 'LoginScreen.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'ui', 'ui.css'), 'utf8');

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

assert(!/\.login-card\s+button\s*\{[^}]*background\s*:\s*#fff/i.test(login), 'login-card must not force button background #fff');
assert(!login.includes('.login-card button.primary'), 'dead .primary class selector must be gone');
assert(css.includes('.era-btn--primary'), 'primary class required');
assert(/\.era-btn--primary:disabled[\s\S]*color:\s*#34495e/i.test(css), 'disabled primary needs readable dark text');
assert(login.includes('variant="primary"'), 'login submit must use primary variant');

console.log('primary-btn.guard: ok');
