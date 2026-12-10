/** Constant-time string compare. No Node builtins: the read path stays free of node:*. */
export function timingSafeSecretEqual(left: string, right: string): boolean {
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i++) {
    const a = i < left.length ? left.charCodeAt(i) : 0;
    const b = i < right.length ? right.charCodeAt(i) : 0;
    diff |= a ^ b;
  }
  return diff === 0;
}
