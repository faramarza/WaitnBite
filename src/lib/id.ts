let counter = 0;

/** Collision-resistant enough for local records; not a security token. */
export function createId(prefix = 'id'): string {
  counter = (counter + 1) % 100_000;
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${random}`;
}
