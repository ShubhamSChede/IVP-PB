"use client";

import Link from "next/link";
import Flash from "@/components/ui/Flash";
import Skeleton, { ErrorNote, PageTitle } from "@/components/ui/Skeleton";
import { useState } from "react";
import { computeStandings, swissMatches, tieResult } from "@/lib/tournament";
import { useLiveData } from "@/components/providers/LiveDataProvider";

const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const TOP = 4;

// One big gold parallelogram holding the playoff places. Slanted edges via
// clip-path with a fixed slant, so the angle is the same at any height;
// content is padded past the slant so nothing gets cut.
const SLANT = 26; // px
const PARALLELOGRAM = `polygon(${SLANT}px 0, 100% 0, calc(100% - ${SLANT}px) 100%, 0 100%)`;

function Qual({ rank, onGold = false }) {
  if (rank <= 2)
    return (
      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${onGold ? "bg-on-accent text-accent" : "bg-accent text-on-accent"}`}>Q1</span>
    );
  if (rank <= 4)
    return (
      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${onGold ? "border-on-accent/50 text-on-accent" : "border-accent/60 text-accent-ink"}`}>Elim</span>
    );
  return null;
}

/** Plain rank number, fixed width so columns line up. */
function Rank({ rank, size = "md" }) {
  return (
    <span className={`inline-grid shrink-0 place-items-center tabular-nums font-semibold ${size === "sm" ? "w-8 text-sm" : "w-10 text-lg"}`}>
      {rank}
    </span>
  );
}

// Desktop columns, shared by the gold block and ranks 5–10 so they line up.
const COLS = "md:grid-cols-[2.5rem_minmax(0,1fr)_repeat(7,4.25rem)_3.5rem]";
const PAD = SLANT + 14; // content inset inside the parallelogram (and the table below, to align)

// Twinkling sparkles on the gold block: [position, size, delay].
const SPARKLES = [
  [{ top: "8%", right: "8%" }, 18, "0s"],
  [{ top: "48%", left: "3.5%" }, 12, "1.1s"],
  [{ bottom: "10%", right: "14%" }, 14, "2.2s"],
  [{ top: "14%", left: "44%" }, 10, "3s"],
  [{ bottom: "18%", left: "30%" }, 9, "1.7s"],
];

/** Phones: labelled stat strip under the team name. */
function StatStrip({ r, onGold = false }) {
  const label = onGold ? "text-on-accent/60" : "text-muted";
  const value = onGold ? "text-on-accent" : "text-ink-strong";
  const diffCls = onGold ? value : r.diff > 0 ? "text-accent-ink" : r.diff < 0 ? "text-danger/80" : value;
  // [label, short label for very narrow phones, value, colour]
  const cells = [
    ["Sets", "Sets", `${r.setsWon}-${r.setsLost}`, value],
    ["Pts for", "For", r.ptsFor, value],
    ["Pts ag.", "Agst", r.ptsAgainst, value],
    ["Diff", "Diff", signed(r.diff), diffCls],
  ];
  return (
    <span className="col-start-2 col-end-4 mt-1.5 md:hidden">
      <span className="grid grid-cols-4 gap-1">
        {cells.map(([k, short, v, cls]) => (
          <span key={k} className="min-w-0">
            <span className={`block truncate text-[9.5px] font-semibold uppercase tracking-[0.08em] not-italic ${label}`}>
              <span className="max-[359px]:hidden">{k}</span>
              <span className="hidden max-[359px]:inline">{short}</span>
            </span>
            <span className={`block text-[13px] font-semibold tabular-nums ${cls}`}>{v}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

export function useStandings() {
  const { teams, matches } = useLiveData();
  return computeStandings(teams, matches);
}

/**
 * The top-4 block. `compact` = Live page (rank, team, record);
 * full = Standings page (adds sets/diff/played, and table columns on md+).
 */
export function TopFour({ rows, compact = false, qual = true }) {
  const top = rows.slice(0, TOP);
  return (
    <div className="relative isolate">
      {/* Soft gold glow underneath (static, so it costs nothing to animate) */}
      <span className="pointer-events-none absolute inset-x-[8%] -bottom-2 -z-10 h-1/2 bg-accent/45 blur-2xl" aria-hidden="true" />
    <section className="tf-ring relative italic text-on-accent" style={{ clipPath: PARALLELOGRAM }} aria-label="Top 4: playoff places">
     <div className="tf-face relative m-[3px] overflow-hidden" style={{ clipPath: PARALLELOGRAM }}>
      <span className="tf-sheen" aria-hidden="true" />
      {SPARKLES.map(([pos, size, delay], i) => (
        <svg key={i} className="tf-sparkle" style={{ ...pos, width: size, height: size, animationDelay: delay }} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 0c.8 6.4 4.8 10.6 12 12-7.2 1.4-11.2 5.6-12 12-.8-6.4-4.8-10.6-12-12C7.2 10.6 11.2 6.4 12 0Z" fill="#fffaf0" />
        </svg>
      ))}
      <div style={{ paddingLeft: PAD, paddingRight: PAD }} className={`relative ${compact ? "py-3" : "py-4"}`}>
        {!compact && (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.25em] text-on-accent/70">
            Playoff zone · Top {TOP}
          </p>
        )}

        {/* Desktop column headers (full view only) */}
        {!compact && (
          <div className={`hidden gap-2 border-b border-on-accent/20 pb-2 text-xs font-semibold text-on-accent/70 md:grid ${COLS}`}>
            {["#", "Team", "P", "W", "L", "Sets", "Pts for", "Pts ag.", "Diff", ""].map((h, i) => (
              <span key={i} className={h === "Team" ? "" : "text-center"}>{h}</span>
            ))}
          </div>
        )}

        <ol className="divide-y divide-on-accent/15">
          {top.map((r) => (
            <li key={r.teamId}>
              <Link
                href={`/teams/${r.team.code}`}
                className={`grid items-center gap-x-2 tabular-nums hover:bg-on-accent/5 ${compact ? "grid-cols-[2rem_minmax(0,1fr)_auto] py-2" : `grid-cols-[2.25rem_minmax(0,1fr)_auto] py-3 md:py-2.5 ${COLS}`}`}
              >
                <Rank rank={r.rank} size={compact ? "sm" : "md"} />

                <span className={`min-w-0 truncate font-bold ${compact ? "text-[15px]" : "text-base"}`}>{r.team.name}</span>

                {/* Record (phones / compact) */}
                <span className={`font-bold ${compact ? "text-sm" : "text-xl md:hidden"}`}>
                  <Flash value={`${r.wins}-${r.losses}`} />
                </span>

                {/* Phones: Q1/Elim tag under the rank, stat strip under the name */}
                {!compact && (
                  <span className="col-start-1 mt-1.5 flex justify-center self-end md:hidden">{qual && <Qual rank={r.rank} onGold />}</span>
                )}
                {!compact && <StatStrip r={r} onGold />}

                {/* Desktop columns */}
                {!compact && (
                  <>
                    <span className="hidden text-center text-sm md:block">{r.played}</span>
                    <span className="hidden text-center text-sm font-bold md:block"><Flash value={r.wins} /></span>
                    <span className="hidden text-center text-sm md:block">{r.losses}</span>
                    <span className="hidden text-center text-sm md:block"><Flash value={`${r.setsWon}-${r.setsLost}`} /></span>
                    <span className="hidden text-center text-sm md:block">{r.ptsFor}</span>
                    <span className="hidden text-center text-sm md:block">{r.ptsAgainst}</span>
                    <span className="hidden text-center text-sm font-semibold md:block">{signed(r.diff)}</span>
                    <span className="hidden text-center md:block">{qual && <Qual rank={r.rank} onGold />}</span>
                  </>
                )}
              </Link>
            </li>
          ))}
        </ol>
      </div>
     </div>
    </section>
    </div>
  );
}

/** Live page "Top 4" box. */
export function MiniStandings() {
  return <TopFour rows={useStandings()} compact />;
}

// Ranking snapshots: live table, or the table as it stood at the end of a round.
const VIEWS = [
  { key: "now", label: "Current", rounds: [1, 2, 3] },
  { key: "r1", label: "EO R1", rounds: [1], round: 1 },
  { key: "r2", label: "EO R2", rounds: [1, 2], round: 2 },
  { key: "r3", label: "EO R3", rounds: [1, 2, 3], round: 3 },
];

function roundProgress(matches, round) {
  const ties = swissMatches(matches, round);
  const done = ties.filter((m) => tieResult(m).status === "completed").length;
  return { done, total: ties.length };
}

export default function StandingsView() {
  const { loaded, error, teams, matches } = useLiveData();
  const [view, setView] = useState("now");
  const active = VIEWS.find((v) => v.key === view);
  const rows = computeStandings(teams, matches, { rounds: active.rounds });
  const rest = rows.slice(TOP);
  const progress = active.round ? roundProgress(matches, active.round) : null;

  return (
    <div>
      <PageTitle title="Standings" subtitle="Tie wins → sets won → point diff → points for. Top 2 to Qualifier 1, 3rd–4th to the Eliminator.">
        <Link href="/teams" className="flex h-11 items-center rounded-md border border-line px-4 text-sm text-muted hover:text-ink">
          All teams
        </Link>
      </PageTitle>
      <p className="-mt-2 mb-3 text-xs font-medium text-muted lg:hidden">Tap a team for its history and player stats.</p>
      {error && <ErrorNote message={error} />}

      {/* Snapshot toggle */}
      <div role="tablist" aria-label="Ranking after" className="mb-4 grid grid-cols-4 gap-1 rounded-md border border-line bg-surface-2 p-1">
        {VIEWS.map((v) => {
          const on = v.key === view;
          const p = v.round && loaded ? roundProgress(matches, v.round) : null;
          const empty = p && p.done === 0;
          return (
            <button
              key={v.key}
              role="tab"
              aria-selected={on}
              disabled={empty}
              onClick={() => setView(v.key)}
              className={`h-10 rounded-[3px] text-[13px] font-semibold tracking-wide transition-colors disabled:opacity-35 ${
                on ? "bg-on-accent text-accent shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {v.label}
            </button>
          );
        })}
      </div>
      {progress && progress.done < progress.total && (
        <p className="-mt-2 mb-3 text-xs font-medium text-warn">
          Round {active.round} isn&apos;t finished: {progress.done} of {progress.total} ties done. Showing results so far.
        </p>
      )}

      {!loaded ? (
        <Skeleton rows={6} className="h-16" />
      ) : (
        <>
          <TopFour rows={rows} qual={!active.round || active.round === 3} />

          {/* Playoff cut-off */}
          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 border-t border-dashed border-accent" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-accent-ink">Playoff line</span>
            <span className="h-px flex-1 border-t border-dashed border-accent" />
          </div>

          {/* Ranks 5–10: one table, columns aligned with the gold block on md+ */}
          <ol className="divide-y divide-line/70 border border-line bg-surface md:border-x-0" aria-label="Ranks 5 to 10">
            {rest.map((r) => (
              <li key={r.teamId}>
                <Link
                  href={`/teams/${r.team.code}`}
                  className={`group relative grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-3 tabular-nums transition-colors hover:bg-surface-2 active:bg-surface-2 md:px-[var(--pad)] md:py-3 ${COLS}`}
                  style={{ "--pad": `${PAD}px` }}
                >
                  <span className="absolute inset-y-0 left-0 w-[3px] bg-accent opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                  <span className="text-muted"><Rank rank={r.rank} /></span>
                  <span className="min-w-0 truncate text-base text-ink-strong">{r.team.name}</span>
                  <span className="text-xl font-semibold text-ink-strong md:hidden"><Flash value={`${r.wins}-${r.losses}`} /></span>
                  <StatStrip r={r} />

                  <span className="hidden text-center text-sm text-muted md:block">{r.played}</span>
                  <span className="hidden text-center text-sm font-bold text-ink-strong md:block"><Flash value={r.wins} /></span>
                  <span className="hidden text-center text-sm md:block">{r.losses}</span>
                  <span className="hidden text-center text-sm md:block"><Flash value={`${r.setsWon}-${r.setsLost}`} /></span>
                  <span className="hidden text-center text-sm md:block">{r.ptsFor}</span>
                  <span className="hidden text-center text-sm md:block">{r.ptsAgainst}</span>
                  <span className={`hidden text-center text-sm font-semibold md:block ${r.diff > 0 ? "text-accent-ink" : r.diff < 0 ? "text-danger/80" : ""}`}>{signed(r.diff)}</span>
                  <span className="hidden md:block" />
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
