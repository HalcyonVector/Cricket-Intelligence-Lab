"""Constants and row helpers shared by the extra marts."""

from __future__ import annotations

LEGAL = "(extra_type IS NULL OR extra_type NOT IN ('wides','noballs'))"
# Batting counts every delivery except wides: a no-ball is a ball faced and its runs off the bat
# count. (LEGAL, which also drops no-balls, is the bowler/over definition.)
BAT = "(extra_type IS NULL OR extra_type <> 'wides')"
BOWLER_WKT = (
    "wicket_kind IS NOT NULL AND wicket_kind NOT IN ('run out','retired hurt','retired out',"
    "'obstructing the field','timed out','handled the ball')"
)
CV = "TRIM(CASE WHEN instr(m.venue,',')>0 THEN substr(m.venue,1,instr(m.venue,',')-1) ELSE m.venue END)"
RECENT_MATCHES = 40
# ICC Full Members. "Full members only" restricts international stats to matches where both
# sides are full members, so records built against associates don't dominate the boards.
FULL_MEMBERS = (
    "Afghanistan",
    "Australia",
    "Bangladesh",
    "England",
    "India",
    "Ireland",
    "New Zealand",
    "Pakistan",
    "South Africa",
    "Sri Lanka",
    "West Indies",
    "Zimbabwe",
)
PHASES = ("powerplay", "middle", "death")


def _rows(conn, sql, params=()):
    cur = conn.execute(sql, params)
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


class _Ix:
    """Player id -> small int, so rows don't repeat 8-char ids thousands of times."""

    def __init__(self, names):
        self.names, self.ix, self.p = names, {}, []

    def __call__(self, pid):
        if pid not in self.ix:
            self.ix[pid] = len(self.p)
            self.p.append([pid, self.names.get(pid, pid)])
        return self.ix[pid]
