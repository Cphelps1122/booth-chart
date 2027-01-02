"""
A game with too many plays for one run of the job, tracked in parts over as many runs as it takes.

A run ends after a few hours, and the tracker looks at all plays of a game together, so without this a whole game would never come out.
The tracker can stop at two places (tracker 10 and up, "stage" in its game file):
  first     everything that needs only a play's own film, a few plays at a time
  middle    what looks at the game as a whole (whose ball it is, the jersey numbers, who lines up where), all plays at once
  last      following the players and drawing, a few plays at a time
After each part a play's folder, without its films, goes into the school's own storage, under schools/<school>/work/<game>. Nothing there has a
link, and all of it is deleted when the game is through. The next part goes on from there, in this run or in the next one.

What was made from which clips is in the names, so a clip that is added or replaced later is looked at by itself, and then the game as a whole again.
"""
import hashlib
import json
import os
import shutil
import tarfile
import tempfile
import time

BATCH = int(os.environ.get("FILM_BATCH", "8"))      # plays at a time
GUESS = dict(first=45 * 60, middle=60 * 60, last=30 * 60)      # seconds a part may take, until this run has seen one of its kind
TRIES = 3


class Later(Exception):
    """This run has no time for the next part."""


def track(job, cloud, school, game, g, stop, eng, by, tries, beat, mark, known=None, full=None, over=None):
    """g: the game with the plays that are to be tracked now; full: with all its plays. known: what earlier plays told (run.py learned). over is called when everything is through."""
    plays, root = g["plays"], os.path.join(tempfile.gettempdir(), "filmtrack-parts")      # always the same folder: the tracker writes down where things are
    at = {p: int(plays[p].get("at") or 0) for p in sorted(plays)}
    base = "schools/%s/work/%s/" % (school, game)
    box, key = base + by + "/", hashlib.sha1(json.dumps(sorted(at.items())).encode()).hexdigest()[:10]      # another tracker starts over; other clips mean another key
    out, film, spent, here, moved = root + "/out", {}, {}, {}, []      # here: which part of a play is on this computer; moved: this run got something done
    have = cloud.get("schools/%s/tracking/%s" % (school, game)) or {}
    name = lambda p, part: "first/%s-%d.tgz" % (p, at[p]) if part == "first" else "%s/%s.tgz" % (key, p)

    def told(p, part):
        """Is this play already through, as of this part?"""
        h = have.get(p) or {}
        return h.get("status") in ("done", "error") and h.get("by") == by and h.get("part") == ("first" if part == "first" else key) and (h.get("clipAt") or 0) == at[p]

    def say(p, status, part, **k):
        k["part"] = "first" if part == "first" else key
        mark(p, status, **k)
        have[p] = dict(k, status=status, by=by, clipAt=at[p])

    def wait(p, status="working", **k):
        """What the page says while a play isn't through. One that already has a result keeps showing it until the new one is there."""
        if (have.get(p) or {}).get("status") != "done":
            mark(p, status, **k)

    def got_further():
        moved.append(1)
        tries[0] = 1        # so this wasn't a wasted try
        beat()

    def get_film(some, part):
        """The clips of these plays. A clip that won't download is asked for again; one that never does costs that play."""
        good, off = [], ("endzone",) if part == "last" else ()       # by then End Zone has said what it had to say
        for p in some:
            rec = {k: v for k, v in plays[p].items() if k not in off}
            for n in range(TRIES):
                time.sleep(10 * n)
                try:
                    film[p] = film.get(p) or job.clips(rec, p, root + "/film")
                except KeyError:
                    break
                except RuntimeError:
                    continue
                if rec.get("endzone") and "endzone" not in film[p] and n < TRIES - 1:
                    del film[p]
                    continue
                good.append(p)
                break
            beat()
        bad = [p for p in some if p not in good]
        if len(bad) > 3:
            raise RuntimeError("The clips wouldn't download.")      # that's the connection, not the clips
        for p in bad:
            say(p, "error", part, err="The clip wouldn't download.")
        return good

    def clear(p):
        """Room for the next plays: a play's films and folder leave this computer."""
        for f in (film.pop(p, None) or {}).values():
            if f.startswith(root) and os.path.exists(f):
                os.remove(f)
        shutil.rmtree(os.path.join(out, p), ignore_errors=True)
        here.pop(p, None)

    def store(p, part):
        """Everything but the films, which can be made again, and the logs."""
        t, skip = "%s/%s.tgz" % (root, p), ("W/out0", "early")
        with tarfile.open(t, "w:gz", compresslevel=6) as f:
            f.add(os.path.join(out, p), p, filter=lambda i: None if i.name.endswith((".mp4", ".log")) or i.name[len(p) + 1:] in skip else i)
        cloud.keep(box + name(p, part), t)
        os.remove(t)
        here[p] = part

    def unpack(some, part):
        for p in some:
            if here.get(p) == part:
                continue
            shutil.rmtree(os.path.join(out, p), ignore_errors=True)
            t = "%s/%s.tgz" % (root, p)
            cloud.bring(box + name(p, part), t)
            with tarfile.open(t) as f:
                f.extractall(out, filter="data")
            os.remove(t)
            here[p] = part
            beat()

    def stage(part, some, event):
        """Runs one part of the tracker on these plays. Returns the plays that go on."""
        t0 = time.time()
        for f in os.listdir(out):       # what the part before it said about the game
            if os.path.isfile(out + "/" + f):
                os.remove(out + "/" + f)
        for p in some:
            here.pop(p, None)       # being worked on
        if not job.drive(eng, dict(root=out, stage=part, plays={p: film[p] for p in some}, **({"known": known} if known and part == "middle" else {})), stop, beat, event):
            raise Later()
        spent[part] = max(spent.get(part, 0), time.time() - t0)
        if part == "last":
            return []
        if not os.path.exists(out + "/go.json"):
            raise RuntimeError("The tracker stopped before it was through.")
        return [p for p in json.load(open(out + "/go.json")) if p in some]

    def room(part, more=0):
        """Is there time for another part of this kind? A run that has done nothing yet and has nearly all its time always tries."""
        left = stop - time.time()
        if left < 1.3 * (spent.get(part) or GUESS[part] + more) and (moved or left < .8 * job.HOURS * 3600):
            raise Later()

    def blank(part):
        def event(x):
            if x["state"] == "blank" and not told(x["play"], part):
                say(x["play"], "error", part, err=x.get("why") or "The tracker wasn't sure of this play.", **({"kick": x["at"]} if x.get("at") else {}))
        return event

    def first():
        saved = cloud.kept(box + "first/")
        todo = [p for p in at if name(p, "first")[6:] not in saved and not told(p, "first")]
        for p in todo:
            wait(p, "waiting")
        while todo:
            job.log("long game: %d play(s) to look at by themselves" % len(todo))
            room("first")
            some = get_film(todo[:BATCH], "first")
            todo = todo[BATCH:]
            for p in some:
                wait(p)
            go = stage("first", some, blank("first")) if some else []
            for p in some:
                if p in go:
                    store(p, "first")
                    wait(p, note="Looked at by itself. Now it waits for the other plays of this game.")
                elif not told(p, "first"):
                    say(p, "error", "first", err="The tracker stopped on this play.")
                clear(p)
            got_further()

    def middle():
        if "go.json" in cloud.kept(box + key + "/"):
            cloud.bring(box + key + "/go.json", root + "/kept.json")
            return json.load(open(root + "/kept.json"))
        some = [p for p in at if not told(p, "first")]
        job.log("long game: looking at all %d play(s) together, %d GB of disk free" % (len(some), shutil.disk_usage(root).free / 1e9))
        room("middle", 30 * len(some))
        some = get_film(some, "middle")
        unpack(some, "first")
        go = stage("middle", some, blank("middle")) if some else []
        for p in some:
            if p in go:
                store(p, "middle")
                wait(p, note="Almost through. Following and drawing the players is all that's left.")
            elif not told(p, "middle"):
                say(p, "error", "middle", err="The tracker wasn't sure of this play.")
        json.dump(go, open(root + "/kept.json", "w"))
        cloud.keep(box + key + "/go.json", root + "/kept.json")      # only now: without this file the middle counts as not done
        for p in list(film):
            clear(p)
        got_further()
        return go

    def last(go):
        def event(x):
            p = x["play"]
            if x["state"] == "done" and not told(p, "last"):
                say(p, "done", "last", players=job.save(cloud, school, game, p, "%s/%s/" % (out, p)))
            blank("last")(x)
        todo = [p for p in go if not told(p, "last")]
        while todo:
            job.log("long game: %d play(s) to follow and draw" % len(todo))
            room("last")
            some = get_film(todo[:BATCH], "last")
            todo = todo[BATCH:]
            unpack(some, "middle")
            if some:
                stage("last", some, event)
                if os.path.exists(out + "/names.json"):       # numbers for plays from before: the last part knows the most
                    os.replace(out + "/names.json", root + "/names.json")
            for p in some:
                if not told(p, "last"):
                    say(p, "error", "last", err="The tracker stopped on this play.")
                clear(p)
            got_further()

    names = tempfile.mkdtemp() + "/names.json"
    shutil.rmtree(root, ignore_errors=True)
    os.makedirs(root + "/film")
    os.makedirs(out)
    try:
        first()
        last(middle())
    except Later:
        late = True
    except Exception as e:
        if not moved:
            raise
        late = False
        job.log("long game: something broke (%s)" % type(e).__name__)
    else:
        late = None
    finally:
        if os.path.exists(root + "/names.json"):
            os.replace(root + "/names.json", names)
        shutil.rmtree(root, ignore_errors=True)
    if late is not None:
        if moved:
            tries[0] = 0
        elif time.time() < stop:
            tries[0] -= 1       # there was no time left to begin with
        elif tries[0] >= job.MAX_TRIES:
            raise RuntimeError("The tracker couldn't get through this game.")      # two whole runs without getting one part done
        beat("paused")
        job.log("long game: the next run goes on from here")
        return False
    job.gains(cloud, school, game, full or g, names)
    n = {s: sum(1 for p in (full or g)["plays"] if (have.get(p) or {}).get("status") == s) for s in ("done", "error")}
    if over:
        over()
    beat("done", tracked=n["done"], blank=n["error"])
    job.log("long game: %d play(s) tracked, %d left blank" % (n["done"], n["error"]))
    cloud.drop(base)
    return True
