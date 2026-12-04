"use client";

import Link from "next/link";
import { useState } from "react";
import Skeleton, { ErrorNote, PageTitle } from "@/components/ui/Skeleton";
import { playerLeaderboard, sortPlayers } from "@/lib/tournament/players";
import { useLiveData } from "@/components/providers/LiveDataProvider";

const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const pct = (r) => `${Math.round(r * 100)}%`;
const diffCls = (d) => (d > 0 ? "text-accent-ink" : d < 0 ? "text-danger/80" : "text-ink-strong");
const MIN_SETS_FOR_RATE = 2; // "Best win rate" needs a few sets to mean anything

const PAGE_SIZE = 10;

const SORTS = [
  ["won", "Sets won"],
  ["rate", "Win %"],
  ["diff", "Point diff"],
];

/** Charcoal highlight tile with a gold value. */
function Highlight({ label, value, who, sub }) {
  return (
    <div className="theme-dark flex min-w-0 flex-col justify-between bg-bg p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-accent-ink">{value}</p>
      <p className="text-fit mt-1 text-sm font-semibold leading-tight text-ink-strong">{who}</p>
      {sub && <p className="text-fit mt-0.5 text-xs font-medium leading-tight text-muted">{sub}</p>}
    </div>
  );
}

function Highlights({ rows, pairs }) {
  const played = rows.filter((r) => r.sets > 0);
  if (!played.length) return null;
  const by = (cmp, list = played) => [...list].sort(cmp)[0];
  const mostWon = by((x, y) => y.won - x.won || y.rate - x.rate || y.diff - x.diff);
  const rated = played.filter((r) => r.sets >= MIN_SETS_FOR_RATE);
  const bestRate = rated.length ? by((x, y) => y.rate - x.rate || y.sets - x.sets || y.diff - x.diff, rated) : null;
  const bestDiff = by((x, y) => y.diff - x.diff || y.won - x.won);
  const bestPair = pairs[0];
  const teamOf = (r) => r.team?.name ?? "";

  return (
    <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden border border-line bg-line lg:grid-cols-4">
      <Highlight label="Most sets won" value={mostWon.won} who={mostWon.player.name} sub={`${teamOf(mostWon)} · ${mostWon.won}/${mostWon.sets} sets`} />
      {bestRate ? (
        <Highlight label="Best win rate" value={pct(bestRate.rate)} who={bestRate.player.name} sub={`${teamOf(bestRate)} · ${bestRate.won}/${bestRate.sets} sets`} />
      ) : (
        <Highlight label="Best win rate" value="–" who={`Needs ${MIN_SETS_FOR_RATE}+ sets`} />
      )}
      <Highlight label="Best point diff" value={signed(bestDiff.diff)} who={bestDiff.player.name} sub={teamOf(bestDiff)} />
      {bestPair ? (
        <Highlight label="Best pair" value={`${bestPair.won}/${bestPair.sets}`} who={bestPair.names.join(" & ")} sub={`${bestPair.team?.name ?? ""} · sets won`} />
      ) : (
        <Highlight label="Best pair" value="–" who="No pairs yet" />
      )}
    </div>
  );
}

/** Phones: label-over-value cells, same style as the Standings strip. */
function Strip({ cells }) {
  return (
    <span className="col-start-2 col-end-4 mt-1.5 grid grid-cols-4 gap-1 sm:grid-cols-5 lg:hidden">
      {cells.map(([k, v, cls, wideOnly]) => (
        <span key={k} className={`min-w-0 ${wideOnly ? "hidden sm:block" : ""}`}>
          <span className="block truncate text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">{k}</span>
          <span className={`block text-[13px] font-semibold tabular-nums ${cls ?? "text-ink-strong"}`}>{v}</span>
        </span>
      ))}
    </span>
  );
}

/** Prev · page numbers · Next, plus "11–20 of 60". */
function Pager({ page, pages, from, to, total, onChange }) {
  const btn = "grid h-10 min-w-10 place-items-center border px-3 text-sm font-semibold tabular-nums transition-colors disabled:opacity-35";
  return (
    <nav aria-label="Players pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs font-medium text-muted tabular-nums">
        {from}–{to} of {total} players
      </p>
      <div className="flex items-center gap-1">
        <button className={`${btn} border-line text-ink hover:border-accent`} disabled={page === 0} onClick={() => onChange(page - 1)} aria-label="Previous page">
          ‹ Prev
        </button>
        {/* Phones: "2 / 6"; wider screens: every page number */}
        <span className="px-3 text-sm font-semibold tabular-nums text-ink-strong sm:hidden">
          {page + 1} / {pages}
        </span>
        {Array.from({ length: pages }, (_, p) => (
          <button
            key={p}
            onClick={() => onChange(p)}
            aria-current={p === page ? "page" : undefined}
            className={`${btn.replace("grid ", "hidden sm:grid ")} ${p === page ? "border-on-accent bg-on-accent text-accent" : "border-line text-muted hover:text-ink"}`}
          >
            {p + 1}
          </button>
        ))}
        <button className={`${btn} border-line text-ink hover:border-accent`} disabled={page === pages - 1} onClick={() => onChange(page + 1)} aria-label="Next page">
          Next ›
        </button>
      </div>
    </nav>
  );
}

const COLS = "lg:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_repeat(6,4.25rem)]";

export default function PlayersView() {
  const { teams, players, matches, loaded, error } = useLiveData();
  const [sort, setSort] = useState("won");
  const [teamFilter, setTeamFilter] = useState("all");
  const [page, setPage] = useState(0);

  const { rows, pairs, coverage } = playerLeaderboard({ teams, players, matches });
  const ranked = sortPlayers(rows, sort);
  const filtered = teamFilter === "all" ? ranked : ranked.filter((r) => r.team?.id === teamFilter);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const offset = current * PAGE_SIZE;
  const shown = filtered.slice(offset, offset + PAGE_SIZE);
  const anyData = coverage.recordedSets > 0;

  return (
    <div>
      <PageTitle title="Players" subtitle="Every player's record, from who played each court." />
      {error && <ErrorNote message={error} />}

      {!loaded ? (
        <Skeleton rows={6} className="h-16" />
      ) : (
        <>
          {!anyData ? (
            <p className="mb-6 border-l-4 border-accent bg-surface-2 px-4 py-3 text-sm text-ink">
              No player stats yet. They appear once organisers record who played on each court (Lineups on a match card).
            </p>
          ) : (
            coverage.recordedSets < coverage.finishedSets && (
              <p className="mb-4 text-xs font-medium text-muted">
                Lineups recorded for {coverage.recordedSets} of {coverage.finishedSets} finished sets. Players only get credit for sets where they were entered.
              </p>
            )
          )}

          <Highlights rows={rows} pairs={pairs} />

          {/* Controls */}
          <div id="players-list" className="mb-3 flex scroll-mt-32 flex-col gap-2 sm:flex-row sm:items-center">
            <div role="tablist" aria-label="Sort players by" className="grid grid-cols-3 gap-1 border border-line bg-surface-2 p-1 sm:w-80">
              {SORTS.map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={sort === key}
                  onClick={() => {
                    setSort(key);
                    setPage(0);
                  }}
                  className={`h-9 whitespace-nowrap rounded-[3px] px-2 text-[13px] font-semibold transition-colors ${sort === key ? "bg-on-accent text-accent shadow-sm" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              value={teamFilter}
              onChange={(e) => {
                setTeamFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by team"
              className="h-11 w-full border border-line bg-surface px-3 text-sm text-ink-strong sm:w-60"
            >
              <option value="all">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          {/* Desktop column headers */}
          <div className={`hidden gap-2 border-b border-line px-4 pb-2 text-xs font-semibold text-muted lg:grid ${COLS}`}>
            {["#", "Player", "Team", "Sets", "Won", "Win %", "Pts for", "Pts ag.", "Diff"].map((h, i) => (
              <span key={h} className={i > 2 ? "text-center" : ""}>{h}</span>
            ))}
          </div>

          <ol className="divide-y divide-line/70 border border-line bg-surface lg:border-x-0 lg:border-t-0">
            {shown.map((r, i) => {
              const none = r.sets === 0;
              return (
                <li key={r.player.id}>
                  <div className={`grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-3 tabular-nums lg:px-4 ${COLS} ${none ? "opacity-55" : ""}`}>
                    <span className="text-center text-base font-semibold text-muted">{none ? "–" : offset + i + 1}</span>
                    <span className="min-w-0">
                      <span className="text-fit block text-base font-semibold leading-tight text-ink-strong">
                        {r.player.name}
                        {r.player.gender === "F" && <span className="ml-1.5 border border-accent/50 px-1.5 align-middle text-[10px] text-accent-ink">F</span>}
                      </span>
                      {r.team && (
                        <Link href={`/teams/${r.team.code}`} className="text-fit block text-xs font-medium leading-tight text-muted hover:text-ink lg:hidden">
                          {r.team.name}
                        </Link>
                      )}
                    </span>

                    {/* Phones: headline number follows the chosen sort */}
                    <span className="text-right lg:hidden">
                      <span className={`block text-xl font-bold ${sort === "diff" ? diffCls(r.diff) : "text-ink-strong"}`}>
                        {none ? "–" : sort === "rate" ? pct(r.rate) : sort === "diff" ? signed(r.diff) : `${r.won}-${r.lost}`}
                      </span>
                    </span>
                    {!none && (
                      <Strip
                        cells={[
                          ["Sets", `${r.won}/${r.sets}`],
                          ["Win %", pct(r.rate)],
                          ["Pts for", r.ptsFor],
                          ["Pts ag.", r.ptsAgainst, null, true],
                          ["Diff", signed(r.diff), diffCls(r.diff)],
                        ]}
                      />
                    )}

                    {/* Desktop columns */}
                    <span className="text-fit hidden text-sm leading-tight lg:block">
                      {r.team && <Link href={`/teams/${r.team.code}`} className="hover:text-accent-ink">{r.team.name}</Link>}
                    </span>
                    <span className="hidden text-center text-sm lg:block">{r.sets}</span>
                    <span className="hidden text-center text-sm font-bold text-ink-strong lg:block">{r.won}</span>
                    <span className="hidden text-center text-sm lg:block">{none ? "–" : pct(r.rate)}</span>
                    <span className="hidden text-center text-sm lg:block">{r.ptsFor}</span>
                    <span className="hidden text-center text-sm lg:block">{r.ptsAgainst}</span>
                    <span className={`hidden text-center text-sm font-semibold lg:block ${diffCls(r.diff)}`}>{none ? "–" : signed(r.diff)}</span>
                  </div>
                </li>
              );
            })}
          </ol>

          {pages > 1 && (
            <Pager
              page={current}
              pages={pages}
              from={offset + 1}
              to={offset + shown.length}
              total={filtered.length}
              onChange={(p) => {
                setPage(p);
                document.getElementById("players-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          )}

          {/* Top pairs */}
          {pairs.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-lg text-ink-strong">Top pairs</h2>
              <ol className="divide-y divide-line/70 border border-line bg-surface">
                {pairs.slice(0, 8).map((p, i) => (
                  <li key={p.ids.join()} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-3 tabular-nums lg:px-4">
                    <span className="text-center text-base font-semibold text-muted">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold leading-tight text-ink-strong [overflow-wrap:anywhere]">{p.names.join(" & ")}</span>
                      <span className="text-fit block text-xs font-medium leading-tight text-muted">{p.team?.name}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-lg font-bold text-ink-strong">{p.won}/{p.sets}</span>
                      <span className={`block text-xs font-semibold ${diffCls(p.diff)}`}>{signed(p.diff)} pts</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
