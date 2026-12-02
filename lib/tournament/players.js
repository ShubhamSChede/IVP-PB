import { tieResult } from "./tie.js";

// Tournament-wide player analysis, built from per-court lineups.
// A player only "plays" a set when their name is in that court's lineup, so
// stats are only as complete as the lineups editors entered (see coverage).

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function playerLeaderboard({ teams, players, matches }) {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const blank = (p) => ({
    player: p,
    team: teamById.get(p.team_id) ?? null,
    sets: 0,
    won: 0,
    ptsFor: 0,
    ptsAgainst: 0,
    closeWon: 0,
    closeLost: 0,
    partners: new Set(),
  });
  const stats = new Map(players.map((p) => [p.id, blank(p)]));
  const pairs = new Map();
  let finishedSets = 0;
  let recordedSets = 0;

  for (const m of matches) {
    if (!m.team_a_id || !m.team_b_id) continue;
    for (const c of tieResult(m).courts) {
      if (!c.done) continue;
      finishedSets++;
      const lineup = m.lineups?.[c.key] ?? {};
      let anyRecorded = false;
      for (const side of ["a", "b"]) {
        const ids = (lineup[side] ?? []).filter((id) => stats.has(id));
        if (!ids.length) continue;
        anyRecorded = true;
        const mine = side === "a" ? c.a : c.b;
        const theirs = side === "a" ? c.b : c.a;
        const won = c.winner === side;
        const close = Math.abs(c.a - c.b) <= 2;
        for (const id of ids) {
          const s = stats.get(id);
          s.sets++;
          if (won) s.won++;
          s.ptsFor += mine;
          s.ptsAgainst += theirs;
          if (close) won ? s.closeWon++ : s.closeLost++;
          for (const other of ids) if (other !== id) s.partners.add(other);
        }
        if (ids.length === 2) {
          const k = pairKey(ids[0], ids[1]);
          const p = pairs.get(k) ?? { ids: [ids[0], ids[1]], team: teamById.get(side === "a" ? m.team_a_id : m.team_b_id) ?? null, sets: 0, won: 0, ptsFor: 0, ptsAgainst: 0 };
          p.sets++;
          if (won) p.won++;
          p.ptsFor += mine;
          p.ptsAgainst += theirs;
          pairs.set(k, p);
        }
      }
      if (anyRecorded) recordedSets++;
    }
  }

  const rows = [...stats.values()].map((s) => ({
    ...s,
    lost: s.sets - s.won,
    rate: s.sets ? s.won / s.sets : 0,
    diff: s.ptsFor - s.ptsAgainst,
    partners: s.partners.size,
  }));

  const nameOf = (id) => stats.get(id)?.player.name ?? "?";
  const pairRows = [...pairs.values()]
    .map((p) => ({ ...p, names: p.ids.map(nameOf), rate: p.won / p.sets, diff: p.ptsFor - p.ptsAgainst }))
    .sort((x, y) => y.won - x.won || y.rate - x.rate || y.diff - x.diff);

  return { rows, pairs: pairRows, coverage: { finishedSets, recordedSets } };
}

/** Sort orders for the leaderboard. Players with no sets always go last. */
export const PLAYER_SORTS = {
  won: (x, y) => y.won - x.won || y.rate - x.rate || y.diff - x.diff,
  rate: (x, y) => y.rate - x.rate || y.won - x.won || y.diff - x.diff,
  diff: (x, y) => y.diff - x.diff || y.won - x.won || y.rate - x.rate,
};

export function sortPlayers(rows, by = "won") {
  const cmp = PLAYER_SORTS[by] ?? PLAYER_SORTS.won;
  return [...rows].sort(
    (x, y) =>
      (y.sets > 0) - (x.sets > 0) ||
      cmp(x, y) ||
      (x.team?.sort ?? 0) - (y.team?.sort ?? 0) ||
      (x.player.sort ?? 0) - (y.player.sort ?? 0)
  );
}
