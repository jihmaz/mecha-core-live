/* one swappable random source for everything outside a match (drafts, packs, rewards), so tests can seed it */
let source = Math.random;
export const rnd = () => source();
export function setRandom(fn) {
  source = fn || Math.random;
}
