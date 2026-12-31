/* MECHA-CORE rules engine: public entry. Pure logic, no DOM, no timers.
   Controllers (G.ctl.p / G.ctl.e) answer decisions; G.fx receives presentation events. */
import { loadCards, CARDS } from './cards.js';
import { PFX } from './protocols.js';
import { installExpansion } from './expansion.js';
import { setupOpps } from './opponents.js';

export * from './cards.js';
export * from './state.js';
export * from './turn.js';
export * from './board.js';
export * from './attack.js';
export * from './damage.js';
export * from './protocols.js';
export * from './commands.js';
export * from './expansion.js';
export * from './armor.js';
export * from './ai.js';
export * from './think.js';
export * from './opponents.js';

let ready = false;
export function initEngine(data) {
  if (ready) return;
  ready = true;
  installExpansion();
  loadCards(data);
  for (const id in PFX) if (CARDS[id] && PFX[id].set && PFX[id].set.trig) CARDS[id].setTrig = PFX[id].set.trig;
  setupOpps();
}
