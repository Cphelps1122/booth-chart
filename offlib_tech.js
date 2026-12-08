/* Football Library: Techniques, position by position. Each lesson: objective, short parts each with a check, exit ticket questions. */
(function () {
  var L = window.SolLib, T = L.T, C = L.C, mc = L.mc, tf = L.tf, ord = L.ord, mt = L.mt, tap = L.tap, F = L.FORM;
  var OLD = { o: [[-4.2, 0, ""], [-2.1, 0, ""], [0, 0, "C"], [2.1, 0, ""], [4.2, 0, ""], [6.3, 0, "Y"], [0, -5, "Q"], [-1.6, -5, "R"]], vx: [-12, 12], vy: [-7, 4] };
  var GAPS = [[-5.25, 0.6], [-3.15, 0.6], [-1.05, 0.6], [1.05, 0.6], [3.15, 0.6], [5.25, 0.6]]; // C B A | A B C (left to right)
  var GAPD = { o: OLD.o, vx: OLD.vx, vy: OLD.vy, t: [[-5.25, 2.2, "C"], [-3.15, 2.2, "B"], [-1.05, 2.2, "A"], [1.05, 2.2, "A"], [3.15, 2.2, "B"], [5.25, 2.2, "C"]], cap: "Gaps from the center out: A, B, C." };
  L.add([
    // ---------------- QB ----------------
    T("t-qb-feet", "tech", "QB", "QB stance, snap and footwork", "I can take a clean snap and use the right drop for the throw.", [
      C("Catch the snap first", "Gun: feet shoulder width, knees bent, hands out as a target. Under center: hands together, top hand under the center, ride him forward a step.\nLook the ball into your hands every time. A bad snap exchange is a turnover before the play starts.",
        mc("What's the QB's first job on every snap?", "Catch the snap cleanly", "Find the safety", "Call the protection", "Fake the handoff")),
      C("The mesh", "On a handoff, put the ball in the back's pocket early and ride it with your eyes on your read. If you keep it, pull it out with two hands.",
        tf("On a read play, the QB's eyes should be on the running back during the mesh.", false, "Eyes on the read defender, not the back.")),
      C("Drops match the routes", "- **Quick game:** catch, one hitch, throw.\n- **Short drop:** routes at 5-7 yards.\n- **Long drop:** routes at 10-15 yards.\nYour back foot should hit when the receiver breaks. Late feet close the window.",
        mt("Match the drop to the routes.", [["Quick game", "Hitches and slants"], ["Short drop", "Routes at 5-7 yards"], ["Long drop", "Routes at 10-15 yards"]]), { lv: "i" }),
      C("Moving in the pocket", "Climb up, slide left or right, keep your feet under you and the ball high with two hands. Leave the pocket only when the pocket is gone.",
        mc("A rusher is coming from the outside. What should the QB usually do first?", "Step up in the pocket", "Run backward", "Spin out to the sideline", "Throw it into the ground"), { lv: "a" })
    ], [
      ord("Put a quick-game throw in order.", ["Catch the snap", "Set the feet with one hitch", "Throw on time"]),
      tf("Carrying the ball low and loose in the pocket causes strip sacks.", true),
      mc("Where should the ball be when you move in the pocket?", "High, with two hands", "Down by your hip", "Out to the side", "In one hand ready to throw")
    ]),

    T("t-qb-read", "tech", "QB", "QB reads and throwing", "I can count the safeties before the snap and go through my reads in order.", [
      C("Throwing mechanics", "- Grip: fingers on the laces, a little space between your palm and the ball.\n- Step at your target.\n- Turn your hips and shoulders through the throw.\n- Finish with your throwing hand down and across your body.",
        ord("Put the throwing motion in order.", ["Grip the laces", "Step at the target", "Turn the hips and shoulders", "Finish down and across"])),
      C("Count the safeties", "Before the snap, look at the safeties. One deep in the middle or two deep? It tells you a lot about where the open space will be.",
        mc("Before the snap, what does the QB look at first?", "The safeties", "The crowd", "The center", "The line to gain")),
      C("Go in order", "Most pass plays have an order: 1st read, 2nd read, 3rd read, then the check-down. Go through them in order and on time. Don't skip to a guy you like.",
        tf("If the first read is covered, the QB should go to his second read.", true)),
      C("Read one defender", "Many plays read one defender. On {smash}, read the corner: if he sinks with the corner route, throw the hitch; if he squats on the hitch, throw the corner. Make him wrong.",
        mc("On {smash}, the corner squats on the hitch. Where's the ball going?", "The corner route", "The hitch", "The check-down", "Throw it away"), { lv: "i" }),
      C("When they bring more", "If the defense brings more rushers than you can block, the ball has to come out now to the {hot} throw. Know who's your hot on every pass.",
        mc("The defense brings an extra rusher nobody can block. What do you do?", "Throw {hot} right away", "Hold it and wait", "Run backward", "Call timeout"), { lv: "a" })
    ], [
      tf("A good finish has the throwing hand pointing at the sky.", false, "Finish down and across your body."),
      mc("What's a check-down?", "A short safe throw after the main reads are covered", "A deep shot", "A run play", "A timeout"),
      mc("Why read one defender on a concept?", "He can't cover both routes, so throw where he isn't", "Because it's the rule", "To fool your own receivers", "So you don't have to look at the safeties")
    ]),

    // ---------------- RB ----------------
    T("t-rb-stance", "tech", "RB", "RB stance, alignment and aiming points", "I can line up in the right spot and hit my aiming point on every run.", [
      C("Stance", "Feet about shoulder width, weight on the balls of your feet, eyes up. Same stance on runs and passes so you don't tip the play.",
        tf("A back should use a different stance on pass plays.", false, "Same stance every time.")),
      C("Alignment", "Know your depth and your spot for every formation and every tag. A step off in alignment throws off the mesh and the path.",
        mc("Why does the back's alignment matter?", "It sets up the mesh and the path to the hole", "It doesn't matter", "So the crowd can see him", "To stay away from the QB")),
      C("Aiming points", "Every run has an **aiming point**: the spot you run to before you cut. Hit it every time so the blocks line up with your path.",
        tap("{iz} to the right: tap the gap the back aims for.", GAPD, GAPS, 4, "On {iz} the back aims at the play-side guard, then reads the block."), { dia: GAPD }),
      C("Taking the handoff", "Inside arm up, outside arm down: make a pocket. Don't reach. Let the QB put it in, squeeze it, then tuck it high and tight.",
        mc("How should the arms be set for the handoff?", "Inside arm up, outside arm down", "Both arms down", "Both arms up", "Arms out wide")),
      C("Patience to the hole", "Be patient to the hole, then explode through it. Run too fast early and you run into your own blockers.",
        mc("On a gap run like {power}, what should you do?", "Stay on the puller's hip and cut off his block", "Bounce it outside every time", "Run straight at the center", "Wait for the QB"), { lv: "i" })
    ], [
      tf("The back should reach out for the ball on a handoff.", false, "Let the QB put it in your pocket."),
      ord("Put a run in order.", ["Line up in the right spot", "Take the handoff", "Hit the aiming point", "Cut off the block"]),
      tap("Tap the A gap on the left side.", GAPD, GAPS, 2)
    ]),

    T("t-rb-ball", "tech", "RB", "Ball security", "I can carry the ball with five points of pressure and protect it in traffic.", [
      C("Five points of pressure", "- Fingertips over the point of the ball.\n- Forearm tight on the ball.\n- Ball against your bicep.\n- Elbow tight to your body.\n- Ball squeezed against your chest.",
        ord("Lock the ball in, from the hand back.", ["Fingertips over the point", "Forearm tight", "Ball against the bicep", "Elbow tight to the body"])),
      C("Carry it away from the defense", "Carry the ball in the arm away from the closest defenders, usually the sideline arm.",
        mc("Which arm should usually carry the ball?", "The arm away from the closest defenders", "Always the right", "Always the left", "Whichever is tired")),
      C("Traffic", "In traffic, cover the ball with two hands. Go down before you let it get stripped. Never swing it out to reach for an extra yard in a crowd.",
        tf("Reaching the ball out in traffic is a good way to get extra yards.", false, "That's how fumbles happen.")),
      C("Switching hands", "Switch the ball to your outside arm when you break into the open, before contact, not during it.",
        mc("When do you switch the ball to the other arm?", "Before contact, when you break into the open", "During the tackle", "Never", "In the end zone"))
    ], [
      tf("In traffic, a back should cover the ball with two hands.", true),
      mc("How many points of pressure lock the ball in?", "5", "2", "3", "10")
    ]),

    T("t-rb-pro", "tech", "RB", "RB pass protection", "I can find my man in protection, step up and stop him.", [
      C("Find your man", "Know who you have in the protection. Most of the time the back checks the linebackers, inside to outside.",
        mc("Who does the back usually check first in protection?", "The linebackers, inside to outside", "The corners", "The safeties", "Nobody")),
      C("Inside first", "Check the A gap, then the B gap, then the edge. The inside rusher has the shortest path to the QB, so he's the most dangerous.",
        tap("Tap the gap the back checks first on his side (right).", GAPD, GAPS, 3, "A gap first: it's the shortest path to the QB.")),
      C("Step up and strike", "Meet the rusher at the line, not at the QB. Knees bent, wide base, punch both hands into his chest. Don't lunge or duck your head.",
        tf("The back should wait at the QB for the rusher to come to him.", false, "Step up and meet him at the line.")),
      C("Two come, you block one", "If two rushers come to your side, block the inside one and trust the QB to get the ball out to the {hot}.",
        mc("Two rushers come to your side. Who do you block?", "The inside one", "The outside one", "Neither", "The bigger one"), { lv: "i" })
    ], [
      ord("Order the gaps the back checks.", ["A gap", "B gap", "Edge"]),
      mc("Where should the back's eyes be when he blocks?", "On the rusher's chest", "On the ground", "On the QB", "On the sideline")
    ]),

    T("t-rb-catch", "tech", "RB", "RB routes and catching", "I can run the back's routes and catch the ball with my hands.", [
      C("Catch with your hands", "Look the ball in and catch it with your hands, away from your body. Thumbs together above your chest, pinkies together below it.",
        mc("A pass comes below your chest. How do you set your hands?", "Pinkies together", "Thumbs together", "One hand", "Against your chest")),
      C("Free release or check-release", "**Free release:** go straight into your route. **Check-release:** check your protection man first; if he doesn't come, release into the route.",
        tf("On a check-release, the back blocks his man if he rushes.", true)),
      C("Back routes", "- **Swing / flat:** get width fast, turn your eyes to the QB.\n- **Wheel:** go out like a flat, then up the sideline.\n- **Angle:** start outside, cut back inside away from the linebacker.\n- **Check-down:** sit in open space past the line.",
        mt("Match the route to what the back does.", [["Swing", "Gets width fast to the sideline"], ["Wheel", "Goes out, then up the sideline"], ["Angle", "Starts out, cuts back inside"], ["Check-down", "Sits in open space past the line"]])),
      C("Against zone", "Against zone, find the open grass between defenders and sit down. Don't keep running into coverage.",
        mc("Against zone, what should the back's check-down do?", "Sit in open space between defenders", "Keep running deep", "Run at a defender", "Go to the sideline"), { lv: "i" })
    ], [
      mc("What's a check-release?", "Check the protection man first, then release", "Run the route without looking", "Block the whole play", "Release before the snap"),
      tf("Catching with your chest is the best way to catch.", false)
    ]),

    // ---------------- OL ----------------
    T("t-ol-stance", "tech", "O-line", "O-line stance and first step", "I can get in a balanced stance and win the first step.", [
      C("Stance", "Feet a little wider than your shoulders, toes straight ahead, small stagger, light weight on the down hand. Back flat, eyes up. Same stance on run and pass.",
        tf("A lineman's stance should show the defense whether it's run or pass.", false)),
      C("First steps", "- **Drive step:** short, quick, straight at the defender.\n- **Zone step:** lateral step that gains ground to the play side.\n- **Pull step:** open the hip and go, staying low.",
        mt("Match the step to when you use it.", [["Drive step", "Blocking the man in front of you"], ["Zone step", "Zone runs"], ["Pull step", "Pulling to the other side"]])),
      C("Hands inside", "Hands inside, thumbs up, strike his chest. Hands outside on his shoulders get called for holding.",
        mc("Where should your hands land?", "Inside, on the defender's chest", "Outside on his shoulders", "On his facemask", "Around his back")),
      C("Low man wins", "Get your pads under his. The lower man can move the other one.",
        tf("The lower blocker usually wins.", true))
    ], [
      mc("Why move on the snap count and not after it?", "The lineman who moves first usually wins", "It's a rule", "To be safe", "So you can see the play"),
      ord("Put a drive block in order.", ["Drive step", "Strike the chest with hands inside", "Keep the feet moving", "Finish through the whistle"])
    ]),

    T("t-ol-run", "tech", "O-line", "O-line run blocking", "I can run the base blocks and know if I'm covered or uncovered.", [
      C("The base blocks", "- **Drive:** block the man over you off the ball.\n- **Down:** block the man inside you.\n- **Reach:** get to the outside of the man on your play side.\n- **Pull:** leave your spot to block on the other side.",
        mt("Match the block.", [["Drive", "Move the man over you off the ball"], ["Down", "Block the man inside you"], ["Reach", "Get outside the play-side man"], ["Pull", "Leave your spot to block somewhere else"]])),
      C("Covered or uncovered", "A defender lined up on you: you're **covered**. Nobody on you: **uncovered**. Many rules start there.",
        mc("Nobody is lined up on you. You're:", "Uncovered", "Covered", "Pulling", "Ineligible")),
      C("Double teams", "Two linemen take one defender, move him off the ball, then one comes off on the linebacker. Hip to hip, four hands on him, eyes on the linebacker.",
        tf("On a double team, the linemen's eyes stay on the linebacker.", true), { lv: "i" }),
      C("Finish", "Keep your feet moving until the whistle. The best blocks finish in the last two seconds.",
        mc("When does a block end?", "At the whistle", "When the back gets the ball", "After 2 seconds", "When the defender stops"))
    ], [
      tf("If a defender lines up on you, you're uncovered.", false),
      mc("On a double team, when does one lineman come off?", "When the linebacker shows which way he's going", "Right at the snap", "Never", "When the QB says so")
    ]),

    T("t-ol-pass", "tech", "O-line", "O-line pass protection", "I can set, punch, anchor and pass off a stunt.", [
      C("Set", "On the snap, push back off your inside foot into a balanced spot: knees bent, chest up, hands ready.",
        mc("What's the first move in pass protection?", "Push back into a balanced set", "Charge forward", "Turn and run", "Stand straight up")),
      C("Punch and anchor", "When he gets close, punch his chest with both hands, then keep your feet moving to stay in front. Against a bull rush, sink your hips and plant your feet.",
        ord("Put a pass set in order.", ["Set", "Punch", "Move your feet to stay in front", "Anchor if he bull rushes"])),
      C("Inside first", "Protect inside first. The inside rush is the fastest path to the QB.",
        tf("An outside rush is more dangerous than an inside rush.", false)),
      C("Stunts", "Two defenders swap gaps: a **stunt** or **twist**. Stay square, pass him off, take the man who comes to your gap, and talk.",
        mc("Two defensive linemen swap gaps. What is it?", "A stunt", "A blitz", "A cover 2", "An audible"), { lv: "i" })
    ], [
      mc("Against a bull rush, what do you do?", "Sink your hips and anchor", "Turn and push him", "Lean on him", "Step back"),
      tf("Talking on the line helps pass off stunts.", true)
    ]),

    // ---------------- WR / TE ----------------
    T("t-wr-release", "tech", "WR", "WR stance and releases", "I can get off the line against press or off coverage.", [
      C("Stance", "Two-point, inside foot up, weight on the front foot, eyes on the ball. Be still before the snap.",
        tf("A receiver's weight should be on his back foot.", false)),
      C("Against off coverage", "When the corner is off you, attack his leverage: run at him to eat up his cushion before you break.",
        mc("The corner is 7 yards off you. What do you do?", "Run at him to eat up his cushion", "Break right away", "Jog to the spot", "Wait for him to come up")),
      C("Against press", "- **Feet:** a quick jab one way, then go the other.\n- **Hands:** swipe or club his hands away.\n- **Win the line:** get your shoulders past his.",
        ord("Beat press in order.", ["Jab one way", "Swipe his hands", "Get your shoulders past his", "Get back on your path"])),
      C("Splits", "Your split is part of the route. Tight splits help in-breaking routes and crack blocks; wide splits give outs and fades room.",
        mc("Why widen your split on an out route?", "To give the route room", "To confuse the QB", "It's required", "To get closer to the ball"), { lv: "i" })
    ], [
      mc("Against press, what should you use first?", "Feet and hands to get a clean release", "A full sprint straight into him", "A spin", "Nothing"),
      tf("Your split is part of your route.", true)
    ]),

    T("t-wr-route", "tech", "WR", "Route running and catching", "I can run my routes at the right depth and catch everything thrown to me.", [
      C("The route tree", "Hitch, slant, out, in/dig, curl, comeback, post, corner, go. Run every route at our depth. Depth is what times it up with the QB.",
        mc("Why run routes at the right depth?", "So the timing matches the QB's drop", "To look good", "It doesn't matter", "To tire out the corner")),
      C("Stem and break", "Push vertical hard so he has to respect deep. Sink your hips before the break, plant, and snap your head around.",
        ord("Put a break in order.", ["Push vertical", "Sink your hips", "Plant and break", "Snap your head around"])),
      C("Zone vs man", "Against zone, find the window between defenders and sit in it. Against man, keep running and use the break to create space.",
        mt("Match the coverage to what you do.", [["Zone", "Find the window and sit"], ["Man", "Keep running and win at the break"]])),
      C("Catching", "Thumbs together above the chest, pinkies together below. Look it into your hands, then tuck it. After the catch, get vertical.",
        tf("After the catch, a receiver should get vertical.", true))
    ], [
      mc("A ball is thrown above your chest. How do you set your hands?", "Thumbs together", "Pinkies together", "One hand", "Against your chest"),
      tf("Against zone, a receiver should keep running through the zone.", false, "Find the window and sit.")
    ]),

    T("t-wr-block", "tech", "WR", "Perimeter blocking", "I can stalk block a corner and crack block a linebacker safely.", [
      C("Stalk block", "Sprint off like a route to back the corner up. Then break down: short steps, knees bent, hands ready. Hands inside, stay in front of him.",
        ord("Put a stalk block in order.", ["Sprint off like a route", "Break down", "Hands inside", "Stay in front until the whistle"])),
      C("Crack block", "Come inside and block a linebacker or safety flowing to the ball. Hit him in front, never in the back.",
        tf("On a crack block, it's okay to hit the defender in the back.", false)),
      C("Effort", "Blocking downfield is effort and attitude. Big runs happen because a receiver blocked. Coaches watch it every play.",
        mc("Why do receivers who block get the ball more?", "The defense can't cheat against the run when they're in", "It's a rule", "Coaches like them more", "They're closer to the ball"))
    ], [
      mc("Where does contact have to be on a crack block?", "In front of the defender", "In his back", "Below the waist from behind", "Anywhere"),
      tf("A stalk block starts by sprinting off like a route.", true)
    ]),

    T("t-te", "tech", "TE", "Tight end technique", "I can block like a lineman and release like a receiver.", [
      C("Two jobs", "On runs you're a lineman: down block, reach, or drive the man over you. On passes, release clean and find open space between linebackers.",
        mc("What is the tight end on a run play?", "A blocker like a lineman", "The ball carrier", "A deep receiver", "The QB's target")),
      C("Reaching the end", "Reaching the defensive end is the hardest block in football. Step wide, get your head across him, work to his outside.",
        tf("On a reach block, the tight end works to the defender's outside.", true)),
      C("Releases", "Get off the line before the linebacker can jam you. Swipe his hands away and get on your route.",
        mc("A linebacker is lined up right on you. What do you do on a pass?", "Swipe his hands and release", "Block him the whole play", "Stand still", "Run into him"))
    ], [
      tf("The tight end should use the same stance on runs and passes.", true),
      mc("Which block is the hardest for a tight end?", "Reaching the defensive end", "Down blocking", "Releasing", "A double team")
    ]),

    // ---------------- defense ----------------
    T("t-dl", "tech", "D-line", "D-line stance, get-off and hands", "I can get off on the ball, win with my hands and read the block.", [
      C("Get-off", "Three- or four-point stance, weight forward, eyes on the ball. Move on the ball, first step fast and short.",
        mc("What does a defensive lineman move on?", "The ball", "The QB's voice", "The crowd", "The referee")),
      C("Hands", "Strike with the heels of your hands inside his chest. Lock out your arms and keep him off your body.",
        tf("A defensive lineman should let the blocker get into his chest.", false)),
      C("Read the block", "- He blocks **down**: squeeze down with him.\n- He **reaches** you: fight across his face to your gap.\n- He **pulls**: follow him or close inside.\n- He **sets back**: it's a pass. Rush.",
        mt("Match the block to what you do.", [["Blocks down", "Squeeze down with him"], ["Reaches you", "Fight across his face"], ["Sets back", "Rush the passer"], ["Pulls", "Follow him or close inside"]])),
      C("Own your gap", "Every lineman owns a gap. Stay in it until the ball goes past.",
        mc("When can you leave your gap?", "When the ball goes past", "When you're tired", "At the snap", "When the crowd yells"))
    ], [
      tf("If the blocker in front of you sets back, it's probably a pass.", true),
      mc("The man in front of you blocks down. What do you do?", "Squeeze down with him", "Run upfield", "Drop into coverage", "Stand still")
    ]),

    T("t-rush", "tech", "D-line", "Pass rush", "I can use a rush plan and stay in my rush lane.", [
      C("Attack half the man", "Get off on the snap and attack one half of the blocker, not his whole body. Knock his hands down so he can't punch you.",
        mc("Where should you attack the blocker?", "One half of his body", "Straight at his chest every time", "His feet", "His helmet")),
      C("Moves", "- **Speed rush:** beat him around the corner.\n- **Bull rush:** drive through his chest.\n- **Swim / rip:** get your arm over or under his.\n- **Spin:** when he overplays, spin back the other way.",
        mt("Match the move.", [["Speed rush", "Around the corner"], ["Bull rush", "Through his chest"], ["Swim", "Arm over his"], ["Spin", "Turn back the other way"]])),
      C("Rush lanes", "Stay in your lane. If everyone runs outside, the QB steps up and runs through the middle.",
        tf("If all the rushers go outside, the QB can step up and escape.", true)),
      C("Finish", "When you get past him, flatten to the QB. If you can't get there, get your hands up in the passing lane.",
        mc("You can't get to the QB. What do you do?", "Get your hands up", "Stop rushing", "Turn around", "Lie down"), { lv: "i" })
    ], [
      mc("Why stay in your rush lane?", "So the QB can't step up and escape", "It's easier", "To save energy", "It's a rule"),
      tf("A rush plan is a series of moves, not one move.", true)
    ]),

    T("t-lb", "tech", "LB", "Linebacker keys and fits", "I can read my key and fit my gap fast.", [
      C("Key", "Most linebackers read the guards and the backfield. The guards tell you run or pass; the back tells you where.",
        mt("Match what you see to what it tells you.", [["Guards", "Run or pass"], ["The back", "Where the play is going"]])),
      C("Read steps", "- Guard comes at you: take him on with your hands and keep your gap.\n- Guard pulls: go with him.\n- Guard sets back: pass. Get to your drop.",
        mc("The guard pulls to your right. Where's the play likely going?", "To the right", "To the left", "It's a pass", "Nowhere")),
      C("Fill or scrape", "Fill when your gap is open in front of you. Scrape over the top when the play runs away from your gap.",
        tf("Fast and wrong can be fixed; slow and right gets nobody.", true)),
      C("Run fits", "Know your gap on every call. When everyone fits right, the runner has nowhere to go.",
        mc("What happens if one linebacker leaves his gap?", "The run goes there", "Nothing", "The offense gets a penalty", "The defense gets a sack"), { lv: "i" })
    ], [
      mc("The guard sets back. What is it?", "A pass: get to your drop", "A run at you", "A pull", "A trick play"),
      ord("Put a linebacker's read in order.", ["Eyes on the key", "Read the guard", "Find the ball", "Fit your gap"])
    ]),

    T("t-db", "tech", "DB", "DB backpedal, press and zone eyes", "I can backpedal, press and use the right eyes for the coverage.", [
      C("Backpedal", "Weight forward over your toes, back flat, arms working. Push off the front foot. Weight on your heels means you can't break.",
        tf("In a backpedal, your weight should be on your heels.", false)),
      C("Leverage", "Line up inside or outside of the receiver on purpose, according to the call, so you know where your help is.",
        mc("Why line up inside or outside on purpose?", "So you know where your help is", "It doesn't matter", "To confuse your teammates", "To get closer to the ball")),
      C("Eyes", "Man coverage: eyes on your man. Zone: eyes on the QB.",
        mt("Match the coverage to where your eyes go.", [["Man", "On your man"], ["Zone", "On the QB"]])),
      C("Press", "Line up close, stay square, jam with the hand opposite his release. Don't lunge. Mirror his feet.",
        mc("What should a pressed corner not do?", "Lunge at the receiver", "Stay square", "Mirror his feet", "Use his hands"), { lv: "i" }),
      C("Talk", "Before every snap: formation, strength, the call and the checks. A quiet secondary gives up big plays.",
        tf("DBs should talk before every snap.", true))
    ], [
      mc("In off-man, what tells you the receiver is breaking?", "His hips sink", "His eyes", "His hands", "His helmet"),
      tf("In zone, a DB's eyes are on the QB.", true)
    ]),

    T("t-tackle", "tech", "All", "Tackling", "I can tackle safely: approach, fit, wrap and finish.", [
      C("Approach", "Break down as you get close: shorter steps, knees bent, eyes up.",
        mc("What do you do as you get close to the ball carrier?", "Break down: short steps, knees bent", "Speed up and dive", "Close your eyes", "Stand straight up")),
      C("Fit and wrap", "Head up, eyes up. Shoulder on his thigh pad or hip, wrap your arms and squeeze. Never lead with the crown of your helmet.",
        ord("Put a tackle in order.", ["Break down", "Shoulder on the near hip", "Wrap your arms", "Run your feet through him"])),
      C("Angles", "Take an angle that keeps the runner on your inside shoulder so your teammates can help.",
        tf("Keeping the runner on your inside shoulder lets your pursuit help.", true)),
      C("Last man", "If you're the last man, just get him on the ground. A missed tackle is a touchdown.",
        mc("You're the last defender between the runner and the end zone. What's your job?", "Get him on the ground", "Strip the ball no matter what", "Hit him as hard as you can", "Wait for help"), { lv: "i" })
    ], [
      tf("Leading with the crown of the helmet is a safe way to tackle.", false),
      mc("Where are your eyes when you tackle?", "Up, on the ball carrier", "Down at the ground", "Closed", "On the referee")
    ])
  ]);
})();
