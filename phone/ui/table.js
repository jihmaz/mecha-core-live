/* Where everything lies on the upright deck, in rem from the middle line. The deck picture (field/pd.webp, field/pn.webp) was rendered
   from straight above with these same numbers, so the outlines in it and the cards on it agree. The far half mirrors the near one. */
export const CW = 5.8, CH = 6.6, MW = 12.6, MH = 20.8;
const X = { W: 9.7, A: 16, S: -9.7, H: -16, scrap: -16, M: 0 };
export function place(pid, t, i) {
  const s = pid === 'p' ? 1 : -1;
  if (t === 'M') return [0, s * 11.8];
  return [X[t], s * (4.7 + 7.1 * (t === 'scrap' ? 2 : i))];
}
export const at = (x, y) => `left:${x}rem;top:${y}rem`;
/* a card with an edge and the shadow it throws */
export const solid = (html) => `<i class="sd"></i><i class="ed"></i><div class="tp">${html}</div>`;
