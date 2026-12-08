/* Football Library: Defenses (fronts, coverages, pressures, pre-snap ID). Each lesson: objective, short parts each with a check, exit ticket questions. */
(function () {
  var L = window.SolLib, D = L.defense, T = L.T, C = L.C, mc = L.mc, tf = L.tf, ord = L.ord, mt = L.mt, tap = L.tap;
  var GAPS = [[-5.25, 0.6], [-3.15, 0.6], [-1.05, 0.6], [1.05, 0.6], [3.15, 0.6], [5.25, 0.6]];
  var GAPD = { o: [[-4.2, 0, ""], [-2.1, 0, ""], [0, 0, "C"], [2.1, 0, ""], [4.2, 0, ""], [6.3, 0, "Y"], [0, -5, "Q"]], vx: [-12, 12], vy: [-7, 4], t: [[-5.25, 2.2, "C"], [-3.15, 2.2, "B"], [-1.05, 2.2, "A"], [1.05, 2.2, "A"], [3.15, 2.2, "B"], [5.25, 2.2, "C"]] };
  function shellOnly(sh) { var d = D("425", sh, {}); var dbs = L.SHELL[sh].db.length; d.d = d.d.slice(0, d.d.length - dbs).map(function (p) { return [p[0], p[1], "•"] }); d.z = []; return d }
  function safetySpots(sh) { return L.SHELL[sh].db.map(function (p) { return [p[0], p[1]] }) }
  L.add([
    T("d-tech", "def", "Fronts", "Gaps and technique numbers", "I can name the gaps and find where a defensive lineman is lined up.", [
      C("Gaps", "The spaces between offensive linemen are **gaps**, lettered from the center out: **A** (center-guard), **B** (guard-tackle), **C** (outside the tackle), **D** (outside the tight end).\nEvery run defense needs a player for every gap.",
        tap("Tap the B gap on the right side.", GAPD, GAPS, 4, "B is between the guard and the tackle."), { dia: GAPD }),
      C("Technique numbers", "Coaches number where a lineman lines up: **0** head-up on the center, **1** shade on the center, **2** head-up on the guard, **3** outside shade of the guard, **4** head-up on the tackle, **5** outside shade of the tackle, **6 / 7 / 9** on or outside the tight end.",
        mc("A 3-technique lines up:", "On the outside shade of the guard", "Head-up on the center", "Outside the tight end", "Behind the line")),
      C("Why it matters to offense", "Linemen's rules key off techniques: a 3-technique to the play side changes who's covered. A back's read on {iz} is the first down lineman past the center.",
        tf("Knowing technique numbers helps offensive players too.", true), { lv: "i" }),
      C("Blitzers take gaps", "When a linebacker blitzes a gap, someone else has to cover the gap he left. Count it every time.",
        mc("A linebacker blitzes the A gap. What happens to his old gap?", "Someone else has to take it", "It's left open on purpose", "The offense gets a penalty", "Nothing"), { lv: "a" })
    ], [
      mt("Match the gap to where it is.", [["A", "Between the center and guard"], ["B", "Between the guard and tackle"], ["C", "Outside the tackle"], ["D", "Outside the tight end"]]),
      tap("Tap the A gap on the left.", GAPD, GAPS, 2),
      mt("Match the technique to where he lines up.", [["0", "Head-up on the center"], ["3", "Outside shade of the guard"], ["5", "Outside shade of the tackle"]])
    ]),

    T("d-fronts", "def", "Fronts", "Fronts: 4-3, 3-4, 4-2-5, 3-3-5 and bear", "I can name the fronts we'll see and what each one is good at.", [
      C("What the numbers mean", "A front is the defensive linemen and linebackers. The numbers count them: a **4-3** has four linemen and three linebackers; a **3-4** has three and four.",
        mc("A 3-4 has how many down linemen?", "3", "4", "2", "5"), { dia: D("43", "c1", { cap: "4-3: four down linemen, three linebackers.", form: "gun1" }) }),
      C("Spread fronts", "**4-2-5:** four linemen, two linebackers, five defensive backs. **3-3-5:** three linemen, three linebackers stacked behind them, five DBs. Both keep speed on the field against spread offenses.",
        mc("A 4-2-5 has how many defensive backs?", "5", "4", "2", "3"), { dia: D("335", "c3", { cap: "3-3-5: three down, three linebackers, five DBs." }) }),
      C("Even and odd", "**Even** fronts have no lineman right on the center. **Odd** fronts have a nose tackle on the center.",
        tf("An odd front has a nose tackle on the center.", true), { lv: "i" }),
      C("Bear", "Five linemen covering the center and both guards. Very hard to run inside against; the edges are thin.",
        mc("Against a bear front, where is the defense thinnest?", "The edges", "Inside", "At the center", "Nowhere"), { dia: D("bear", "c1", { cap: "Bear: the center and both guards are covered.", form: "i" }) }),
      C("Fronts move", "Fronts slant and stunt after the snap. Learn the rule for your job, not just the picture.",
        tf("A defense always stays in the front it shows before the snap.", false), { lv: "a" })
    ], [
      mt("Match the front.", [["4-3", "Four linemen, three linebackers"], ["3-4", "Three linemen, four linebackers"], ["4-2-5", "Five defensive backs, two linebackers"], ["Bear", "Center and both guards covered"]]),
      mc("Why do teams play a 4-2-5 against spread offenses?", "To keep more speed in coverage", "To stop the quarterback sneak only", "It's required", "To save their linebackers")
    ]),

    T("d-c0c1", "def", "Coverages", "Man coverage: Cover 0 and Cover 1", "I can recognize man coverage and know what beats it.", [
      C("Man coverage", "In man coverage each defender covers one player wherever he goes.",
        tf("In man coverage, each defender covers one player.", true)),
      C("Cover 0", "Everyone is in man and **no safety is deep**. The defense is usually sending extra rushers. The ball has to come out fast.",
        mc("Cover 0 has how many deep safeties?", "None", "One", "Two", "Four"), { dia: D("425", "c0", { cap: "Cover 0: man everywhere, nobody deep." }) }),
      C("Cover 1", "Man underneath with **one free safety** deep in the middle to help. Defenders play inside leverage because the help is in the middle.",
        tap("Cover 1: tap the free safety.", shellOnly("c1"), safetySpots("c1"), 2, "The free safety is the deep player in the middle."), { dia: D("425", "c1", { cap: "Cover 1: one safety deep in the middle." }) }),
      C("How to tell it's man", "- Defenders line up across from receivers.\n- A defender follows a motion man across the formation.\n- Corners turn and run with receivers instead of watching the QB.",
        mc("A defender follows a receiver who motions across the formation. That's a clue for:", "Man coverage", "Zone coverage", "A punt", "A run blitz"), { lv: "i" }),
      C("What beats man", "Crossing routes ({mesh}), rub routes, double moves, and our best receiver on their worst defender. In Cover 1, outside-breaking routes are where they're thinnest.",
        mc("Which concept is built to beat man coverage?", "{mesh}", "{verts}", "A kneel down", "A field goal"), { lv: "i" })
    ], [
      tf("Cover 0 usually means a blitz.", true),
      mt("Match the coverage to what it looks like.", [["Cover 0", "Man, nobody deep"], ["Cover 1", "Man, one safety deep"]]),
      mc("Against Cover 0, the ball has to come out:", "Fast", "Late", "Only on deep routes", "Never")
    ]),

    T("d-c2", "def", "Coverages", "Cover 2 and Tampa 2", "I can recognize Cover 2 and know where its holes are.", [
      C("Two deep halves", "Two safeties split the deep field in halves. Corners play the flats. Linebackers cover the middle underneath.",
        tap("Cover 2: tap one of the deep safeties.", shellOnly("c2"), safetySpots("c2"), 1, "The two safeties are deep, splitting the field in halves."), { dia: D("43", "c2", { cap: "Cover 2: two deep halves, corners in the flats." }) }),
      C("The holes", "- **The deep middle** between the two safeties.\n- **The hole shot**: along the sideline between the corner and the safety, 15-20 yards deep.",
        mc("Where is a hole in Cover 2?", "The deep middle between the safeties", "The flats", "Right behind the line", "There aren't any")),
      C("What beats it", "{smash} (corner route over the corner), {verts} (four verticals against two safeties), and running the ball against a light box.",
        mc("Which concept is a classic Cover 2 beater?", "{smash}", "{slantflat}", "A QB sneak", "A punt")),
      C("Tampa 2", "The Mike runs to the deep middle to close the hole between the safeties. Beat it with routes that sit under him or come in behind the linebackers, like {dagger}.",
        mc("In Tampa 2, who closes the deep middle hole?", "The Mike", "The nose", "A corner", "The kicker"), { lv: "i", dia: D("43", "t2", { cap: "Tampa 2: the Mike runs to the middle." }) })
    ], [
      tf("In Cover 2, the corners usually play the flats.", true),
      mc("How many deep defenders are in Cover 2?", "Two", "One", "Three", "Four")
    ]),

    T("d-c3", "def", "Coverages", "Cover 3", "I can recognize Cover 3 and know what beats it.", [
      C("Three deep, four under", "Two corners and a safety split the deep field in thirds. Four players cover underneath: two in the flats (curl-flat) and two in the middle (hooks).",
        mc("How many defenders are deep in Cover 3?", "Three", "Two", "One", "Four"), { dia: D("425", "c3", { cap: "Cover 3: deep thirds." }) }),
      C("Good against the run", "Cover 3 lets a safety drop into the box: eight defenders near the line. That's why so many high school teams play it.",
        tf("Cover 3 is good against the run because it puts eight near the box.", true)),
      C("The holes", "- **The seams** between the deep thirds.\n- **The flat and curl** when one defender has to cover both.",
        mc("Where's a weak spot in Cover 3?", "The seams between the thirds", "Right in front of the safety", "Behind the line", "The middle of the field"), { lv: "i" }),
      C("What beats it", "{flood} (three levels on one side), {verts} (four verticals against three deep), curl-flat and {stick} to put the flat defender in a bind.",
        mt("Match the concept to how it beats Cover 3.", [["{flood}", "Three levels on one side"], ["{verts}", "Four deep against three deep"], ["{stick}", "Puts the flat defender in a bind"]]))
    ], [
      tap("Cover 3: tap the middle-third safety.", shellOnly("c3"), safetySpots("c3"), 1),
      tf("{verts} is a good answer to Cover 3.", true)
    ]),

    T("d-c4", "def", "Coverages", "Cover 4 (quarters) and Cover 6", "I can recognize quarters and how the safeties play it.", [
      C("Four deep", "Four defenders play deep quarters. The safeties play close enough to help in the run game.",
        mc("How many defenders are deep in Cover 4?", "Four", "Two", "Three", "One"), { dia: D("425", "c4", { cap: "Cover 4: four deep quarters." }) }),
      C("The safety reads #2", "The safety reads the #2 receiver. If #2 goes deep, he carries him. If #2 stays short or breaks out, the safety helps on #1 or comes down on the run.",
        mc("In quarters, what does the safety read?", "The #2 receiver", "The QB's feet", "The center", "The kicker"), { lv: "i" }),
      C("What beats it", "Flat routes and outs underneath, and a short route by #2 to pull the safety down so we can throw behind him to #1. Play-action and RPOs that hold the safety's eyes.",
        tf("Getting the safety to come down lets us throw behind him.", true), { lv: "i" }),
      C("Cover 6", "Quarters to one side, Cover 2 to the other. Defenses use it to match a formation.",
        mc("Cover 6 is:", "Quarters to one side, Cover 2 to the other", "Six deep defenders", "Man everywhere", "A punt defense"), { dia: D("425", "c6", { cap: "Cover 6: quarters and Cover 2." }) })
    ], [
      mt("Match the coverage to how many play deep.", [["Cover 1", "One"], ["Cover 2", "Two"], ["Cover 3", "Three"], ["Cover 4", "Four"]]),
      tf("In quarters, safeties help in the run game.", true)
    ]),

    T("d-press", "def", "Pressure", "Blitzes and fire zones", "I can spot a blitz coming and know how we beat it.", [
      C("Blitz", "A **blitz** sends more than four rushers, often linebackers or defensive backs.",
        mc("What's a blitz?", "Sending more than four rushers", "Dropping eight into coverage", "A punt block", "A timeout")),
      C("Fire zone", "A **zone blitz (fire zone)** sends five and drops a lineman into coverage, usually three deep and three under.",
        tf("In a fire zone, a defensive lineman can drop into coverage.", true), { lv: "i" }),
      C("Seeing it coming", "- Linebackers creeping up into the gaps.\n- A safety walking down late.\n- Defenders lined up where they usually aren't.",
        mc("Which of these is a blitz clue?", "Linebackers creeping into the gaps", "Safeties backing up", "Corners playing far off", "A defender tying his shoe")),
      C("Beating it", "Get the ball out: quick throws, screens, the {hot} throw, or a protection change.",
        ord("Our answers to pressure, from fastest to slowest.", ["{hot} throw", "Quick game", "Screen"]))
    ], [
      mc("A fire zone usually sends how many rushers?", "Five", "Three", "Eight", "Zero"),
      tf("Holding the ball longer is a good answer to a blitz.", false)
    ]),

    T("d-id", "def", "Pre-snap ID", "Reading the defense before the snap", "I can run a pre-snap checklist and guess the coverage.", [
      C("Safeties first", "One safety deep in the middle (middle closed) points to **Cover 1 or 3**. Two deep (middle open) points to **Cover 2, 4 or 6**.",
        mc("One safety is deep in the middle. Which coverages does that point to?", "Cover 1 or Cover 3", "Cover 2 or Cover 4", "No coverage", "A punt")),
      C("Corners", "Close to the line: press, likely man or Cover 2. Off the line: likely Cover 3 or 4.",
        tf("Corners playing far off usually point to Cover 3 or 4.", true)),
      C("The checklist", "Every snap: how many safeties deep? Where are the corners? How many in the box? Where's the {mike}? Is anyone creeping?",
        ord("Run the checklist in this order.", ["Count the safeties", "Look at the corners", "Count the box", "Find the {mike}"])),
      C("Disguise", "Good defenses show one look and roll to another at the snap. Confirm the coverage after the snap by where the safeties go.",
        mc("Two safeties are deep before the snap. At the snap one drops to the middle. What's likely?", "A single-high coverage or a pressure", "Cover 2 for sure", "Man with no help", "A prevent defense"), { lv: "a" })
    ], [
      mt("Match the look to the coverage family.", [["One safety deep in the middle", "Cover 1 or 3"], ["Two safeties deep", "Cover 2, 4 or 6"], ["No safety deep", "Cover 0"]]),
      mc("A defender follows a motion receiver across the formation. It's most likely:", "Man", "Zone", "A blitz", "Prevent")
    ]),

    T("d-fits", "def", "Run defense", "Run fits", "I can explain gap control, force and the alley player.", [
      C("Every gap has a man", "On every run, each gap has a defender. If one player leaves his gap, the run goes there.",
        tf("If one defender leaves his gap, the run can hit there.", true)),
      C("Force and alley", "The **force** player turns the run back inside. The **alley** player fills between the force and the inside defenders.",
        mt("Match the job.", [["Force", "Turns the run back inside"], ["Alley", "Fills between the force and the inside guys"]])),
      C("Spill or squeeze", "A **spill** defense wrong-arms blocks and pushes the run wide to fast pursuit. A **squeeze** defense closes the hole and makes the run bounce to the force player.",
        mc("A spill defense pushes the play:", "Wider, to the pursuit", "Back inside", "Backward", "Out of bounds every time"), { lv: "i" }),
      C("Fits change with the call", "Slants and blitzes change who has which gap. Learn your gap on every call.",
        tf("Your gap is the same on every defensive call.", false), { lv: "i" })
    ], [
      mc("What does the force player do?", "Turns the run back inside", "Covers the deep third", "Rushes the passer", "Blocks the kicker"),
      tf("Most big runs come from one gap being left open.", true)
    ])
  ]);
})();
