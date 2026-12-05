import { parseBinding } from './parseBinding';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

assert(JSON.stringify(parseBinding({ ok: 1 })) === JSON.stringify({ ok: 1 }), 'object passthrough');
assert(JSON.stringify(parseBinding('{"a":2}')) === JSON.stringify({ a: 2 }), 'string json');
let threw = false;
try {
  parseBinding(null);
} catch (e: any) {
  threw = /empty binding/.test(String(e?.message || e));
}
assert(threw, 'null throws');

console.log('parseBinding.spec: ok');