export function normalizePhone(value) {
  if (typeof value !== 'string') return undefined;

  const input = value.trim();
  if (!/^\+?\d+(?:[ -]+\d+)*$/.test(input)) return undefined;

  const compact = input.replace(/[ -]/g, '');
  const match = /^(?:0|\+92|0092)(3\d{9})$/.exec(compact);
  return match ? `+92${match[1]}` : undefined;
}
