/* Football Library: Offenses and Situational football. Each lesson: objective, short parts each with a check, exit ticket questions. */
(function () {
  var L = window.SolLib, F = L.FORM, T = L.T, C = L.C, mc = L.mc, tf = L.tf, ord = L.ord, mt = L.mt, tap = L.tap;
  function f(name, cap) { return { o: F[name](), cap: cap, vy: [-9, 4] } }
  function hl(name, labs, cap, more) { var s = f(name, cap); s.hl = labs; if (more) for (var k in more) s[k] = more[k]; return s }
  var MOT = { o: F["2x2"](), vy: [-9, 4], L: [{ p: [[-13, -1.2], [-2, -2.2], [8, -2.2]], k: "m" }], hl: ["H"], cap: "Motion: the H moves across the formation before the snap, never toward the line." };
  function blank(name) { return { o: F[name]().map(function (p) { return [p[0], p[1], ""] }), vy: [-9, 4] } }
  function spots(name, labs) { var a = F[name](); return labs.map(function (l) { var p = a.filter(function (q) { return q[2] === l })[0]; return [p[0], p[1]] }) }
  L.add([
    // ---------------- Offenses ----------------
    T("o-pers", "off", "Structure", "Personnel groupings", "I can read a personnel number like 11 or 21 and say who's on the field.", [
      C("Two digits", "Personnel is written as two digits: **backs first, tight ends second**. The rest are receivers.\n11 = one back, one tight end, three receivers.",
        mc("What does 11 personnel mean?", "One back, one tight end", "Eleven players", "One receiver and one back", "Two backs, no tight end")),
      C("The common groups", "- **10:** 1 back, 0 TE (4 receivers).\n- **11:** 1 back, 1 TE.\n- **12:** 1 back, 2 TE.\n- **20:** 2 backs, 0 TE.\n- **21:** 2 backs, 1 TE.",
        mt("Match the personnel.", [["10", "1 back, 0 tight ends"], ["12", "1 back, 2 tight ends"], ["21", "2 backs, 1 tight end"], ["20", "2 backs, 0 tight ends"]])),
      C("Why it matters", "The defense matches our personnel. Bigger groups bring bigger defenders; smaller groups bring more defensive backs. Run against small, throw against big.",
        tf("When the defense brings in an extra DB, running the ball can be a good matchup.", true), { lv: "i" }),
      C("Know your group", "Listen for the personnel call when we substitute. If your group is called, get on the field fast; if not, get off.",
        mc("The coach calls 12 personnel and you're the third receiver. What do you do?", "Come off the field", "Stay on", "Line up at tight end", "Ask the referee"))
    ], [
      mc("In personnel numbers, what does the first digit count?", "Backs", "Tight ends", "Receivers", "Linemen"),
      mc("How many receivers are in 10 personnel?", "4", "3", "2", "5")
    ]),

    T("o-forms", "off", "Structure", "Formations and strength", "I can line up in our formations and find the strength.", [
      C("Our formations", "- **{f2x2}:** two receivers to each side.\n- **{f3x1}:** three to one side, one to the other.\n- **{fempty}:** no back in the backfield.\n- **{fi}:** two backs behind the QB.\n- **{fpistol}:** QB about 4 yards deep, back right behind him.",
        mt("Match the formation.", [["{f2x2}", "Two receivers each side"], ["{f3x1}", "Three to one side"], ["{fempty}", "No back"], ["{fpistol}", "QB 4 yards deep, back behind him"]]), { dia: f("2x2", "{f2x2}") }),
      C("{f3x1}", "Three receivers to one side, one to the other. The three-receiver side is the strong side.",
        tap("{f3x1}: tap the single receiver on the weak side.", blank("3x1"), spots("3x1", ["X", "Y", "H", "Z"]), 0, "The X is alone on the weak side."), { dia: f("3x1", "{f3x1}") }),
      C("Strength", "The **strength** is usually the side with more receivers or the tight end. Defenses set their front and coverage to the strength.",
        mc("In {f3x1}, which side is the strength?", "The three-receiver side", "The single-receiver side", "The boundary always", "There isn't one"), { dia: hl("3x1", ["Y", "H", "Z"], "{f3x1}: the three-receiver side (ringed) is the strength.") }),
      C("Spread and tight", "Spread formations pull defenders out of the box. Tight formations add blockers, and the defense adds defenders to match.",
        tf("Spread formations pull defenders out of the box.", true), { lv: "i", dia: L.defense("425", "c3", { form: "empty", cap: "Spread ({fempty}): defenders have to leave the box to cover receivers." }) })
    ], [
      tap("{f2x2}: tap the slot receiver on the right.", blank("2x2"), spots("2x2", ["X", "H", "Y", "Z"]), 2),
      tf("{fempty} has no back in the backfield.", true)
    ]),

    T("o-motion", "off", "Structure", "Motions and shifts", "I can run our motions legally and explain why we use them.", [
      C("Motion and shift", "**Motion:** one player moves sideways or backward before the snap, never toward the line. **Shift:** two or more players move, then everyone is set for a full second.",
        mt("Match the move.", [["Motion", "One player moving at the snap"], ["Shift", "Players change spots, then all set a full second"]]), { dia: MOT }),
      C("Why motion", "- See if it's man or zone.\n- Change the strength and the defense's alignment.\n- Get a running start or a better blocking angle.\n- Add a blocker to one side.",
        mc("A defender follows the motion man across the formation. What did we learn?", "It's probably man coverage", "It's Cover 3", "It's a run blitz", "Nothing"), { dia: L.defense("425", "c1", { cap: "Watch the defender over the motion man: if he runs with him, it's man.", L: [{ p: [[-13, -1.2], [-2, -2.2], [8, -2.2]], k: "m" }, { p: [[-13, 5], [-2, 4], [8, 4]], k: "d" }] }) }),
      C("Timing", "Motion is timed to the snap. Start on the QB's signal, keep the same speed, and be where you need to be when the ball is snapped.",
        tf("A motion man can change speed however he wants.", false, "Same speed every time so the timing works."), { lv: "i", dia: MOT })
    ], [
      tf("A player in motion can be moving toward the line at the snap.", false),
      mc("How long must everyone be set after a shift?", "A full second", "Three seconds", "No time", "Until the QB says go")
    ]),

    T("o-systems", "off", "Systems", "Offensive systems", "I can describe the big offensive systems and what each is built on.", [
      C("Spread and Air Raid", "**Spread:** shotgun, wide splits, lots of receivers to run and throw into space. **Air Raid:** a pass-first spread that reps a short list of concepts over and over.",
        mc("Which system is pass-first with a short list of concepts?", "Air Raid", "Wing-T", "Flexbone", "Pro style")),
      C("Veer and shoot", "Very wide receiver splits that stretch the defense sideline to sideline, a downhill run game, and vertical shots.",
        tf("The veer and shoot uses very wide receiver splits.", true)),
      C("Wing-T and option", "**Wing-T:** misdirection with pulling linemen: buck sweep, trap, counter. **Flexbone / triple option:** two slotbacks and a fullback, built on reading defenders.",
        mt("Match the system.", [["Wing-T", "Misdirection with pulling linemen"], ["Flexbone", "Built on reading defenders"], ["Pro style", "Tight ends, fullbacks, balanced run and pass"], ["Spread", "Shotgun and wide splits"]])),
      C("Constraint plays", "Every system has base plays and **constraint plays**: screens, play-action, boots and reverses that punish a defense for overplaying the base.",
        mc("What's a constraint play?", "A play that punishes a defense for overplaying our base plays", "A play we must run every drive", "A penalty", "A two-point play"), { lv: "i" })
    ], [
      tf("Every system is trying to make a defender wrong or outnumber the defense somewhere.", true),
      mc("Which of these is a constraint play?", "A screen", "Our base run", "A kneel down", "A punt")
    ]),

    T("o-tempo", "off", "Systems", "Tempo and no-huddle", "I can line up fast in our tempo and get the call from the sideline.", [
      C("No-huddle", "The offense gets the call from the sideline by signals or boards instead of huddling.",
        tf("In a no-huddle offense, the call comes from the sideline.", true)),
      C("Fast and slow", "**Fast tempo** tires the defense and limits their substitutions. **Slow tempo** runs the clock. We pick by the situation.",
        mc("What's one reason to go fast?", "The defense can't substitute easily", "To run the clock down", "To allow more huddles", "To avoid penalties")),
      C("Everyone fast", "Tempo only works if all eleven get lined up and know the call. One slow player kills it.",
        tf("Tempo works even if one player is slow getting lined up.", false))
    ], [
      mc("With a lead late in the game, which tempo do we usually use?", "Slow", "Fast", "No tempo", "Whatever the defense wants"),
      tf("Fast tempo limits the defense's substitutions.", true)
    ]),

    // ---------------- Situational ----------------
    T("x-dd", "sit", "Every down", "Down and distance", "I can tell what each down and distance means for my job.", [
      C("What each down means", "- **1st and 10:** anything goes; gain 4+ to stay ahead.\n- **2nd and long:** need a chunk.\n- **2nd and short:** a free down to take a shot.\n- **3rd and short:** runs, quick throws, QB keepers.\n- **3rd and long:** passes past the sticks.",
        mt("Match the situation to what's likely.", [["3rd and 1", "A run or quick throw"], ["3rd and 12", "A pass past the sticks"], ["2nd and 2", "A shot down the field"]])),
      C("Past the sticks", "On 3rd down, a route that ends short of the line to gain needs yards after the catch. Know where the sticks are and get past them.",
        mc("On 3rd and 8, where should your route usually end?", "Past the line to gain", "At the line of scrimmage", "Behind the QB", "It doesn't matter")),
      C("Defense", "Defenses bring their best pressure on 3rd and long and their best run defense on 3rd and short. Expect it.",
        tf("Defenses often blitz on 3rd and long.", true))
    ], [
      mc("2nd and 2 is often a good time to:", "Take a shot down the field", "Punt", "Kneel", "Call a timeout"),
      tf("On 3rd and short, the offense usually needs a deep pass.", false)
    ]),

    T("x-zones", "sit", "Every down", "Field zones", "I can explain how our plays change from backed up to the goal line.", [
      C("The zones", "- **Backed up** (inside our 10): protect the ball, avoid a safety.\n- **Open field:** the whole playbook.\n- **Red zone** (inside their 20): the field shrinks.\n- **Goal line** (inside their 5): short yardage, every blocker.",
        ord("Order the zones from our end zone to theirs.", ["Backed up", "Open field", "Red zone", "Goal line"])),
      C("Backed up", "Get a first down to get room. Avoid long-developing plays where a sack is a safety.",
        mc("Backed up at our own 3, what's the top priority?", "Protect the ball and avoid a safety", "A deep shot", "A trick play", "Kneeling")),
      C("Red zone", "The end zone takes away deep routes, so defenders play tighter. Fades, slants, play-action and QB runs are red zone plays.",
        tf("Defenses play tighter in the red zone because the end zone takes away deep space.", true))
    ], [
      mc("What's the red zone?", "Inside the opponent's 20", "Inside our own 20", "Midfield", "The end zone"),
      tf("Inside our own 10, avoiding a sack is extra important.", true)
    ]),

    T("x-2min", "sit", "The clock", "Two-minute offense", "I can play fast and smart with the clock at the end of a half.", [
      C("Every second counts", "At the end of a half we need points with little time. Get lined up fast, know the next call, and stop the clock when we need to.",
        tf("In the two-minute offense, getting lined up fast matters.", true)),
      C("Stopping the clock", "- Get **out of bounds** after a catch.\n- An **incomplete pass** stops the clock.\n- A **timeout**.\n- A **spike** (the QB throws the ball into the ground right after the snap).",
        mc("You catch a pass near the sideline with 30 seconds left and no timeouts. What do you do?", "Get out of bounds", "Cut back inside", "Fall down in bounds", "Lateral it")),
      C("Plays for it", "Outside routes to get out of bounds, the middle of the field when we have timeouts, quick throws against soft coverage.",
        mc("With no timeouts left, which route is usually best?", "An outside-breaking route", "A deep crossing route", "A run up the middle", "A screen to the middle"), { lv: "i" })
    ], [
      mt("Match the action to what it does to the clock.", [["Out of bounds", "Stops it"], ["Incomplete pass", "Stops it"], ["Tackled in bounds", "Keeps it running"]]),
      tf("A spike stops the clock.", true)
    ]),

    T("x-4min", "sit", "The clock", "Four-minute offense", "I can help us finish a game with the lead.", [
      C("Run the clock", "With a lead late, we want to keep the ball and run the clock. Stay in bounds and protect the ball.",
        mc("Late in the game with the lead, the runner is near the sideline. What should he do?", "Stay in bounds", "Run out of bounds", "Lateral it", "Fall down on purpose")),
      C("No turnovers, no incompletions", "A turnover gives them life. An incomplete pass stops the clock. Our best runs and safe throws finish games.",
        tf("Incomplete passes help the four-minute offense.", false, "They stop the clock.")),
      C("First downs end games", "Every first down takes more time off. Fight for every yard and keep the chains moving.",
        mc("What ends the game fastest when we have the lead?", "First downs", "Punts", "Incomplete passes", "Timeouts"))
    ], [
      tf("Protecting the ball is the top priority with a late lead.", true),
      mc("When can we take a knee to end the game?", "When the clock and their timeouts let us", "Any time", "Only on 4th down", "Never")
    ]),

    T("x-4th", "sit", "Decisions", "4th down and two-point plays", "I can explain why we go for it, kick or punt, and be ready for each.", [
      C("Three choices", "On 4th down we can **punt**, kick a **field goal**, or **go for it**. After a touchdown we can kick for one or **go for two**.",
        mc("Which is NOT a choice on 4th down?", "Take a free first down", "Punt", "Kick a field goal", "Go for it")),
      C("Why we go for it", "When it's short and we're near midfield or past it, going for it often gives us the best chance to win. Be ready: 4th down plays are the biggest plays of the game.",
        tf("On 4th and short near midfield, going for it can be the right call.", true)),
      C("Be ready on every 4th down", "Know the 4th down and two-point plays on the call sheet and your job on each. Don't be surprised when we stay on the field.",
        mc("We stay on the field on 4th and 1. What should you already know?", "Our short-yardage plays and your job", "Nothing: it's a surprise", "The punt team only", "The halftime plan"))
    ], [
      tf("After a touchdown, a team can go for two.", true),
      mc("A two-point try is worth:", "2 points", "1 point", "3 points", "6 points")
    ]),

    T("x-half", "sit", "The clock", "Timeouts and end of half", "I can help manage timeouts and the end of a half.", [
      C("Save timeouts", "Each team gets three timeouts per half. Save them for the end of the half unless we need one to avoid a penalty or a wrong call.",
        tf("Teams should use timeouts early so they don't waste them.", false)),
      C("On defense when we're behind", "Late in a game when we're behind, use timeouts on defense right after a running play to save clock.",
        mc("Late in a game while we're behind, when does the defense call timeout?", "Right after a running play", "Right after an incomplete pass", "Before the kickoff", "Never")),
      C("Sudden change", "After a turnover, the defense goes right back out. Hold them to a field goal or less and that's a win.",
        tf("After a turnover, holding the other team to a field goal is a win for the defense.", true))
    ], [
      mc("How many timeouts does each team get per half?", "Three", "Two", "Four", "One"),
      tf("Every player should know the score, time, timeouts and down late in a half.", true)
    ])
  ]);
})();
