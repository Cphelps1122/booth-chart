"""What every player with a number did on a play, in short, so that the page can show him over the whole game.

The tracker writes a table for every play (full["groups"]): receivers and backs, offensive line, defensive line, linebackers, defensive backs.
Only men with a jersey number are kept, and only what was really seen: a value with "~" in front is a guess and stays out of the averages."""
import re

WHO = re.compile(r"^(~?)No\. (\d{1,2}) \((.+)\)$")
# title of the table -> group, and for each column the short name it gets
GROUPS = {
    "Receivers and backs": ("REC", ["v", "r", "s1", "s2", "s3", "d2"]),      # top mph, yards run, closest defender after 1, 2 and 3 seconds, yards downfield after 2
    "Offensive line": ("OL", ["m1", "m2"]),                                     # yards moved forward after 1 and 2 seconds
    "Defensive line": ("DL", ["m1", "m2"]),                                     # the same, towards the offense
    "Linebackers": ("LB", ["o", "f", "h", "l", "v"]),                           # yards off the ball, first step downhill (s), speed downhill, reached the line (s), top mph
    "Defensive backs": ("DB", ["o", "v", "r"]),
}


def number(x):
    """"+1.4" -> 1.4, "0.9 s" -> 0.9, "6 mph" -> 6.0. None for an empty one and for a guess ("~+0.3")."""
    m = re.match(r"^([+-]?\d+(?:\.\d+)?)", str(x if x is not None else "").strip())
    return float(m.group(1)) if m else None


def men(full):
    """One play -> [dict(n="57", t=1 when his team wears the darker jersey, g="OL", p="LT", ...)], without the men nobody could name."""
    side = full.get("side") or {}
    if "dark" not in side:
        return []
    out, dark = {}, bool(side["dark"])
    for table in full.get("groups") or []:
        if table.get("title") not in GROUPS:
            continue
        group, short = GROUPS[table["title"]]
        for row in table.get("rows") or []:
            m = WHO.match(str(row[0]))
            if not m:
                continue
            one = dict(n=m.group(2), t=int(dark if group in ("REC", "OL") else not dark), g=group, p=m.group(3))
            one.update({k: v for k, v in zip(short, map(number, row[1:])) if v is not None})
            key = (one["n"], one["t"])
            out[key] = None if key in out else one      # the same number twice in one team: one of them is misread, and nobody can say which
    for p in (full.get("players") or {}).values():      # the quarterback has no table of his own
        label = str(p.get("label") or "").lstrip("~")
        if p.get("pos") == "QB" and label.isdigit():
            key = (label, int(dark))
            out[key] = None if key in out else dict(n=label, t=int(dark), g="QB", p="QB")
    return [x for x in out.values() if x]
