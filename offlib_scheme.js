/* Football Library: Scheme (run concepts, pass concepts, protection, screens, RPOs) */
(function () {
  var L = window.SolLib, F = L.FORM, FR = L.FRONT;
  var X = [-4.2, -2.1, 0, 2.1, 4.2];
  function blk(i, dx, dy) { return { p: [[X[i], 0.3], [X[i] + dx, dy]], k: "b" } }
  function ol(extra) { return [[-4.2, 0, ""], [-2.1, 0, ""], [0, 0, "C"], [2.1, 0, ""], [4.2, 0, ""]].concat(extra || []) }
  function run(o, lines, cap, front) { return { o: o, d: FR[front || "425"].slice(0, 6), L: lines, cap: cap, vx: [-14, 14], vy: [-8, 8] } }
  var IZ = run(ol([[0, -5, "Q"], [-1.6, -5, "R"], [6.3, 0, "Y"]]), [blk(0, 1.2, 1.6), blk(1, 1.2, 1.6), blk(2, 1.3, 1.6), blk(3, 1.2, 2.4), blk(4, 1.2, 1.6), { p: [[6.3, 0.3], [7.4, 1.6]], k: "b" }, { p: [[-1.6, -5], [1, -2], [1.4, 0.5], [1.8, 4]], k: "run" }],
    "{iz} to the right: everyone steps play side; the back aims at the guard and reads the first down lineman past the center.");
  var OZ = run(ol([[0, -5, "Q"], [-1.6, -5, "R"], [6.3, 0, "Y"]]), [blk(0, 2.4, 1.2), blk(1, 2.4, 1.2), blk(2, 2.4, 1.2), blk(3, 2.4, 1.4), blk(4, 2.4, 1.4), { p: [[6.3, 0.3], [8.4, 1.4]], k: "b" }, { p: [[-1.6, -5], [4, -3.2], [7.5, -1], [9, 4]], k: "run" }],
    "{oz} to the right: the line reaches play side; the back presses the edge, then makes one cut up the field.");
  var PWR = run(ol([[0, -5, "Q"], [-1.6, -5, "R"], [6.3, 0, "Y"]]), [{ p: [[X[1], 0.3], [-1.5, -1], [3.5, -1], [5.2, 2.5]], k: "b" }, blk(2, -1.4, 1.2), blk(3, -1.4, 1.2), blk(4, -1.4, 1.2), { p: [[6.3, 0.3], [5, 1.4]], k: "b" }, { p: [[-1.6, -5], [1, -3.2], [5.2, -1.5], [6.6, 1]], k: "b" }, { p: [[-1.6, -5], [2, -3], [5, -1], [5.4, 4]], k: "run" }],
    "{power} right: the play side blocks down, the back-side guard pulls and leads up through the hole, a kick-out block takes the end man.");
  var CTR = run(ol([[0, -5, "Q"], [1.6, -5, "R"], [6.3, 0, "Y"]]), [{ p: [[X[0], 0.3], [-3, -1.2], [4, -1.2], [6.6, 1]], k: "b" }, { p: [[X[1], 0.3], [-1, -1.3], [3.6, -1.3], [4.6, 2.6]], k: "b" }, blk(2, -1.4, 1.2), blk(3, -1.4, 1.2), blk(4, -1.4, 1.2), { p: [[1.6, -5], [0.4, -5.6], [2.6, -3], [4.8, 0], [5, 4]], k: "run" }],
    "{counter} right: the back steps away, then follows two pullers; the guard kicks out, the tackle wraps up to the linebacker.");
  var ZR = run(ol([[0, -5, "Q"], [-1.6, -5, "R"]]), [blk(1, 1.2, 1.6), blk(2, 1.3, 1.6), blk(3, 1.2, 2.4), blk(4, 1.2, 1.6), { p: [[-1.6, -5], [1, -2], [1.6, 3]], k: "run" }, { p: [[0, -5], [-3, -4], [-7, 2]], k: "read" }],
    "{zread}: the line blocks {iz} and leaves the back-side end unblocked; the QB reads him to give or keep.");
  var VEER = run(ol([[0, -1, "Q"], [-2.5, -4.5, "R"], [6.3, 0, "Y"]]), [blk(0, 0.6, 1.6), blk(1, 0.8, 1.6), blk(2, 0.8, 1.6), blk(3, 0.6, 2.8), { p: [[6.3, 0.3], [4.4, 3.5]], k: "b" }, { p: [[-2.5, -4.5], [2.8, -1], [3.6, 3]], k: "run" }, { p: [[0, -1], [3, -1.6], [7.5, 0], [9, 3]], k: "read" }],
    "{veer}: the first down lineman outside the play-side tackle is left alone; the QB gives inside if he widens, keeps or pitches if he takes the back.");
  var T = L.T, C = L.C, mc = L.mc, tf = L.tf, ord = L.ord, mt = L.mt, tap = L.tap;
  var GAPS = [[-5.25, 0.6], [-3.15, 0.6], [-1.05, 0.6], [1.05, 0.6], [3.15, 0.6], [5.25, 0.6]];
  var GAPD = { o: ol([[0, -5, "Q"], [-1.6, -5, "R"], [6.3, 0, "Y"]]), d: FR["425"].slice(0, 6), vx: [-12, 12], vy: [-7, 7], t: [[-5.25, -1.6, "C"], [-3.15, -1.6, "B"], [-1.05, -1.6, "A"], [1.05, -1.6, "A"], [3.15, -1.6, "B"], [5.25, -1.6, "C"]] };
  var Q2 = L.pass("2x2", {}, {}), Q3 = L.pass("3x1", {}, {});
  function blankF(name) { return { o: F[name]().map(function (p) { return [p[0], p[1], ""] }), vy: [-8, 6] } }
  function spotsF(name, labs) { var f = F[name](); return labs.map(function (l) { var p = f.filter(function (q) { return q[2] === l })[0]; return [p[0], p[1]] }) }
  var SMASH = L.pass("2x2", { X: "hitch", H: "corner", Y: "corner", Z: "hitch" }, { cap: "{smash}: hitch and corner, a high-low on the corner." });
  var VERTS = L.pass("2x2", { X: "go", H: "seam", Y: "seam", Z: "go" }, { cap: "{verts}: four vertical routes stretch every deep defender." });
  var MESH = L.pass("2x2", { X: "go", H: "shallow", Y: "shallow", Z: "corner", R: "swing" }, { cap: "{mesh}: two shallow crossers rub under the linebackers." });
  var FLOOD = L.pass("3x1", { X: "dig", Y: "corner", H: "out", Z: "go", R: "flat", _R: 1 }, { cap: "{flood}: three levels to one side: deep, middle and flat." });
  var SF = L.pass("2x2", { X: "slant", H: "flat", Y: "flat", Z: "slant" }, { cap: "{slantflat}: read the flat defender." });
  var STICK = L.pass("3x1", { X: "hitch", Y: "flat", H: "stick", Z: "go" }, { cap: "{stick}: flat, stick, and a go to clear." });
  function noCap(s) { var o = {}; for (var k in s) o[k] = s[k]; delete o.cap; return o }
  L.add([
    T("s-zone", "scheme", "Run game", "Zone runs: {iz} and {oz}", "I can explain zone blocking and the back's read on {iz} and {oz}.", [
      C("Block an area", "Zone runs block an **area**, not a set hole. Every lineman steps to the play side and blocks whoever comes into his area.",
        tf("On zone runs, every lineman steps to the play side.", true), { dia: IZ }),
      C("{iz}", "Aimed inside, at the play-side guard. The back can hit it front side, cut it back, or bounce it if everything inside is closed.",
        tap("{iz} right: tap the gap the back aims at first.", GAPD, GAPS, 4, "He aims at the play-side guard (the B gap area) and reads from there.")),
      C("{oz}", "Aimed outside, at the tight end or tackle. The line reaches; the back presses the edge, then makes one cut up the field.",
        mc("On {oz}, how many cuts does the back make?", "One, then downhill", "As many as he wants", "None", "Three"), { dia: OZ }),
      C("Covered and uncovered", "- **Covered:** block the man on you, working to his play-side shoulder.\n- **Uncovered:** step play side, help on the double team, then climb to the linebacker.",
        mt("Match the rule.", [["Covered", "Block the man on you, work to his play side"], ["Uncovered", "Help on the double team, then climb"]]), { lv: "i" }),
      C("The back's read on {iz}", "Read the first down lineman past the center. Blocked or staying put: hit it front side. Flowing hard: cut back behind him.",
        mc("The first down lineman past the center flows hard to the play side. What does the back do?", "Cut back behind him", "Bounce outside", "Run into his back", "Stop"), { lv: "i" }),
      C("Why zone handles stunts", "Defenders who slant or twist just run into the next blocker's area. That's why zone works against moving fronts.",
        tf("Zone schemes adjust to slants because each blocker takes whoever comes into his area.", true), { lv: "a" })
    ], [
      mc("Where is {iz} aimed?", "Inside, at the play-side guard", "Outside the tight end", "At the back side", "At the center"),
      mc("Who is often left unblocked on zone runs?", "The back-side end", "The nose tackle", "The Mike", "The play-side corner"),
      tf("On {oz}, the back should keep running sideways until he finds a hole.", false, "Press the edge, then one cut up the field.")
    ]),

    T("s-gap", "scheme", "Run game", "Gap runs: {power} and {counter}", "I can explain down blocks, kick-outs and pullers on {power} and {counter}.", [
      C("Pick the hole", "Gap runs pick the hole before the snap. The play side blocks **down**, someone **kicks out** the end man, and a **puller** leads through the hole.",
        ord("Put the pieces of a gap run in order, from the play-side line out.", ["Down blocks", "Kick-out on the end man", "Puller leads up through the hole"]), { dia: PWR }),
      C("{power}", "The back-side guard pulls and leads up through the hole. A back or tight end kicks out the end man.",
        mc("On {power}, who usually pulls?", "The back-side guard", "The center", "The play-side tackle", "Nobody")),
      C("{counter}", "The back steps away first to freeze the linebackers, then follows **two** pullers back: one kicks out, one leads up through the hole.",
        mc("On {counter}, the back's first step goes:", "Away from the play", "Straight at the hole", "Backward to block", "Out for a pass"), { dia: CTR }),
      C("The back on gap runs", "Stay on the puller's hip. Cut off his block. Don't outrun your blockers.",
        tf("On a gap run, the back should outrun the puller to the hole.", false)),
      C("Spill or squeeze", "Some defenses **spill**: the end man wrong-arms the kick-out and pushes the play wide. Others **squeeze** the hole. Against a spill, the play bounces wider.",
        mc("The end man wrong-arms the kick-out. Where does the play usually go?", "Wider, around him", "Straight up the middle", "Back side", "Nowhere"), { lv: "a" })
    ], [
      mt("Match the job on {power}.", [["Play-side line", "Block down"], ["Kick-out", "Block the end man from the inside out"], ["Puller", "Lead up through the hole"]]),
      tf("Gap runs pick the hole before the snap.", true),
      mc("What makes {counter} different from {power}?", "The back steps away first and there are two pullers", "Nobody blocks", "It's a pass", "The QB always keeps it")
    ]),

    T("s-duo", "scheme", "Run game", "{duo}, {iso} and {trap}", "I can explain how {duo}, {iso} and {trap} create a hole.", [
      C("{duo}", "Two double teams in the middle of the line. The back reads the linebacker and runs downhill away from him.",
        mc("On {duo}, what does the back read?", "The linebacker", "The corner", "The safety", "The QB")),
      C("{iso}", "Isolation: a lead back or tight end goes through the hole and blocks the linebacker one-on-one.",
        tf("On {iso}, the lead blocker takes the linebacker.", true)),
      C("{trap}", "A defensive lineman is let through on purpose, then blocked from the side by a pulling lineman. The hole opens right behind him.",
        mc("What makes {trap} work?", "A defender is let through, then blocked from the side", "Everyone blocks the man in front", "The QB keeps it", "It's a pass")),
      C("Using them together", "Trap punishes linemen who charge upfield; {duo} punishes light boxes; {iso} wins when our lead blocker beats their linebacker.",
        mt("Match the run to what it punishes.", [["{trap}", "Linemen who charge upfield"], ["{duo}", "A light box"], ["{iso}", "A linebacker our lead blocker can beat"]]), { lv: "i" })
    ], [
      tf("On {trap}, the pulling lineman blocks the defender from the side.", true),
      mc("How many double teams are there on {duo}?", "Two", "None", "One", "Five")
    ]),

    T("s-option", "scheme", "Run game", "Option football: {zread}, {veer} and speed option", "I can explain how the QB reads an unblocked defender.", [
      C("Leave one unblocked", "An option leaves one defender **unblocked on purpose**. The QB reads him and makes him wrong. Reading him blocks him without using a blocker.",
        tf("On an option play, one defender is left unblocked on purpose.", true)),
      C("{zread}", "The QB reads the back-side end. If he stays wide, give it. If he crashes on the back, keep it.",
        mc("On {zread}, the back-side end crashes hard on the back. What does the QB do?", "Keep it", "Give it", "Pitch it", "Throw it away"), { dia: ZR }),
      C("{veer}", "The QB reads the first defender outside the play-side tackle. Give if he widens; keep it (or pitch) if he takes the back.",
        mc("On {veer}, the read defender widens. What does the QB do?", "Give it to the back", "Keep it", "Throw deep", "Punt"), { dia: VEER }),
      C("Speed option", "The QB runs at the edge defender. If he takes the QB, pitch. If he takes the pitch, keep.",
        mt("Match what the read does to the QB's choice.", [["Takes the back on {zread}", "Keep"], ["Stays wide on {zread}", "Give"], ["Takes the QB on speed option", "Pitch"]])),
      C("How defenses fight it", "A **scrape exchange**: the end crashes on the back and a linebacker scrapes over the top to take the QB. Answer it with an arc block, a different read, or a pass off the same look.",
        mc("What's a scrape exchange?", "The end takes the back and a linebacker takes the QB", "Two safeties swap sides", "The QB and back swap spots", "A substitution"), { lv: "a" })
    ], [
      tf("On an option, the QB's eyes stay on the read defender during the mesh.", true),
      mc("Why leave a defender unblocked?", "Reading him blocks him without a blocker", "There aren't enough linemen", "It's a rule", "To give him a sack")
    ]),

    T("s-blockrules", "scheme", "Run game", "Counting the box", "I can count the box and tell when we have enough blockers to run.", [
      C("Count it", "Count the defenders in the box (near the line, inside the tight ends). Count our blockers. Same number or more blockers: we can run.",
        mc("The defense has 6 in the box and we have 6 blockers. Can we run?", "Yes: the numbers are even", "No: never", "Only on 4th down", "Only if the QB keeps it")),
      C("One too many", "If they have one more than we can block, we throw, add a blocker, or read one of them with an option.",
        mt("They have 7 in the box and we can block 6. Match each answer to how it helps.", [["Throw it", "Fewer defenders in coverage"], ["Add a blocker", "Even the numbers"], ["Read one defender", "Block him with the QB's read"]])),
      C("Numbers, angles, grass", "- **Numbers:** more blockers than defenders.\n- **Angles:** easy blocking angles like down blocks.\n- **Grass:** open space.\nGo where at least two are in our favor.",
        tf("Good play-callers attack where at least two of numbers, angles and grass are in their favor.", true), { lv: "i" })
    ], [
      mc("Who is 'in the box'?", "Defenders near the line, inside the tight ends", "Defenders on the sideline", "Players in the end zone", "The coaches"),
      tf("If the defense has more in the box than we can block, running straight at them is the best choice.", false)
    ]),

    T("s-prot", "scheme", "Protection", "Pass protection", "I can explain slide, man and half-slide protection and the {hot} throw.", [
      C("More rushers than blockers", "We have five linemen and maybe a back or tight end to block. The defense can rush four, five, six or more. If they bring more than we block, the ball comes out fast: the {hot} throw.",
        mc("What's the {hot} throw?", "A quick throw when they rush more than we can block", "A deep shot", "A screen", "A throw out of bounds")),
      C("{slide} and {man}", "**{slide}:** the line steps one way and blocks gaps. **{man}:** each blocker has a defender by count.",
        mt("Match the protection.", [["{slide}", "The line steps one way and blocks gaps"], ["{man}", "Each blocker has a defender by count"]])),
      C("Half-slide", "The most common: part of the line slides one way, the other side blocks man, and the back takes the extra rusher on his side.",
        tf("In half-slide, the back takes the extra rusher on his side.", true), { lv: "i" }),
      C("The Mike call", "The center or QB calls out the **{mike}**: the linebacker the protection is counted from. Everyone's assignment comes off that call. A wrong Mike call leaves a rusher free.",
        mc("Why does the Mike call matter so much?", "Everyone's protection assignment comes off it", "It's the snap count", "It tells the QB where to throw", "It's the coverage"), { lv: "i" })
    ], [
      tf("A 5-man protection can block six rushers.", false, "Five blockers can only block five; the sixth means a {hot} throw."),
      mc("Who usually makes the Mike call?", "The center or QB", "A receiver", "The coach in the stands", "The referee")
    ]),

    T("s-quick", "scheme", "Pass game", "Quick game: {slantflat}, hitches and {stick}", "I can run my route on our quick game and know the QB's read.", [
      C("Quick throws", "Quick-game throws come out in about a second and a half. They beat blitzes and soft corners and keep us ahead of the chains.",
        mc("What do quick-game throws beat?", "Blitzes and soft corners", "Deep safeties", "Nothing", "A prevent defense only")),
      C("{slantflat}", "Outside receiver runs a slant, inside receiver runs to the flat. The QB reads the flat defender: if he widens, throw the slant; if he sits, throw the flat.",
        mc("The flat defender widens with the flat route. Where's the ball going?", "The slant", "The flat", "Throw it away", "Check down"), { dia: SF }),
      C("Hitches", "Receivers push to 5-6 yards and turn around. Great against corners playing far off.",
        tf("Hitches are best against corners playing far off.", true)),
      C("{stick}", "Flat, a stick route at 5-6 yards that settles in open space, and a go to clear it out.",
        tap("{stick} to the trips side: tap the receiver running the stick route.", { o: Q3.o.map(function (p) { return [p[0], p[1], ""] }), L: noCap(STICK).L, vy: [-8, 18] }, spotsF("3x1", ["Y", "H", "Z", "X"]), 1, "The middle receiver of trips runs the stick."), { dia: STICK })
    ], [
      mt("Match the route on {stick}.", [["Outside receiver", "Go to clear"], ["Middle receiver", "Stick at 5-6 yards"], ["Inside receiver", "Flat"]]),
      tf("If the QB holds the ball on quick game, it often becomes a sack.", true)
    ]),

    T("s-drop", "scheme", "Pass game", "Dropback concepts", "I can name our dropback concepts and the defender each one attacks.", [
      C("{smash}", "Hitch outside, corner route inside. It puts the corner in a bind: he can't cover both.",
        mc("{smash} attacks which defender?", "The corner", "The nose tackle", "The Mike", "The punter"), { dia: SMASH }),
      C("{verts}", "Four receivers go deep. Against two or three deep defenders, somebody's open.",
        tf("{verts} sends four receivers deep.", true), { dia: VERTS }),
      C("{mesh}", "Two shallow crossers rub past each other under the linebackers. Great against man coverage.",
        mc("{mesh} is best known for beating:", "Man coverage", "A blitz with no coverage", "Field goals", "Punts"), { dia: MESH }),
      C("{flood}", "Three receivers at three levels on one side: deep, middle and flat. One defender can't cover two levels.",
        ord("Order the {flood} routes from deepest to shortest.", ["Corner (deep)", "Out (middle)", "Flat"]), { dia: FLOOD }),
      C("{dagger} and {ycross}", "**{dagger}:** a seam clears the middle, then a deep dig comes in behind the linebackers. **{ycross}:** the Y runs a deep crossing route with a post and a check-down.",
        mt("Match the concept to what it does.", [["{dagger}", "Seam clears, deep dig comes behind it"], ["{ycross}", "Y runs a deep crosser"], ["{smash}", "Hitch and corner on one side"], ["{mesh}", "Two shallow crossers rub"]]), { lv: "i" }),
      C("Pairing", "Coordinators pair a concept that beats one deep safety with one that beats two, so one side is always good. The QB picks the side from the safeties.",
        mc("Why pair two concepts on one play?", "So one side always has a good look", "To confuse the QB", "It's a rule", "To run more clock"), { lv: "a" })
    ], [
      tap("Tap the receiver running the corner route on {smash} (left side).", { o: Q2.o.map(function (p) { return [p[0], p[1], ""] }), L: noCap(SMASH).L, vy: [-8, 18] }, spotsF("2x2", ["X", "H", "Q", "R"]), 1),
      tf("{flood} puts three receivers at three depths on one side.", true),
      mc("Which concept is a classic answer to man coverage?", "{mesh}", "{verts}", "{smash}", "A QB sneak")
    ]),

    T("s-pa", "scheme", "Pass game", "Play-action and boots", "I can sell a play-action fake and run my part of a boot.", [
      C("The fake", "Play-action fakes a run, pulls the linebackers and safeties forward, then throws behind them.",
        mc("What is play-action trying to do?", "Pull defenders forward, then throw behind them", "Run out the clock", "Draw a penalty", "Fool our own line")),
      C("Sell it", "Linemen look like they're run blocking. The back carries out his fake like he has the ball, all the way.",
        tf("On play-action, the back should stop his fake once the QB pulls the ball.", false, "Carry the fake out all the way.")),
      C("Boots", "On a boot, the QB fakes one way and rolls out the other with receivers flooding that side. He reads deep to short: deep crosser, then the flat.",
        ord("The QB's read on a boot, in order.", ["Deep crosser", "Flat"])),
      C("Off our best runs", "Play-action works best off the runs we call the most. Our best run fake is our best shot play.",
        mc("Play-action works best off:", "The runs we call the most", "Runs we never call", "Punts", "Kneel downs"), { lv: "i" })
    ], [
      tf("On a boot, the QB rolls away from the run fake.", true),
      mc("Who has to sell play-action?", "Everyone: the line, the back and the QB", "Only the QB", "Only the receivers", "Nobody")
    ]),

    T("s-screen", "scheme", "Pass game", "Screens", "I can explain how our screens work and my job on them.", [
      C("Why screens", "Screens let the rush come, then throw behind it with blockers set up in front. They punish defenses that rush hard and play deep.",
        mc("When are screens best?", "Against heavy pressure and soft coverage", "On 4th and 1 every time", "Only in the red zone", "Never")),
      C("{bubble}", "The slot bubbles back and out at the snap; the outside receiver blocks the corner.",
        tf("On {bubble}, the outside receiver blocks the corner.", true)),
      C("Running back screen", "Linemen let the rushers through, then release to set up a wall in front of the back. Sell pass for a count, then go.",
        mc("On a running back screen, what do the linemen do first?", "Sell pass, let the rush come", "Block downfield right away", "Pull to the other side", "Stay in their stance")),
      C("Timing", "Release too early and the defense reads it; too late and the QB gets sacked. Count it out the same way every rep.",
        tf("Timing on a slow screen is everything.", true), { lv: "i" })
    ], [
      mt("Match the screen to who catches it.", [["{bubble}", "The slot receiver"], ["Running back screen", "The back"], ["Tunnel screen", "A receiver coming back inside"]]),
      tf("Screens punish defenses that rush hard.", true)
    ]),

    T("s-rpo", "scheme", "Pass game", "RPOs", "I can explain how an {rpo} reads one defender to hand off or throw.", [
      C("A run with a pass attached", "An {rpo} is a run play with a pass tagged on. The line blocks the run. The QB reads one defender and hands off or throws.",
        tf("On an RPO, the offensive line blocks the run.", true)),
      C("The read", "If the read defender plays the run, throw. If he plays the pass, hand it off.",
        mc("The read defender plays the run. What happens?", "The QB throws", "The QB hands off", "The QB punts", "The QB kneels")),
      C("Before or after the snap", "- **Pre-snap:** the QB counts the box or checks a matchup and decides before the snap.\n- **Post-snap:** the QB reads a defender during the mesh.",
        mt("Match the kind of RPO.", [["Pre-snap", "Decide before the snap from the look"], ["Post-snap", "Read a defender during the mesh"]]), { lv: "i" }),
      C("Linemen downfield", "Linemen can't go far downfield when a pass is thrown, so RPO throws are quick. Linemen: know your limit.",
        mc("Why are RPO throws usually quick?", "Linemen can't go far downfield when a pass is thrown", "QBs can't throw deep", "It's a rule that RPOs are short", "The back blocks"), { lv: "i" })
    ], [
      tf("On an RPO, the read defender decides where the ball goes.", true),
      mc("What does the receiver do on an RPO?", "Runs his route like the ball is coming", "Blocks every time", "Stands still", "Runs a fake handoff")
    ])
  ]);
})();
