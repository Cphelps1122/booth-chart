/* Football Library: Football 101 — what every player needs to know about the game. Each lesson: objective, short parts each with a check, exit ticket questions. */
(function () {
  var L = window.SolLib, T = L.T, C = L.C, mc = L.mc, tf = L.tf, ord = L.ord, mt = L.mt, tap = L.tap, F = L.FORM;
  // a formation with no letters, and the spots of the players named
  function blank(name, more) { var s = { o: F[name]().map(function (p) { return [p[0], p[1], ""] }), vy: [-9, 4] }; if (more) for (var k in more) s[k] = more[k]; return s }
  function spots(name, labs) { var f = F[name](); return labs.map(function (l) { var p = f.filter(function (q) { return q[2] === l })[0]; return [p[0], p[1]] }) }
  function ring(name, labs, cap) { var s = { o: F[name](), vy: [-9, 4], hl: labs, cap: cap }; return s }
  var FIELD = { o: [], vx: [-27, 27], vy: [-6, 24], t: [[-24, 2, "Sideline"], [0, 22, "Downfield"]], L: [{ p: [[-5.5, -4], [-5.5, 22]], k: "d" }, { p: [[5.5, -4], [5.5, 22]], k: "d" }], cap: "The dashed lines are the hashes. Every play starts on or between them." };
  var DEF = L.defense("43", "c2", { cap: "" });
  function defBlank() { var d = L.defense("43", "c2", {}); d.d = d.d.map(function (p) { return [p[0], p[1], "•"] }); d.z = []; return d }
  L.add([
    // ---------------- Unit: The game ----------------
    T("f-field", "basics", "The game", "The field", "I can name the parts of a football field and tell field from boundary.", [
      C("100 yards and two end zones", "The field is 100 yards from goal line to goal line. Each end has a 10-yard **end zone**. Get the ball into the other team's end zone and you score.\nThe field is 53 1/3 yards wide. The lines on each side are the **sidelines**; the lines at the back of the end zones are the **end lines**.",
        mc("How long is the field from goal line to goal line?", "100 yards", "120 yards", "80 yards", "53 yards", "The end zones add 10 yards on each end, but goal line to goal line is 100.")),
      C("Yard lines and numbers", "A line crosses the field every 5 yards. The numbers count up every 10 yards from each goal line to the **50**, the middle of the field.\nThe numbers are painted so the top points toward the closest goal line. Use them to know where you are without looking at the sideline.",
        tf("The yard-line numbers count up from each goal line to the 50 at midfield.", true)),
      C("Hashes", "Two rows of short marks run down the middle of the field: the **hashes**. Every play starts with the ball on the left hash, the right hash, or between them.\nIf a play ends outside the hashes, the officials move the ball back to the nearest hash.",
        mc("A run ends near the sideline. Where does the next play start?", "On the nearest hash", "Right where the runner went down", "In the middle of the field", "On the sideline", "The ball always comes back in to the hash."), { dia: FIELD }),
      C("Field and boundary", "When the ball is on a hash, one side of the field is wide and the other is short.\n- The **field** side is the wide side.\n- The **boundary** side is the short side, closest to the sideline.\nCoaches line players up and call plays by field and boundary, so check it before every snap.",
        mc("The ball is on the right hash. Which side is the boundary?", "The right side", "The left side", "Neither side", "Whichever side our bench is on", "The boundary is the short side: the side the ball is closest to."))
    ], [
      mc("What are the short marks that run down the middle of the field called?", "Hashes", "Yard lines", "End lines", "Pylons"),
      tf("The field side is the short side of the field.", false, "The field side is the wide side. The boundary is the short side."),
      mt("Match each part of the field.", [["End zone", "Where you score a touchdown"], ["Sideline", "The out-of-bounds line on each side"], ["Hashes", "Where every play starts"], ["50", "The middle of the field"]])
    ]),

    T("f-game", "basics", "The game", "How a game runs", "I can explain how a football game starts, how it's timed, and what happens at halftime.", [
      C("Four quarters", "A high school game has four quarters. After the 2nd quarter is **halftime**. Teams switch ends of the field after the 1st and 3rd quarters.\nThe clock stops for some plays (like an incomplete pass) and keeps running for others. Your coaches will teach you which.",
        mc("When is halftime?", "After the 2nd quarter", "After the 1st quarter", "After the 3rd quarter", "There isn't one")),
      C("The coin toss", "Before the game, captains meet the officials at midfield for the coin toss. The winner picks: kick, receive, defend a goal, or put the choice off to the second half (defer).\nMost teams that win the toss defer, so they get the ball to start the second half.",
        tf("If a team defers after winning the coin toss, it gets to choose at the start of the second half.", true)),
      C("Kickoff", "Each half starts with a **kickoff**. One team kicks the ball deep; the other team catches it and tries to return it.\nThere's also a kickoff after every touchdown and field goal: the team that scored kicks to the other team.",
        mc("Your team just kicked a field goal. What happens next?", "Your team kicks off to the other team", "The other team kicks off to you", "You get the ball back at the 25", "The quarter ends")),
      C("The play clock and timeouts", "The offense has a set amount of time to snap the ball after the officials get it ready. That's the **play clock**. Run out of time and it's a delay of game penalty.\nEach team gets three timeouts per half. Only a coach or a player on the field can call one.",
        mc("What happens if the play clock runs out before the snap?", "Delay of game penalty", "The down is replayed", "The other team gets the ball", "Nothing")),
      C("Overtime", "If the score is tied at the end of the 4th quarter, the game goes to overtime. Each team gets a turn on offense starting from the same spot. Your coaches will teach the exact rules we play under.",
        tf("In overtime, each team gets a turn on offense.", true))
    ], [
      mc("What starts each half?", "A kickoff", "A punt", "A coin toss", "A play from the 20"),
      mc("How many timeouts does a team get each half?", "Three", "One", "Two", "Five"),
      ord("Put the start of a game in order.", ["Coin toss", "Opening kickoff", "First play from scrimmage"])
    ]),

    T("f-score", "basics", "The game", "Scoring", "I can name every way to score and how many points each is worth.", [
      C("Touchdown: 6", "Carry the ball across the goal line or catch it in the end zone. The ball only has to break the plane of the goal line: the front edge of the line, going straight up.",
        mc("A runner reaches the ball over the goal line before he's tackled, but his feet are still at the 1. Is it a touchdown?", "Yes: the ball broke the plane", "No: his feet must be in", "Only if he falls in", "Only on a pass", "It's the ball that has to cross, not the player.")),
      C("After a touchdown: 1 or 2", "After a touchdown the team gets one try:\n- Kick it through the uprights: **1 point**.\n- Run or pass it into the end zone from close in: **2 points**.",
        mt("Match the try to the points.", [["Kick through the uprights", "1 point"], ["Run or pass into the end zone", "2 points"]])),
      C("Field goal: 3", "On any down, the offense can try to kick the ball through the uprights from where the ball is. Good is 3 points. Teams usually try one on 4th down when they're close enough.",
        tf("A field goal is worth 3 points.", true)),
      C("Safety: 2", "If the defense tackles the ball carrier in his own end zone, the defense gets 2 points. The team that gave up the safety then has to kick the ball away to the other team.",
        mc("Our running back is tackled in our own end zone. What happens?", "The other team gets 2 points and we kick to them", "Nothing: we get another down", "The other team gets 6 points", "We get the ball at the 20"))
    ], [
      mt("Match the score to the points.", [["Touchdown", "6"], ["Field goal", "3"], ["Safety", "2"], ["Kick after a touchdown", "1"]]),
      mc("What has to cross the goal line for a running touchdown?", "The ball", "Both feet", "The runner's helmet", "The whole body"),
      tf("After a safety, the team that gave it up gets the ball back.", false, "They have to kick it away to the team that scored.")
    ]),

    T("f-downs", "basics", "The game", "Downs and the chains", "I can explain downs and distance and read a down-and-distance call like 3rd and 4.", [
      C("Four tries to make 10 yards", "The offense gets four tries, called **downs**, to gain 10 yards. Make it and you get a **first down**: four new tries.\nDon't make it in four and the other team gets the ball. That's why teams usually punt on 4th down.",
        mc("How many yards does the offense need for a first down?", "10", "5", "15", "20")),
      C("Reading down and distance", "\"2nd and 6\" means it's the second try and the offense needs 6 more yards.\n\"3rd and goal\" means the line to gain is the goal line: score or you don't make it.\nKnow the down and distance on every snap. It changes what you expect the other team to do.",
        mc("It's 1st and 10. You run for 4 yards. What's next?", "2nd and 6", "1st and 6", "2nd and 4", "3rd and 6")),
      C("The chains", "On the sideline, the chain crew holds two poles joined by a 10-yard chain. The back pole marks where the series started; the front pole is the **line to gain**. A third pole shows the down.\nWhen it's close, the officials bring the chains onto the field to measure.",
        tf("The front pole of the chains marks the line to gain.", true)),
      C("Losing yards", "A sack, a tackle for loss, or a penalty can push the offense back. Lose 3 yards on 1st and 10 and it's 2nd and 13.\nThat's why we say: no negative plays. Staying ahead of the chains keeps the whole playbook open.",
        mc("It's 1st and 10 and you lose 3 yards. What's next?", "2nd and 13", "2nd and 7", "1st and 13", "2nd and 10"))
    ], [
      mc("It's 3rd and 2 and you gain 5 yards. What happens?", "1st and 10", "4th and 2", "3rd and goal", "2nd and 10", "5 yards is more than the 2 you needed, so it's a new set of downs."),
      mc("What usually happens on 4th down if the offense is far from the line to gain?", "They punt", "They kick off", "They get a free first down", "The defense gets 2 points"),
      ord("Put these downs in order for a drive that keeps losing ground.", ["1st and 10", "2nd and 13", "3rd and 15", "4th and 15"])
    ]),

    // ---------------- Unit: Positions ----------------
    T("f-off-pos", "basics", "Positions", "Offensive positions", "I can name all 11 offensive spots and say what each one does.", [
      C("The offensive line", "Five linemen: the **center** in the middle, a **guard** on each side of him, and a **tackle** outside each guard. The center snaps the ball.\nThey block on runs and protect the quarterback on passes. Linemen can't catch a forward pass.",
        tap("Tap the center.", blank("2x2"), spots("2x2", ["Q", "C", "R", "H"]), 1, "The center is in the middle of the line and snaps the ball."), { dia: L.dia ? { o: F["2x2"]().slice(0, 5), vy: [-3, 3], vx: [-8, 8], cap: "Left tackle, left guard, center, right guard, right tackle." } : null }),
      C("Quarterback and running back", "The **{qb}** takes the snap. He hands off, runs, or throws. He's the one who gets the call to everyone.\nThe **{rb}** lines up in the backfield. He carries the ball, blocks, and catches passes.",
        mc("Who takes the snap?", "{qb}", "{rb}", "The tight end", "A guard"), { dia: ring("2x2", ["Q", "R"], "{qb} (Q) and {rb} (R) in the gun.") }),
      C("Receivers and tight end", "**Wide receivers** split out away from the line to catch passes and block downfield. A **slot** receiver lines up inside another receiver.\nThe **{te}** lines up next to a tackle. He blocks like a lineman and catches like a receiver.",
        tap("Tap the slot receiver on the left.", blank("2x2"), spots("2x2", ["X", "H", "Q", "Y"]), 1, "The slot lines up inside the outside receiver.")),
      C("Our letters", "We give each spot a letter so the call tells everyone where to go: {x}, {z}, {h}, {y} and the back. Learn your letter and every spot you might play.",
        mt("Match the spot to what it does.", [["Center", "Snaps the ball"], ["{qb}", "Hands off, runs or throws"], ["{te}", "Blocks next to the tackle and catches"], ["Wide receiver", "Splits out to catch passes"]]), { dia: { o: F["2x2"](), vy: [-8, 3], cap: "{f2x2}: the letters show each spot." } })
    ], [
      mc("How many offensive linemen are there?", "5", "4", "6", "7"),
      tf("An offensive tackle can catch a forward pass.", false, "Linemen are ineligible to catch a forward pass."),
      tap("Tap the quarterback.", blank("2x2"), spots("2x2", ["C", "Q", "R", "X"]), 1)
    ]),

    T("f-def-pos", "basics", "Positions", "Defensive positions", "I can name the three levels of a defense and what each one does.", [
      C("Defensive line", "Defensive **tackles** and **ends** line up across from the offensive line. They take on blocks to stop the run and rush the quarterback on passes.",
        mc("What's the defensive line's job on a pass?", "Rush the quarterback", "Cover the receivers", "Block for the QB", "Snap the ball"), { dia: L.defense("43", "c2", { cap: "4-3: E and T are the line, W M S are the linebackers, C and S are the secondary." }) }),
      C("Linebackers", "Linebackers line up behind the defensive line. They fill running lanes, cover backs and tight ends, and sometimes blitz.\nThe **{mike}** is the middle linebacker, the **{will}** is on the weak side and the **{sam}** is on the strong side.",
        tf("Linebackers line up behind the defensive line.", true)),
      C("The secondary", "**Cornerbacks** cover the wide receivers. **Safeties** play deepest; they stop long passes and help on the run. A **{nickel}** is a fifth defensive back who covers a slot receiver.",
        mc("Who usually plays deepest on defense?", "The safeties", "The defensive ends", "The Mike", "The nose tackle")),
      C("Three levels", "Think of a defense in three levels: the line, the linebackers, and the secondary. Each level has a job, and the whole defense breaks down when one player leaves his job.",
        ord("Order the levels from closest to the ball to deepest.", ["Defensive line", "Linebackers", "Secondary"]))
    ], [
      mt("Match the position to its job.", [["Defensive end", "Rushes the passer from the edge"], ["{mike}", "Middle linebacker"], ["Cornerback", "Covers a wide receiver"], ["Safety", "Deepest player; stops long passes"]]),
      tap("Tap the middle linebacker.", defBlank(), [[-4, 4.5], [1, 4.5], [6.3, 4.5], [-11, 12]], 1),
      tf("A nickel is an extra defensive lineman.", false, "A nickel is a fifth defensive back.")
    ]),

    T("f-st-pos", "basics", "Positions", "Special teams", "I can name the special teams units and what my job is on each.", [
      C("The kicking game", "Special teams are the plays with a kick: **kickoff**, **kick return**, **punt**, **punt return**, and **field goal / extra point** (plus the block team).\nOne play on special teams can swing a game as much as any play on offense or defense.",
        mc("Which of these is a special teams play?", "A punt", "A handoff", "A blitz", "A screen pass")),
      C("Kickers, snappers and holders", "The **kicker** kicks off and kicks field goals. The **punter** punts. The **long snapper** snaps on punts and kicks. The **holder** catches the snap and holds it for the kicker.",
        mt("Match the player to his job.", [["Punter", "Punts the ball"], ["Long snapper", "Snaps on punts and kicks"], ["Holder", "Holds the ball for the kicker"]])),
      C("Coverage and returns", "On coverage, stay in your lane and get to the ball carrier. On returns, find your man, get in front of him, and stay on your block.\nThe returner's first job is to catch the ball. A **fair catch** (waving one hand over his head) means he can't be hit and can't run.",
        tf("After a fair catch, the returner can still run with the ball.", false, "A fair catch ends the play where he catches it.")),
      C("Ball security on kicks", "A muffed punt is a live ball for the kicking team. If you're not sure you can catch it cleanly, let it go and get away from it.",
        mc("A punt is bouncing near you and you aren't sure you can catch it. What should you do?", "Get away from it", "Pick it up and run", "Bat it out of bounds", "Fall on it"))
    ], [
      mc("Who snaps the ball on a punt?", "The long snapper", "The center from offense always", "The holder", "The punter"),
      tf("Coverage players should stay in their lanes.", true),
      mc("How does a returner call for a fair catch?", "Wave one hand over his head", "Kneel down", "Point at the kicker", "Yell to the official")
    ]),

    // ---------------- Unit: Playing a snap ----------------
    T("f-signals", "basics", "Playing a snap", "Getting the call", "I can get the play call fast and right from the huddle, signals or a wristband.", [
      C("Three ways to get the call", "- **Huddle:** everyone gathers and hears the call from the QB.\n- **Signals:** the sideline shows the call with hand signs or boards, and nobody huddles.\n- **Wristband:** the sideline calls a number and you read your play off the card on your wrist.",
        mc("Your team doesn't huddle. How do you get the call?", "From signals or a wristband", "From the referee", "From the other team", "You make it up")),
      C("Listen to the whole call", "A call tells you the formation, the play, and sometimes the snap count and tags. Don't break the huddle or look away from the sideline until you have all of it.",
        tf("You can look away from the sideline once you hear the formation.", false, "Get the whole call: formation, play and any tags.")),
      C("Get lined up fast", "As soon as you have the call, sprint to your spot. Fast lining up gives the QB time to look at the defense and make a check.",
        mc("Why line up fast?", "So the QB has time to read the defense", "To use up the play clock", "Because it's a rule", "So the coach can see you"))
    ], [
      ord("Put these in order after a play ends.", ["Get back to the ball", "Get the call", "Line up in your spot", "Get set and know the snap count"]),
      mc("What does a call usually tell you first?", "The formation", "The score", "The down", "The defense")
    ]),

    T("f-lineup", "basics", "Playing a snap", "Lining up legally", "I can line up legally: on or off the line, in the right spot, set before the snap.", [
      C("Seven on the line", "The offense must have at least **7 players on the line of scrimmage** at the snap. The other 4 are in the backfield (at least 1 yard behind the line).\nIf you're a receiver, know whether you're **on** the line or **off** it. Ask if you're not sure.",
        mc("How many offensive players must be on the line of scrimmage?", "At least 7", "Exactly 5", "At least 9", "Any number"), { dia: { o: F["gun1"](), vy: [-9, 4], hl: [0, 1, 2, 3, 4, "Y", "X"], cap: "Seven on the line (ringed): five linemen, the Y and the X." } }),
      C("Who can catch a pass", "Only the two players on the **ends** of the line and the players in the **backfield** can catch a forward pass.\nIf a receiver lines up on the line outside the tight end, the tight end is covered up and can't catch a pass.",
        tf("The player on the end of the line can catch a forward pass.", true), { dia: { o: F["gun1"](), vy: [-9, 4], hl: ["X", "Y", "Q", "R", "H", "Z"], cap: "Eligible (ringed): the two ends of the line and everyone in the backfield." } }),
      C("Numbers matter", "Linemen wear numbers 50-79. Players wearing 50-79 can't catch a forward pass unless they report to the official first.\nIf you play more than one spot, know your number rules.",
        mc("A player wearing 64 lines up on the end of the line. What does he have to do to be eligible?", "Report to the official first", "Nothing", "Put his hand up", "Line up off the line"), { dia: { o: F["gun1"](), vy: [-9, 4], hl: [0, 1, 2, 3, 4], cap: "Linemen (ringed) wear 50-79 and can't catch a forward pass." } }),
      C("Be set", "Everyone has to be **set** (not moving) for a full second before the snap, except one player in motion. Linemen can't move once they've put a hand down.",
        tf("A lineman can adjust his stance after he puts his hand down as long as he's quick.", false, "Moving after you're set is a false start."), { dia: { o: F["gun1"](), vy: [-9, 4], cap: "Everyone set for a full second before the snap." } })
    ], [
      mc("Which players can catch a forward pass?", "The ends of the line and the backs", "Anyone on offense", "Only wide receivers", "Only players off the line"),
      tf("Backfield players must be at least 1 yard behind the line of scrimmage.", true),
      mc("What penalty is it if the offense doesn't have 7 on the line?", "Illegal formation", "Holding", "Offsides", "Pass interference")
    ]),

    T("f-stance", "basics", "Playing a snap", "Stance and start", "I can get into a good stance for my position and get off on the snap.", [
      C("Why stance matters", "A good stance lets you move fast in any direction without tipping the play. Same stance on every play so the defense can't tell run from pass.",
        mc("Why use the same stance on runs and passes?", "So the defense can't tell what's coming", "It's more comfortable", "It's a rule", "To save energy")),
      C("Two-point and three-point", "- **Two-point:** standing up, knees bent, weight on the balls of your feet. Receivers, backs, linebackers, DBs.\n- **Three-point:** one hand down. Linemen and some tight ends.\n- **Four-point:** both hands down. Some defensive linemen near the goal line.",
        mt("Match the stance to who usually uses it.", [["Two-point", "Receivers and defensive backs"], ["Three-point", "Offensive linemen"], ["Four-point", "Defensive linemen in short yardage"]])),
      C("The basics of every stance", "- Feet about shoulder width.\n- Weight on the balls of your feet, not your heels.\n- Knees bent, back flat, eyes up.\nFrom there, your first step decides the rep.",
        tf("In a good stance, your weight is on your heels.", false, "Weight on the balls of your feet so you can move.")),
      C("Get off", "Offense: move on the snap count. Defense: move on the ball. The player who moves first and low usually wins.",
        mc("What should a defensive lineman move on?", "The ball", "The QB's voice", "The crowd", "The referee"))
    ], [
      ord("Get into a stance in this order.", ["Feet shoulder width", "Bend the knees", "Back flat, eyes up", "Weight on the balls of the feet"]),
      tf("Most receivers use a two-point stance.", true)
    ]),

    T("f-snap", "basics", "Playing a snap", "Snap count, motion and shifts", "I can follow the snap count and know the rules for motion and shifts.", [
      C("The snap count", "The QB's cadence tells the offense when the ball is snapped. We change the count so the defense can't time it.\nMove before the snap and it's a **false start**. Know the count before you break the huddle.",
        mc("Why does the QB change the snap count?", "So the defense can't time the snap", "To run time off", "Because the rules say so", "To confuse the referee")),
      C("Motion", "One player can be moving at the snap, called **motion**. He can move sideways or backward, but not toward the line of scrimmage.\nOnly one player can move at a time.",
        tf("Two players can be in motion at the snap.", false, "Only one player can be moving at the snap.")),
      C("Shifts", "A **shift** is when two or more players change spots before the snap. After a shift, everyone has to be set for a full second before the ball is snapped.",
        mc("After a shift, what has to happen before the snap?", "Everyone is set for a full second", "The QB calls timeout", "One player goes in motion", "Nothing")),
      C("Defense moves on the ball", "On defense, the snap count doesn't matter: watch the ball. If you cross the line before the snap, it's **offsides**. Touch an offensive player before the snap and it's **encroachment**.",
        mc("A defender crosses the line before the snap. What is it?", "Offsides", "False start", "Holding", "Delay of game"))
    ], [
      mc("A player in motion at the snap can't be moving...", "Toward the line of scrimmage", "Sideways", "Backward", "In the backfield"),
      tf("Offensive players should guess the snap count to get a good start.", false, "Know the count. Guessing causes false starts.")
    ]),

    T("f-end", "basics", "Playing a snap", "What ends a play", "I can tell when a play is over, and I play until the whistle.", [
      C("Down, out, or incomplete", "A play ends when:\n- The ball carrier is **down**: a knee or anything but a hand or foot touches the ground.\n- He goes **out of bounds**.\n- A forward pass hits the ground (**incomplete**).\n- Someone scores.",
        mc("A runner's knee touches the ground. What happens?", "He's down; the play is over", "Nothing: keep playing", "It's a fumble", "It's a penalty")),
      C("Fumbles", "If the ball carrier drops the ball before he's down, it's a **fumble**. The ball is live: anyone can recover it. Scoop it or fall on it.\nA forward pass that hits the ground is incomplete, not a fumble. A backward pass that hits the ground is still live.",
        tf("A dropped backward pass is a live ball.", true)),
      C("Play to the whistle", "The officials blow the whistle when the play is over. Until you hear it, keep playing: keep blocking, keep chasing, go for the ball.\nAfter the whistle, stop. A hit after the whistle is a 15-yard penalty.",
        mc("When should you stop playing?", "When you hear the whistle", "When you think the runner is down", "When the crowd cheers", "When your man stops"))
    ], [
      mt("Match what happened to what it means.", [["Pass hits the ground", "Incomplete: play over"], ["Ball carrier drops it before he's down", "Fumble: live ball"], ["Runner steps on the sideline", "Out of bounds: play over"]]),
      tf("A forward pass that hits the ground is a fumble.", false, "It's incomplete.")
    ]),

    // ---------------- Unit: Penalties ----------------
    T("f-pen-pre", "basics", "Penalties", "Penalties before the snap", "I can name the penalties that happen before the snap and how to avoid them.", [
      C("Offense: false start", "An offensive player moves before the snap, like a lineman flinching or a receiver jumping early. **5 yards.**\nHow to avoid it: know the snap count and don't move until the ball does.",
        mc("A guard flinches before the snap. What's the penalty?", "False start: 5 yards", "Holding: 10 yards", "Offsides: 5 yards", "Nothing")),
      C("Defense: offsides and encroachment", "**Offsides:** a defender is past the line when the ball is snapped. **Encroachment:** a defender crosses and touches an offensive player before the snap. **5 yards** each.\nHow to avoid it: move on the ball, not on sound.",
        tf("Offsides and encroachment are 5-yard penalties.", true)),
      C("Formation and motion", "**Illegal formation:** fewer than 7 on the line. **Illegal motion:** a player moving toward the line at the snap. **Illegal shift:** not set for a full second after a shift. All **5 yards**.",
        mc("Only 6 players are on the line at the snap. What's called?", "Illegal formation", "False start", "Holding", "Clipping")),
      C("Delay of game", "The offense doesn't snap the ball before the play clock runs out. **5 yards.** Line up fast and it never happens.",
        mc("What causes delay of game?", "The play clock runs out", "A slow runner", "A long pass", "Too many timeouts"))
    ], [
      mt("Match the penalty to what happened.", [["False start", "Offensive player moves early"], ["Offsides", "Defender past the line at the snap"], ["Illegal formation", "Fewer than 7 on the line"], ["Delay of game", "Play clock runs out"]]),
      mc("What's the best way for the defense to avoid offsides?", "Move on the ball", "Move on the QB's voice", "Line up farther back", "Watch the crowd")
    ]),

    T("f-pen-play", "basics", "Penalties", "Penalties during the play", "I can name the penalties that happen during a play and the technique that prevents them.", [
      C("Holding", "Grabbing and pulling a player instead of blocking him. **10 yards.**\nMost holding happens when your feet stop and your hands grab. Keep your hands inside on his chest and your feet moving.",
        mc("What usually causes holding?", "Feet stop and hands grab", "Moving too fast", "Not knowing the snap count", "Wearing the wrong number")),
      C("Pass interference", "Blocking or grabbing a player so he can't catch a pass while the ball is in the air. It can be called on offense or defense.\nOn defense it's up to **15 yards** and an automatic first down. Play the ball, not the man.",
        tf("Pass interference can only be called on the defense.", false, "It can be on either team.")),
      C("Blocks from behind", "**Block in the back:** pushing a player from behind above the waist. **10 yards.** **Clipping:** hitting from behind below the waist. **15 yards.**\nIf you can't see his numbers, don't block him.",
        mc("You're chasing a play and the only defender near you has his back to you. What do you do?", "Don't block him from behind", "Push him in the back", "Hit him low", "Grab his jersey")),
      C("Ineligible downfield", "On a pass, linemen can't go more than a few yards past the line before the ball is thrown. **5 yards.** Know how far you can go on our RPOs and screens.",
        mc("Who can be called for ineligible downfield?", "An offensive lineman", "A wide receiver", "A safety", "The kicker"))
    ], [
      mt("Match the penalty to the yards.", [["Holding", "10"], ["Block in the back", "10"], ["Clipping", "15"], ["Ineligible downfield", "5"]]),
      tf("If you can see the defender's numbers, you can block him.", true)
    ]),

    T("f-pen-safety", "basics", "Penalties", "Personal fouls and safety", "I can name the personal fouls and play hard without hurting anyone or the team.", [
      C("Personal fouls: 15 yards", "These are the most costly penalties, and many come with an automatic first down:\n- **Facemask:** grabbing the facemask.\n- **Late hit:** hitting a player after the whistle or after he's out of bounds.\n- **Roughing the passer or kicker.**\n- **Horse collar:** pulling a runner down from inside the back of his collar.",
        mc("How many yards is a personal foul?", "15", "5", "10", "Half the distance")),
      C("Targeting", "**Targeting** is hitting with the crown of the helmet, or hitting a defenseless player in the head or neck. It's a 15-yard penalty and it can get a player **thrown out of the game**.\nTackle with your head up and your shoulder, and aim for the body.",
        tf("Targeting can get you thrown out of the game.", true)),
      C("Unsportsmanlike conduct", "Taunting, celebrating at an opponent, arguing with officials, or throwing your helmet: **15 yards**. Two in one game can get you ejected.\nScore, hand the ball to the official, and celebrate with your teammates.",
        mc("You score a touchdown. What's the right move?", "Hand the ball to the official and celebrate with your team", "Point at the defender", "Spike it at the other team", "Run to their sideline"))
    ], [
      mt("Match the foul to what happened.", [["Facemask", "Grabbing the facemask"], ["Horse collar", "Pulling a runner down by the back of the collar"], ["Late hit", "Hitting after the whistle"], ["Targeting", "Hitting with the crown of the helmet"]]),
      tf("Personal fouls can give the other team an automatic first down.", true),
      mc("What's the safe way to tackle?", "Head up, shoulder on the body", "Crown of the helmet first", "Grab the facemask", "Dive at the head")
    ]),

    T("f-ref", "basics", "Penalties", "Reading the officials", "I can read the most common officials' signals.", [
      C("Flags and whistles", "A yellow **flag** means a penalty. The play keeps going until the whistle; then the referee explains it and gives the yardage.\nNever stop playing because you see a flag.",
        tf("When a flag is thrown, you should stop playing.", false, "Keep playing until the whistle.")),
      C("Common signals", "- Both arms straight up: **touchdown** (or field goal good).\n- Arm pointing forward: **first down**.\n- Arms waving across the body: **incomplete pass** or no good.\n- Hands rolling over each other: **false start** or illegal shift.\n- Grabbing one wrist: **holding**.",
        mt("Match the signal to the call.", [["Both arms straight up", "Touchdown"], ["Arm pointing forward", "First down"], ["Arms waving across the body", "Incomplete"], ["Grabbing one wrist", "Holding"]])),
      C("Talking to officials", "Only captains and coaches talk to the officials about calls. Be respectful: call them sir or ma'am. Arguing gets 15 yards and helps nobody.",
        mc("You think a call was wrong. What should you do?", "Let your captain or coach handle it", "Argue with the official", "Throw your helmet", "Refuse to line up"))
    ], [
      mc("What does an official pointing forward mean?", "First down", "Touchdown", "Holding", "Timeout"),
      tf("Only captains and coaches should talk to officials about calls.", true)
    ]),

    // ---------------- Unit: Being a football player ----------------
    T("f-practice", "basics", "Being a player", "How to practice", "I can explain what a great practice looks like and what's expected of me.", [
      C("Be on time, be ready", "On time means early. Be dressed, taped and on the field before the horn. Bring your gear, your water and your focus.",
        mc("What does on time mean for practice?", "Early: dressed and on the field before it starts", "Walking in as it starts", "Within 10 minutes", "Whenever you can")),
      C("Sprint, finish, learn", "- **Sprint** between drills. Fast practices make fast teams.\n- **Finish** every rep through the whistle.\n- **Learn** from every rep: listen to the coaching, fix one thing at a time.",
        ord("Put a good rep in order.", ["Get the call and line up", "Play through the whistle", "Listen to the coaching", "Sprint back for the next rep"])),
      C("Take coaching", "When a coach corrects you, look him in the eye, say \"yes sir,\" and fix it on the next rep. Coaching means a coach believes you can get better.",
        tf("When you get corrected, the best answer is to fix it on the next rep.", true)),
      C("Mental reps", "When you're not in, stand behind the play and take a mental rep: what would I do here? That's how backups become starters.",
        mc("You're not in the drill. What should you do?", "Take a mental rep behind the play", "Sit down", "Talk to your friends", "Get water every time"))
    ], [
      mc("A coach corrects your footwork. What's the best response?", "Say yes sir and fix it on the next rep", "Explain why you did it", "Ignore it", "Ask someone else"),
      tf("Sprinting between drills is part of a good practice.", true)
    ]),

    T("f-film", "basics", "Being a player", "How to watch film", "I can watch film with a plan and learn from it.", [
      C("Watch with a purpose", "Watching film isn't watching a game. Pick one thing to look at: your alignment, your first step, your eyes, your block.",
        mc("What's the best way to start watching film?", "Pick one thing to look for", "Watch the ball every play", "Skip to the big plays", "Watch it at double speed")),
      C("Watch yourself first", "On our film: Was I lined up right? Did I know my job? Did I finish? Grade yourself honestly before a coach does.",
        ord("Grade your own play in this order.", ["Was I lined up right?", "Did I do my job?", "Did I finish the play?"])),
      C("Watch the opponent", "On the other team's film, look for what they show: how a defender lines up, what a receiver does before a certain route, what the defense does on 3rd down. Small tells win big plays.",
        tf("Watching how a defender lines up can tell you what he's going to do.", true))
    ], [
      mc("When you watch your own film, what do you check first?", "Was I lined up right?", "Did we score?", "How the crowd reacted", "The score of the game"),
      tf("Watching film should be done with a plan.", true)
    ]),

    T("f-gear", "basics", "Being a player", "Equipment and staying safe", "I can wear my equipment right and know what to do if I get hurt.", [
      C("Helmet fit", "Your helmet should be snug: it shouldn't spin when you turn it. The front sits about an inch above your eyebrows. Chin strap buckled on every rep.",
        mc("How should a helmet fit?", "Snug: it doesn't spin when you turn it", "Loose so it's comfortable", "Tilted back", "Any way that feels okay")),
      C("Pads and mouthpiece", "Shoulder pads cover the shoulder tip and lie flat. Wear all your pads, including thigh and knee pads, and your mouthpiece every time.",
        tf("You can skip your mouthpiece in practice.", false)),
      C("Heads up", "Never lead with the crown of your helmet. Head up, eyes up, shoulder into the body. That keeps you and the other player safe.",
        mc("Where should your eyes be when you tackle or block?", "Up, on the target", "Down at the ground", "Closed", "On the sideline")),
      C("Tell someone", "If you get your bell rung, have a headache, feel dizzy or see stars, **tell a coach or trainer right away**. A brain injury isn't something to play through.",
        tf("If you feel dizzy after a hit, you should keep playing so you don't let the team down.", false, "Tell a coach or trainer right away."))
    ], [
      mc("You have a headache after a hit. What do you do?", "Tell a coach or trainer right away", "Keep playing", "Wait until after the game", "Take your helmet off and keep going"),
      tf("Your chin strap should be buckled on every rep.", true)
    ]),

    T("f-body", "basics", "Being a player", "Taking care of your body", "I can explain how water, food and sleep help me play.", [
      C("Water", "Drink water all day, not just at practice. In Texas heat, you can lose a lot of water fast. If your pee is dark, you need more water.",
        mc("When should you drink water?", "All day, not just at practice", "Only when you feel thirsty", "Only after practice", "Only on game day")),
      C("Heat", "Signs of heat illness: feeling dizzy, cramps, headache, throwing up, or feeling confused. Tell a coach or trainer right away and get to shade and water.",
        tf("Cramps and dizziness in the heat should be reported to a coach or trainer.", true)),
      C("Food and sleep", "Eat real meals, including breakfast. Get 8-10 hours of sleep. Your body gets stronger when you rest, not just when you lift.",
        mc("How much sleep should a high school athlete get?", "8-10 hours", "4-5 hours", "Whatever you can", "6 hours is plenty"))
    ], [
      tf("Your body gets stronger when you rest, not only when you lift.", true),
      mc("What's a sign you need more water?", "Dark pee", "Feeling hungry", "Being tired after school", "Sore muscles")
    ]),

    T("f-team", "basics", "Being a player", "Being a teammate", "I can explain sportsmanship, being a good teammate, and staying eligible.", [
      C("Sportsmanship", "Play hard, play clean, and respect the other team and the officials. Help an opponent up. Shake hands after the game, win or lose.",
        mc("The game is over and you lost. What do you do?", "Shake hands with the other team", "Walk off the field", "Argue with the officials", "Blame your teammates")),
      C("Teammates", "Pick each other up after a bad play. Do your job so the guy next to you can do his. Talk on the field: call out what you see.",
        tf("Talking on the field and calling out what you see helps the team.", true)),
      C("No pass, no play", "In Texas, you have to pass your classes to play. Fail a class at a grading check and you sit out of games until you're passing again (at least three weeks).\nYour grades are part of your job on this team.",
        mc("You fail a class at a grading check. What happens?", "You can't play in games until you're passing again", "Nothing", "You only miss practice", "You lose your jersey number"))
    ], [
      tf("If you fail a class at a grading check, you can still play in games.", false),
      mc("A teammate drops a pass. What's the best thing to do?", "Pick him up and get ready for the next play", "Yell at him", "Ignore him", "Tell the coach to take him out")
    ]),

    // ---------------- Unit: Our language ----------------
    T("f-terms", "basics", "Our language", "Learning our language", "I can explain how our play calls are built and use our words.", [
      C("Why we have our own words", "Every program names things its own way. Knowing our words lets us play fast: one word tells everyone what to do. Tap any highlighted word to see what it means here.",
        tf("Every program uses the same words for plays and formations.", false)),
      C("The call: formation first", "A call usually starts with the **formation** (where everyone lines up), then the **play**, then any **tags**. Find your spot first, then learn your job.\nOur formations: {f2x2} (2 and 2), {f3x1} (3 and 1), {fempty} (no back).",
        ord("Put the parts of a play call in order.", ["Formation", "Play", "Tags"])),
      C("Holes", "We number the running holes: {holes}. When you hear a run, the number tells you where it's going.",
        mc("What does the number in a run call tell you?", "Where the run is going", "The snap count", "How many yards to gain", "Which receiver gets the ball")),
      C("Our main runs and passes", "Runs: {iz}, {oz}, {power}, {counter}, {zread}.\nPasses: {stick}, {smash}, {mesh}, {verts}, {flood}.\nYou'll learn each one in its own lesson.",
        mt("Match our word to what it is.", [["{iz}", "An inside run"], ["{power}", "A run with a pulling guard"], ["{stick}", "A quick pass"], ["{verts}", "Four receivers go deep"]]))
    ], [
      mc("In a call, what do you find first?", "Your spot in the formation", "The defense", "The score", "The snap count"),
      mc("{f3x1} means:", "Three receivers to one side, one to the other", "Two receivers on each side", "No back", "Three backs")
    ])
  ]);
})();
