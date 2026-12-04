// Long names shrink a step instead of being cut with "…"; pair with the
// `text-fit` utility (globals.css) so they wrap onto a second line.
//   fitSize("Smash Masters (Haider)", ["text-base", "text-[15px]", "text-sm"])
// Steps down at `mid` / `small` characters, or when a single word is long
// (a long word can't wrap, so it needs the smaller size to fit).
export function fitSize(text, [base, mid, small], { mid: midAt = 14, small: smallAt = 22, word = 11 } = {}) {
  const t = String(text ?? "");
  const longestWord = Math.max(0, ...t.split(/\s+/).map((w) => w.length));
  if (t.length > smallAt || longestWord > word) return small;
  if (t.length > midAt || longestWord > word - 2) return mid;
  return base;
}
