// Fills the event with a realistic FAKE tournament, to preview the site:
// R1–R3 scores + lineups, auto-paired R2/R3 (same engine as the app),
// playoffs from the standings, and a Live feed. Clear it afterwards with
// More → Danger zone → Reset event (or `npm run reset:event`).
//   npm run demo:fill            refuses if any real scores exist
//   npm run demo:fill -- --force overwrite anyway
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { tieResult } from "../lib/tournament/tie.js";
import { computeStandings } from "../lib/tournament/standings.js";
import { pairSwissRound, isSwissComplete } from "../lib/tournament/swiss.js";
import { resolveSource } from "../lib/tournament/playoffs.js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// Seeded RNG so a re-run gives the same tournament.
let seed = 20261203;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const teams = check(await db.from("teams").select("*").order("sort"));
const players = check(await db.from("players").select("*").order("sort"));
let matches = check(await db.from("matches").select("*").order("sort"));

if (!process.argv.includes("--force") && matches.some((m) => tieResult(m).status !== "pending")) {
  console.error("✗ Some ties already have scores. Reset the event first, or pass --force.");
  process.exit(1);
}

// Hidden team strength → who tends to win a set.
const strength = new Map(teams.map((t) => [t.id, 0.6 + rnd() * 0.8]));
const nameOf = (id) => teams.find((t) => t.id === id)?.name ?? "TBD";

/** A legal set score for race/cap: [a, b]. */
function setScore(aId, bId, race, cap) {
  const pa = strength.get(aId) / (strength.get(aId) + strength.get(bId));
  const aWins = rnd() < pa;
  const r = rnd();
  let w, l;
  if (r < 0.72) {
    w = race;
    l = Math.floor(3 + rnd() * (race - 4)); // 3 … race-2
  } else if (r < 0.9) {
    w = race + 1 + Math.floor(rnd() * (cap - race - 1)); // deuce, win by 2
    l = w - 2;
  } else {
    w = cap;
    l = cap - 1; // hard cap
  }
  return aWins ? [w, l] : [l, w];
}

/** Three pairs from a team's 6 players, different mix each stage. */
function lineupsFor(teamId, stageIdx) {
  const roster = players.filter((p) => p.team_id === teamId).map((p) => p.id);
  const orders = [
    [0, 1, 2, 3, 4, 5],
    [0, 2, 1, 4, 3, 5],
    [0, 3, 1, 5, 2, 4],
    [0, 4, 1, 3, 2, 5],
    [0, 5, 1, 2, 3, 4],
  ];
  const o = orders[stageIdx % orders.length];
  return [0, 1, 2].map((i) => [roster[o[2 * i]], roster[o[2 * i + 1]]].filter(Boolean));
}

const logs = [];
let clock = Date.parse("2026-12-03T10:00:00Z"); // 3:30 PM IST
const tick = (min) => new Date((clock += min * 60_000)).toISOString();

async function play(m, stageIdx) {
  const patch = { lineups: {}, updated_by: "Demo data", is_live: false };
  const la = lineupsFor(m.team_a_id, stageIdx);
  const lb = lineupsFor(m.team_b_id, stageIdx);
  ["c1", "c2", "c3"].forEach((c, i) => {
    const [a, b] = setScore(m.team_a_id, m.team_b_id, m.race_to, m.cap);
    patch[`${c}_a`] = a;
    patch[`${c}_b`] = b;
    patch.lineups[c] = { a: la[i], b: lb[i] };
  });
  const row = check(await db.from("matches").update(patch).eq("id", m.id).select().single());
  Object.assign(m, row);

  const r = tieResult(m);
  const A = nameOf(m.team_a_id);
  const B = nameOf(m.team_b_id);
  const actor = pick(["Shub", "Organiser", "Scorer · Court desk"]);
  logs.push({ kind: "live", match_id: m.id, message: `On court now: ${A} v ${B}`, actor, created_at: tick(1) });
  r.courts.forEach((c) =>
    logs.push({ kind: "score", match_id: m.id, message: `Court ${c.number}: ${A} ${c.a}–${c.b} ${B}`, actor, created_at: tick(3) })
  );
  const [w, l] = r.winnerSide === "a" ? [A, B] : [B, A];
  const [sw, sl] = r.winnerSide === "a" ? [r.setsA, r.setsB] : [r.setsB, r.setsA];
  logs.push({
    kind: "result",
    match_id: m.id,
    message: `${w} beat ${l} ${sw}–${sl}${m.stage === "playoff" ? ` in ${m.label.split(" (")[0]}` : ""}`,
    actor,
    created_at: tick(1),
  });
}

// Swiss rounds
for (const round of [1, 2, 3]) {
  const list = matches.filter((m) => m.stage === "swiss" && m.round === round).sort((a, b) => a.sort - b.sort);
  if (round > 1) {
    const { pairs } = pairSwissRound(teams, matches, round);
    for (const [i, m] of list.entries()) {
      const row = check(
        await db
          .from("matches")
          .update({ team_a_id: pairs[i][0], team_b_id: pairs[i][1], pairing_locked: true, updated_by: "Auto-pairing" })
          .eq("id", m.id)
          .select()
          .single()
      );
      Object.assign(m, row);
    }
    logs.push({
      kind: "pairing",
      message: `Round ${round} pairings are out: ${list.map((m) => `${nameOf(m.team_a_id)} v ${nameOf(m.team_b_id)}`).join(" · ")}`,
      actor: "Auto-pairing",
      created_at: tick(2),
    });
  }
  for (const m of list) await play(m, round - 1);
  console.log(`✓ Round ${round}`);
}

// Playoffs, in bracket order
for (const [idx, id] of ["PL-Q1", "PL-EL", "PL-Q2", "PL-GF"].entries()) {
  const m = matches.find((x) => x.id === id);
  const ctx = { standings: computeStandings(teams, matches), matches, swissComplete: isSwissComplete(matches) };
  const a = resolveSource(m.a_source, ctx);
  const b = resolveSource(m.b_source, ctx);
  if (!a || !b) throw new Error(`Couldn't resolve ${id}`);
  const row = check(
    await db
      .from("matches")
      .update({ team_a_id: a, team_b_id: b, pairing_locked: true, updated_by: "Auto-pairing" })
      .eq("id", id)
      .select()
      .single()
  );
  Object.assign(m, row);
  logs.push({ kind: "pairing", match_id: id, message: `${m.label.split(" (")[0]}: ${nameOf(a)} v ${nameOf(b)}`, actor: "Auto-pairing", created_at: tick(2) });
  await play(m, 3 + idx);
  console.log(`✓ ${m.label.split(" (")[0]}`);
}

check(await db.from("activity_log").insert(logs));
const champ = tieResult(matches.find((m) => m.id === "PL-GF")).winnerId;
console.log(`✓ ${logs.length} feed entries. Champion (demo): ${nameOf(champ)}`);
console.log("Clear it with More → Danger zone → Reset event, or `npm run reset:event`.");
