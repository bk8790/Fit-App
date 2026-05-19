import { useState, useEffect, useRef } from "react";

// ═══════════════════════════════════════════════════════════════════════════════
// WORKOUT DATABASE
// ═══════════════════════════════════════════════════════════════════════════════

const DB = {
  reentry: [
    { id:"re1", name:"I'm back",       dur:8,  level:"reentry",  exercises:["5 slow deep breaths","10 shoulder rolls","8 easy squats","5 wall push-ups","60s walk in place"] },
    { id:"re2", name:"Just moving",    dur:8,  level:"reentry",  exercises:["2 min walk around","10 gentle neck rolls","8 hip circles each way","5 slow squats","Sit and breathe 60s"] },
  ],
  stretch: [
    { id:"st1", name:"Evening unwind", dur:10, level:"easy",     exercises:["Child's pose 60s","Cat-cow 10 reps","Seated forward fold 45s","Figure-4 hip 45s each","Supine twist 40s each"] },
    { id:"st2", name:"Desk recovery",  dur:12, level:"easy",     exercises:["Neck rolls 60s","Chest opener 45s","Hip flexor lunge 45s each","Hamstring stretch 40s each","Thoracic rotation 8 reps"] },
    { id:"st3", name:"Full stretch",   dur:15, level:"easy",     exercises:["Downward dog 45s","Pigeon pose 60s each","Lizard lunge 45s each","Spinal twist 45s each","Happy baby 60s"] },
    { id:"st4", name:"Floor stretch",  dur:10, level:"easy",     exercises:["Supine hamstring 45s each","Knee to chest 40s each","Glute stretch 45s each","Low back release 60s","Legs up wall 90s"] },
  ],
  mobility: [
    { id:"mo1", name:"Joint prep",     dur:10, level:"easy",     exercises:["Ankle circles 10 each","Hip circles 10 each","Shoulder rolls 15","Wrist figure-8s 10","90-90 hip switches 10"] },
    { id:"mo2", name:"Hip flow",       dur:15, level:"medium",   exercises:["Deep squat hold 60s","Hip CARs 5 each","Lateral squat walks 10","Cossack squat 8 each","Frogger stretch 45s"] },
    { id:"mo3", name:"Spine care",     dur:12, level:"easy",     exercises:["Thoracic CARs 5 each","Segmental roll-down 8","Seated side bend 30s each","Thread the needle 8 each","Lumbar CARs 5 each"] },
    { id:"mo4", name:"Shoulder open",  dur:10, level:"easy",     exercises:["Arm circles 10 each way","Doorframe chest stretch 40s","Wall slides 10","Overhead reach 8 each","Cross-body shoulder 40s each"] },
  ],
  bodyweight: [
    { id:"bw1", name:"Wake-up",        dur:10, level:"easy",     exercises:["10 jumping jacks","8 squats","5 push-ups","10 leg raises","30s plank"] },
    { id:"bw2", name:"Gentle strength",dur:15, level:"easy",     exercises:["10 wall push-ups","15 glute bridges","10 calf raises","10 chair squats","20 slow mountain climbers"] },
    { id:"bw3", name:"Core focus",     dur:12, level:"medium",   exercises:["Dead bug 8","Bird dog 8 each","Superman 10","Side plank 20s each","10 bicycle crunches"] },
    { id:"bw4", name:"Full reset",     dur:20, level:"medium",   exercises:["20 march in place","10 squats","8 push-ups","10 hip hinges","20 high knees","10 tricep dips","30s rest"] },
    { id:"bw5", name:"Lower body",     dur:15, level:"medium",   exercises:["15 squats","10 reverse lunges each","10 glute bridges","15 step-ups each","Wall sit 30s"] },
    { id:"bw6", name:"Upper push",     dur:15, level:"medium",   exercises:["10 push-ups","10 pike push-ups","15 dips","10 close-grip push-ups","15 shoulder taps"] },
    { id:"bw7", name:"Quick 10",       dur:10, level:"medium",   exercises:["15 squats","10 push-ups","20 mountain climbers","10 dips","15 glute bridges"] },
    { id:"bw8", name:"Power base",     dur:18, level:"hard",     exercises:["15 jump squats","10 explosive push-ups","10 split jumps","15 plank shoulder taps","10 burpees (mod ok)"] },
  ],
};

const ALL = Object.values(DB).flat();

// ═══════════════════════════════════════════════════════════════════════════════
// APP BRAIN — userState object + all derived logic lives here
// ═══════════════════════════════════════════════════════════════════════════════

/*
  userState shape:
  {
    streak: number,           // consecutive calendar days with at least 1 completion
    missedDays: number,       // days since last completion (0 = did something today)
    consistencyScore: number, // 0–100 rolling score (completions vs skips/misses)
    currentState: string,     // "motivated"|"inconsistent"|"restarting"|"reentry"|"confident"
    workoutLevel: string,     // "reentry"|"easy"|"medium"|"hard"
    lastCompletedDate: string|null,
    lastActiveDate: string|null,  // last time app was opened
  }
*/

function computeMissedDays(lastCompletedDate) {
  if (!lastCompletedDate) return 999;
  return Math.floor((Date.now() - new Date(lastCompletedDate)) / 86400000);
}

function computeStreak(history) {
  if (!history.length) return 0;
  const completions = history.filter(h => h.action === "complete");
  if (!completions.length) return 0;
  const days = [...new Set(completions.map(h => new Date(h.date).toDateString()))];
  let streak = 0;
  for (let i = 0; i < 90; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    if (days.includes(d.toDateString())) streak++;
    else if (i > 0) break;
  }
  return streak;
}

function computeConsistencyScore(history) {
  // Look at last 14 days. Each day: +7 complete, -3 skip, -1 miss, +0 not-today
  if (!history.length) return 50; // neutral start
  const now = new Date();
  let score = 50;
  for (let i = 0; i < 14; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const ds = d.toDateString();
    const dayEvents = history.filter(h => new Date(h.date).toDateString() === ds);
    if (dayEvents.some(e => e.action === "complete")) score += 7;
    else if (dayEvents.some(e => e.action === "skip"))  score -= 3;
    else if (i > 0)                                     score -= 1; // silent miss
  }
  return Math.max(0, Math.min(100, score));
}

function computeWorkoutLevel(missedDays, consistencyScore, manualState) {
  // manualState (how user says they feel today) overrides when it implies easier
  const soft = ["exhausted","overwhelmed","low_energy","stressed"].includes(manualState);
  if (soft) return "easy";
  if (missedDays >= 7)  return "reentry";
  if (missedDays >= 3)  return "easy";
  if (missedDays >= 1)  return consistencyScore < 40 ? "easy" : "medium";
  if (consistencyScore >= 75) return "hard";
  if (consistencyScore >= 50) return "medium";
  return "easy";
}

function computeAutoState(missedDays, streak, consistencyScore) {
  if (missedDays >= 7)  return "restarting";
  if (missedDays >= 3)  return "inconsistent";
  if (missedDays === 1) return consistencyScore < 45 ? "inconsistent" : "motivated";
  if (streak >= 5 && consistencyScore >= 70) return "confident";
  return "motivated";
}

function buildUserState(history, manualState) {
  const lastCompletion = history.filter(h => h.action === "complete").slice(-1)[0];
  const lastCompletedDate = lastCompletion?.date || null;
  const missedDays        = computeMissedDays(lastCompletedDate);
  const streak            = computeStreak(history);
  const consistencyScore  = computeConsistencyScore(history);
  const autoState         = computeAutoState(missedDays, streak, consistencyScore);
  // manualState wins for today's feel; autoState drives defaults
  const currentState      = manualState || autoState;
  const workoutLevel      = computeWorkoutLevel(missedDays, consistencyScore, currentState);

  return { streak, missedDays, consistencyScore, currentState, workoutLevel,
           lastCompletedDate, autoState, lastCompletedWorkoutId:
    lastCompletion?.workoutId || null };
}

// ═══════════════════════════════════════════════════════════════════════════════
// WORKOUT ROUTING — deterministic, readable, testable
// ═══════════════════════════════════════════════════════════════════════════════

const STATE_ROUTES = {
  motivated:    { maxDur:99, pools:["bodyweight","mobility"],            msgKey:"motivated" },
  overwhelmed:  { maxDur:10, pools:["stretch","reentry"],                msgKey:"overwhelmed" },
  restarting:   { maxDur:10, pools:["reentry","stretch"],                msgKey:"restarting" },
  inconsistent: { maxDur:15, pools:["bodyweight","stretch","mobility"],  msgKey:"inconsistent" },
  confident:    { maxDur:99, pools:["bodyweight"],                       msgKey:"confident" },
  exhausted:    { maxDur:10, pools:["stretch","reentry"],                msgKey:"exhausted" },
  stressed:     { maxDur:12, pools:["stretch","mobility"],               msgKey:"stressed" },
  busy:         { maxDur:10, pools:["bodyweight","stretch"],             msgKey:"busy" },
  low_energy:   { maxDur:12, pools:["stretch","mobility","reentry"],     msgKey:"low_energy" },
};

function routeWorkouts(userState, profile) {
  const route    = STATE_ROUTES[userState.currentState] || STATE_ROUTES.inconsistent;
  const timeCap  = Math.min(route.maxDur, parseInt(profile.availableTime) || 20);
  const levelMap = { reentry:0, easy:1, medium:2, hard:3 };
  const maxLevel = { reentry:0, easy:1, medium:2, hard:3 }[userState.workoutLevel] ?? 2;

  let pool = route.pools.flatMap(p => DB[p] || []);
  // Filter: must fit time cap AND not exceed computed level
  let filtered = pool.filter(w => w.dur <= timeCap && (levelMap[w.level] ?? 1) <= maxLevel);
  // Fallback: relax level filter if nothing matches
  if (!filtered.length) filtered = pool.filter(w => w.dur <= timeCap);
  if (!filtered.length) filtered = pool;

  // Avoid last-completed workout being #1 pick
  filtered.sort((a,_) => a.id === userState.lastCompletedWorkoutId ? 1 : -1);
  return filtered.slice(0, 4);
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTIVE MESSAGES — flat, calm, human
// ═══════════════════════════════════════════════════════════════════════════════

const MESSAGES = {
  motivated:    ["Let's use it.", "Good day for it.", "Go.", "Keep the thread going."],
  overwhelmed:  ["Small is fine.", "10 minutes. That's the whole plan.", "Just start. Nothing else.", "Easy counts."],
  restarting:   ["You've done this before.", "Easier today than tomorrow.", "No review needed. Just today.", "Starting again is the thing."],
  inconsistent: ["Short one today.", "Showing up counts.", "It doesn't need to be much.", "One session at a time."],
  confident:    ["Build on it.", "One more.", "Momentum is real.", "Keep it simple and keep going."],
  exhausted:    ["Stretch only. Seriously.", "8 minutes on the floor.", "Moving beats not moving.", "Easy is enough today."],
  stressed:     ["Slow stuff today.", "Not hard movement. Just movement.", "10 minutes. Different after.", "Gentle is still progress."],
  busy:         ["Fast one. 10 minutes.", "Quick and done.", "Short works.", "It fits."],
  low_energy:   ["Easy today.", "Something slow.", "Whatever gets you moving.", "Low effort still counts."],
};

// Context-aware: override message when recovery state is severe
const RECOVERY_MESSAGES = {
  // missedDays >= 7
  reentry:      ["Still here. That's enough.", "No catching up. Just today.", "One session. That's the whole goal."],
  // missedDays 3–6
  restarting:   ["Gap happened. Moving on.", "Pick it back up.", "No streak needed to start."],
  // missed yesterday
  soft:         ["Yesterday was yesterday.", "Today's a clean slate.", "Pick it up."],
};

function pickMessage(userState) {
  // Recovery overrides state message when absence is significant
  if (userState.missedDays >= 7)  return rand(RECOVERY_MESSAGES.reentry);
  if (userState.missedDays >= 3)  return rand(RECOVERY_MESSAGES.restarting);
  if (userState.missedDays === 1) return rand(RECOVERY_MESSAGES.soft);
  const key = STATE_ROUTES[userState.currentState]?.msgKey || "inconsistent";
  return rand(MESSAGES[key] || MESSAGES.inconsistent);
}

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// ═══════════════════════════════════════════════════════════════════════════════
// ONBOARDING DATA
// ═══════════════════════════════════════════════════════════════════════════════

const STEPS = [
  { id:"name",          q:"What should we call you?",              sub:"First name is fine.",         type:"text",   placeholder:"Your name" },
  { id:"occupation",    q:"What does your day look like?",         sub:"No right answer.",             type:"choice",
    opts:[{v:"desk",l:"Desk / remote",e:"💻"},{v:"physical",l:"On feet all day",e:"🏗️"},{v:"student",l:"Student",e:"📚"},{v:"parent",l:"Parent / caregiver",e:"👪"},{v:"mixed",l:"Changes constantly",e:"🌀"}] },
  { id:"goal",          q:"What are you actually trying to do?",   sub:"Pick the honest one.",         type:"choice",
    opts:[{v:"consistency",l:"Be consistent for once",e:"🔁"},{v:"energy",l:"More daily energy",e:"⚡"},{v:"stress",l:"Manage stress",e:"🧘"},{v:"strength",l:"Build some strength",e:"💪"},{v:"health",l:"Just stay healthy",e:"🌱"}] },
  { id:"struggle",      q:"Where do you usually fall off?",        sub:"This shapes the whole system.", type:"choice",
    opts:[{v:"motivation",l:"Lose motivation fast",e:"📉"},{v:"time",l:"Life gets busy",e:"⏰"},{v:"guilt",l:"Quit after missing a day",e:"😶"},{v:"boring",l:"Gets repetitive",e:"😐"},{v:"hard",l:"Too hard after a break",e:"😮‍💨"}] },
  { id:"preferredStyle",q:"What kind of movement fits you?",       sub:"Or what you'd like it to be.", type:"choice",
    opts:[{v:"bodyweight",l:"Bodyweight strength",e:"🤸"},{v:"stretching",l:"Stretching",e:"🧘‍♀️"},{v:"mobility",l:"Mobility / joints",e:"🦴"},{v:"mixed",l:"Mix",e:"🔀"},{v:"unsure",l:"No idea yet",e:"🤷"}] },
  { id:"availableTime", q:"Realistically, how long can you give?", sub:"We stay within this.",         type:"choice",
    opts:[{v:"5",l:"5 minutes",e:"⚡"},{v:"10",l:"10 minutes",e:"🕐"},{v:"15",l:"15 minutes",e:"🕑"},{v:"20",l:"20 minutes",e:"🕒"},{v:"30+",l:"30+ minutes",e:"🕓"}] },
];

const STATE_OPTS = [
  {v:"motivated",   l:"Motivated",   e:"⚡"},
  {v:"confident",   l:"Confident",   e:"🔥"},
  {v:"low_energy",  l:"Low energy",  e:"🪫"},
  {v:"busy",        l:"Busy",        e:"⏱️"},
  {v:"stressed",    l:"Stressed",    e:"😮‍💨"},
  {v:"exhausted",   l:"Exhausted",   e:"😮"},
  {v:"restarting",  l:"Restarting",  e:"↩️"},
  {v:"overwhelmed", l:"Overwhelmed", e:"🌊"},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PERSISTENCE
// ═══════════════════════════════════════════════════════════════════════════════

const STORE_KEY = "comeback_v3";

function loadStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || null; }
  catch { return null; }
}
function saveStore(s) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch {}
}

const BLANK = {
  screen: "onboarding",
  onboardStep: 0,

  // onboarding profile
  profile: {},

  // workout behavior history
  history: [],

  // current emotional state
  manualState: null,
  manualStateDate: null,

  // active workout session
  activeWorkout: null,

  // last completed workout
  lastCompletedWorkoutId: null,

  // behavioral metrics
  streak: 0,
  missedDays: 0,
  consistencyScore: 50,

  // adaptive state
  currentMode: "motivated",

  // persistence
  lastWorkoutDate: null,
};

// ═══════════════════════════════════════════════════════════════════════════════
// SMALL UI ATOMS
// ═══════════════════════════════════════════════════════════════════════════════

const css = {
  label: { fontSize:11, color:"rgba(255,255,255,0.28)", letterSpacing:2, textTransform:"uppercase", margin:"0 0 10px", display:"block" },
};

function FadeIn({ children, delay=0 }) {
  const [v, setV] = useState(false);
  useEffect(() => { const t = setTimeout(() => setV(true), delay + 40); return () => clearTimeout(t); }, []);
  return <div style={{ opacity:v?1:0, transform:v?"translateY(0)":"translateY(10px)", transition:`opacity .35s ${delay}ms ease, transform .35s ${delay}ms ease` }}>{children}</div>;
}

function Pill({ label, color="#E8FF6B" }) {
  return <span style={{ fontSize:11, padding:"3px 10px", borderRadius:20, background:`${color}18`, color, border:`1px solid ${color}2e`, fontWeight:600, whiteSpace:"nowrap" }}>{label}</span>;
}

function ScoreRing({ score }) {
  const r = 18, circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const color = score >= 70 ? "#E8FF6B" : score >= 40 ? "#F4A261" : "#E07040";
  return (
    <svg width={44} height={44} viewBox="0 0 44 44">
      <circle cx={22} cy={22} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={3} />
      <circle cx={22} cy={22} r={r} fill="none" stroke={color} strokeWidth={3}
        strokeDasharray={`${dash} ${circ}`} strokeDashoffset={circ * 0.25}
        strokeLinecap="round" style={{ transition:"stroke-dasharray .6s ease" }} />
      <text x={22} y={27} textAnchor="middle" fill={color} fontSize={11} fontWeight={700} fontFamily="DM Mono">{score}</text>
    </svg>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ONBOARDING SCREEN
// ═══════════════════════════════════════════════════════════════════════════════

function Onboarding({ stepIndex, profile, onAnswer }) {
  const step = STEPS[stepIndex];
  const [textVal, setTextVal] = useState(profile[step?.id] || "");
  const [entered, setEntered] = useState(false);
  const inputRef = useRef();

  useEffect(() => {
    setEntered(false);
    setTextVal(profile[step?.id] || "");
    const t = setTimeout(() => { setEntered(true); if (step?.type === "text") inputRef.current?.focus(); }, 60);
    return () => clearTimeout(t);
  }, [stepIndex]);

  const submitText = () => {
    const val = textVal.trim();
    if (!val) return;
    onAnswer(step.id, val);
  };

  return (
    <div style={{ opacity:entered?1:0, transform:entered?"translateY(0)":"translateY(12px)", transition:"all .32s ease", display:"flex", flexDirection:"column", gap:22 }}>
      {/* Progress bar */}
      <div style={{ display:"flex", gap:4 }}>
        {STEPS.map((_,i) => (
          <div key={i} style={{ height:3, flex: i===stepIndex ? 2:1, borderRadius:3,
            background: i < stepIndex ? "#E8FF6B" : i===stepIndex ? "rgba(232,255,107,0.6)" : "rgba(255,255,255,0.1)",
            transition:"all .25s" }} />
        ))}
      </div>

      <div>
        <p style={{ margin:"0 0 10px", fontSize:11, color:"rgba(255,255,255,0.28)", letterSpacing:2, textTransform:"uppercase" }}>
          {stepIndex+1} / {STEPS.length}
        </p>
        <h2 style={{ margin:0, fontSize:"clamp(20px,5vw,26px)", fontFamily:"'Lora',serif", fontWeight:700, color:"#fff", lineHeight:1.25 }}>
          {step.q}
        </h2>
        <p style={{ margin:"7px 0 0", fontSize:13, color:"rgba(255,255,255,0.36)" }}>{step.sub}</p>
      </div>

      {step.type === "text" ? (
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          <input ref={inputRef} value={textVal} onChange={e => setTextVal(e.target.value)}
            onKeyDown={e => e.key==="Enter" && submitText()}
            placeholder={step.placeholder}
            style={{ background:"rgba(255,255,255,0.06)", border:"1.5px solid rgba(255,255,255,0.14)", borderRadius:13, padding:"14px 16px", fontSize:15, color:"#fff", outline:"none", fontFamily:"'DM Mono',monospace" }} />
          <button onClick={submitText}
            style={{ background: textVal.trim() ? "#E8FF6B":"rgba(255,255,255,0.08)", border:"none", borderRadius:13, padding:"13px", fontSize:14, fontWeight:700, color: textVal.trim() ? "#0a0a0d":"rgba(255,255,255,0.3)", cursor: textVal.trim() ? "pointer":"default", transition:"all .2s" }}>
            Continue
          </button>
          {stepIndex > 0 && <button onClick={()=>onAnswer("__skip__","__skip__")}
            style={{background:"none",border:"none",color:"rgba(255,255,255,0.22)",fontSize:12,cursor:"pointer"}}>
            Skip for now
          </button>}
        </div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {step.opts.map(o => (
            <button key={o.v} onClick={() => onAnswer(step.id, o.v)}
              style={{ background:"rgba(255,255,255,0.05)", border:"1.5px solid rgba(255,255,255,0.09)", borderRadius:13, padding:"13px 16px", display:"flex", alignItems:"center", gap:11, cursor:"pointer", color:"#fff", fontSize:14, fontWeight:500, textAlign:"left", transition:"all .14s" }}
              onMouseEnter={e=>{e.currentTarget.style.background="rgba(232,255,107,0.09)";e.currentTarget.style.borderColor="rgba(232,255,107,0.3)";}}
              onMouseLeave={e=>{e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.borderColor="rgba(255,255,255,0.09)";}}
            >
              <span style={{fontSize:17}}>{o.e}</span>{o.l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════

function Dashboard({ store, userState, onStart, onSkip, onNotToday, onStateChange, onReset }) {
  const { profile, history, manualState } = store;
  const workouts  = routeWorkouts(userState, profile);

  // Message shown today — stable within a session (recalc only when state changes)
  const [msg, setMsg] = useState(() => pickMessage(userState));
  const prevStateRef = useRef(userState.currentState);
  useEffect(() => {
    if (userState.currentState !== prevStateRef.current) {
      setMsg(pickMessage(userState));
      prevStateRef.current = userState.currentState;
    }
  }, [userState.currentState]);

  const statusInfo = {
    confident:    { t: `${userState.streak} days running`, c:"#E8FF6B" },
    motivated:    { t: userState.streak > 0 ? `${userState.streak} day streak` : "Active", c:"#E8FF6B" },
    inconsistent: { t: `${userState.missedDays}d off`, c:"#F4A261" },
    restarting:   { t: "Coming back", c:"#E07040" },
    overwhelmed:  { t: "Take it easy", c:"#F4A261" },
    exhausted:    { t: "Easy mode", c:"#F4A261" },
    busy:         { t: "Quick one", c:"#E8FF6B" },
    stressed:     { t: "Slow today", c:"#F4A261" },
    low_energy:   { t: "Low energy", c:"#F4A261" },
  }[userState.currentState] || { t:"Active", c:"#E8FF6B" };

  // Did user already do something today?
  const todayStr = new Date().toDateString();
  const todayAction = history.filter(h => new Date(h.date).toDateString() === todayStr).slice(-1)[0];
  const doneToday = todayAction?.action === "complete";

  const gentle = ["exhausted","overwhelmed","restarting","low_energy"].includes(userState.currentState);

  // Last 21 days heatmap
  const heatDays = Array.from({length:21}, (_,i) => {
    const d = new Date(); d.setDate(d.getDate() - (20-i));
    const ds = d.toDateString();
    const events = history.filter(h => new Date(h.date).toDateString() === ds);
    const status = events.some(e=>e.action==="complete") ? "done"
                 : events.some(e=>e.action==="skip")     ? "skip"
                 : events.some(e=>e.action==="not_today") ? "rest"
                 : "empty";
    return { d, status };
  });

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:22 }}>

      {/* Header */}
      <FadeIn>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
          <div>
            <h2 style={{ margin:0, fontSize:22, fontFamily:"'Lora',serif", fontWeight:700, color:"#fff" }}>
              {profile.name ? `${profile.name}.` : "Today."}
            </h2>
            <p style={{ margin:"4px 0 0", fontSize:12, color:"rgba(255,255,255,0.3)" }}>
              {new Date().toLocaleDateString("en",{weekday:"long",month:"long",day:"numeric"})}
            </p>
            {userState.missedDays > 0 && (
              <p
    style={{
      margin: "6px 0 0",
      fontSize: 12,
      color: "rgba(255,255,255,0.28)",
    }}
  >
    {userState.missedDays} day
    {userState.missedDays > 1 ? "s" : ""}
    {" "}since last session
  </p>
            )
              
            }
          </div>
          <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:6 }}>
            <Pill label={statusInfo.t} color={statusInfo.c} />
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <span style={{ fontSize:11, color:"rgba(255,255,255,0.25)" }}>consistency</span>
              <ScoreRing score={userState.consistencyScore} />
            </div>
          </div>
        </div>
      </FadeIn>

      {/* Message */}
      <FadeIn delay={60}>
        <div style={{ background:"rgba(232,255,107,0.04)", border:"1px solid rgba(232,255,107,0.12)", borderRadius:15, padding:"15px 18px" }}>
          {doneToday
            ? <p style={{ margin:0, fontSize:15, color:"rgba(255,255,255,0.75)", fontFamily:"'Lora',serif", fontStyle:"italic" }}>
                "Done for today. That's it."
              </p>
            : <p style={{ margin:0, fontSize:15, lineHeight:1.65, color:"rgba(255,255,255,0.78)", fontFamily:"'Lora',serif", fontStyle:"italic" }}>"{msg}"</p>
          }
        </div>
      </FadeIn>

      {/* Current state selector */}
      <FadeIn delay={100}>
        <div>
          <span style={css.label}>How are you today?</span>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:7 }}>
            {STATE_OPTS.map(o => (
              <button key={o.v} onClick={() => onStateChange(o.v)}
                style={{ background: manualState===o.v?"rgba(232,255,107,0.11)":"rgba(255,255,255,0.04)", border:`1.5px solid ${manualState===o.v?"rgba(232,255,107,0.38)":"rgba(255,255,255,0.08)"}`, borderRadius:11, padding:"10px 12px", display:"flex", alignItems:"center", gap:8, cursor:"pointer", color: manualState===o.v?"#E8FF6B":"rgba(255,255,255,0.6)", fontSize:13, fontWeight: manualState===o.v?600:400, textAlign:"left", transition:"all .14s" }}>
                <span style={{fontSize:14}}>{o.e}</span>{o.l}
              </button>
            ))}
          </div>
        </div>
      </FadeIn>

      {/* Workout list */}
      <FadeIn delay={140}>
        <div>
          <span style={css.label}>{gentle ? "Gentle options" : doneToday ? "Want another?" : "For today"}</span>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {workouts.map((w,i) => (
              <WorkoutCard key={w.id} w={w} primary={i===0 && !doneToday}
                onStart={() => onStart(w)}
                onSkip={() => onSkip(w)}
              />
            ))}
          </div>
          {/* Not today button — low pressure */}
          {!doneToday && (
            <button onClick={onNotToday}
              style={{ marginTop:10, background:"none", border:"1px solid rgba(255,255,255,0.08)", borderRadius:11, padding:"10px 14px", fontSize:13, color:"rgba(255,255,255,0.35)", cursor:"pointer", width:"100%", transition:"all .14s" }}
              onMouseEnter={e=>{e.currentTarget.style.color="rgba(255,255,255,0.55)";}}
              onMouseLeave={e=>{e.currentTarget.style.color="rgba(255,255,255,0.35)";}}
            >
              Not today — and that's fine
            </button>
          )}
        </div>
      </FadeIn>

      {/* Heatmap */}
      <FadeIn delay={180}>
        <div>
          <span style={css.label}>Last 21 days</span>
          <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
            {heatDays.map((d,i) => {
              const col = d.status==="done" ? "#E8FF6B" : d.status==="skip" ? "#F4A26188" : d.status==="rest" ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.06)";
              return (
                <div key={i} title={`${d.d.toDateString()} — ${d.status}`}
                  style={{ width:28, height:28, borderRadius:7, background:col, border: d.status==="done" ? "1px solid rgba(232,255,107,0.4)":"1px solid rgba(255,255,255,0.06)", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  {d.status==="done" && <span style={{fontSize:11}}>✓</span>}
                  {d.status==="skip" && <span style={{fontSize:9,color:"rgba(255,255,255,0.5)"}}>—</span>}
                </div>
              );
            })}
          </div>
          <p style={{ fontSize:11, color:"rgba(255,255,255,0.2)", marginTop:8 }}>
            ✓ done &nbsp;— skipped &nbsp;□ missed
          </p>
        </div>
      </FadeIn>

      {/* Dev reset */}
      <button onClick={onReset} style={{ background:"none", border:"none", color:"rgba(255,255,255,0.12)", fontSize:11, cursor:"pointer", textDecoration:"underline", textAlign:"left" }}>reset (dev)</button>
    </div>
  );
}

function WorkoutCard({ w, primary, onStart, onSkip }) {
  return (
    <div style={{ background: primary?"rgba(232,255,107,0.07)":"rgba(255,255,255,0.03)", border:`1.5px solid ${primary?"rgba(232,255,107,0.22)":"rgba(255,255,255,0.07)"}`, borderRadius:14, padding:"13px 15px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:10 }}>
        <div style={{ flex:1 }}>
          <p style={{ margin:0, fontSize:14, fontWeight:600, color:"#fff" }}>{w.name}</p>
          <p style={{ margin:"3px 0 0", fontSize:12, color:"rgba(255,255,255,0.35)" }}>{w.dur} min · {w.exercises.length} movements</p>
        </div>
        <button onClick={onStart} style={{ background: primary?"#E8FF6B":"rgba(255,255,255,0.09)", border:"none", borderRadius:10, padding:"8px 15px", fontSize:13, fontWeight:700, color: primary?"#0a0a0d":"#fff", cursor:"pointer", flexShrink:0 }}>
          Start
        </button>
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:8 }}>
        <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
          {w.exercises.slice(0,3).map((e,i) => (
            <span key={i} style={{ fontSize:10, padding:"2px 7px", borderRadius:6, background:"rgba(255,255,255,0.06)", color:"rgba(255,255,255,0.32)", textTransform:"uppercase", letterSpacing:.8 }}>
              {e.split(" ").slice(-2).join(" ")}
            </span>
          ))}
        </div>
        <button onClick={onSkip} style={{ background:"none", border:"none", fontSize:11, color:"rgba(255,255,255,0.2)", cursor:"pointer", padding:"2px 4px" }}
          title="Skip this workout">
          skip
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVE WORKOUT SCREEN
// ═══════════════════════════════════════════════════════════════════════════════

function ActiveWorkout({ workout, onComplete, onQuit }) {
  const [phase, setPhase] = useState("preview"); // preview | exercise | done
  const [step, setStep]   = useState(0);
  const total = workout.exercises.length;

  const advance = () => {
    if (step < total - 1) setStep(s => s + 1);
    else setPhase("done");
  };

  if (phase === "done") return (
    <FadeIn>
      <div style={{ display:"flex", flexDirection:"column", gap:20, alignItems:"center", paddingTop:32, textAlign:"center" }}>
        <div style={{ width:60, height:60, borderRadius:"50%", background:"rgba(232,255,107,0.14)", border:"1.5px solid rgba(232,255,107,0.4)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:24, color:"#E8FF6B" }}>✓</div>
        <div>
          <h2 style={{ margin:0, fontFamily:"'Lora',serif", fontSize:24, color:"#fff" }}>{workout.name}</h2>
          <p style={{ margin:"8px 0 0", color:"rgba(255,255,255,0.42)", fontSize:14 }}>{workout.dur} min. Done.</p>
        </div>
        <button onClick={onComplete}
          style={{ background:"#E8FF6B", border:"none", borderRadius:13, padding:"14px", fontSize:15, fontWeight:700, color:"#0a0a0d", cursor:"pointer", width:"100%" }}>
          Log it
        </button>
      </div>
    </FadeIn>
  );

  if (phase === "preview") return (
    <div style={{ display:"flex", flexDirection:"column", gap:17 }}>
      <button onClick={onQuit} style={{ background:"none", border:"none", color:"rgba(255,255,255,0.3)", fontSize:13, cursor:"pointer", textAlign:"left", padding:0 }}>← back</button>
      <div>
        <h2 style={{ margin:0, fontFamily:"'Lora',serif", fontSize:22, color:"#fff" }}>{workout.name}</h2>
        <p style={{ margin:"5px 0 0", color:"rgba(255,255,255,0.35)", fontSize:13 }}>{workout.dur} min · {total} movements</p>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:7 }}>
        {workout.exercises.map((ex,i) => (
          <div key={i} style={{ display:"flex", gap:11, alignItems:"center", background:"rgba(255,255,255,0.04)", borderRadius:10, padding:"11px 13px" }}>
            <span style={{ color:"#E8FF6B", fontWeight:700, fontSize:12, minWidth:16 }}>{i+1}</span>
            <span style={{ color:"rgba(255,255,255,0.72)", fontSize:14 }}>{ex}</span>
          </div>
        ))}
      </div>
      <button onClick={() => setPhase("exercise")}
        style={{ background:"#E8FF6B", border:"none", borderRadius:13, padding:"13px", fontSize:15, fontWeight:700, color:"#0a0a0d", cursor:"pointer" }}>
        Go
      </button>
      <button onClick={onQuit}
        style={{ background:"none", border:"none", color:"rgba(255,255,255,0.22)", fontSize:12, cursor:"pointer" }}>
        Changed my mind
      </button>
    </div>
  );

  // exercise phase
  const pct = ((step + 1) / total) * 100;
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      <div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:"rgba(255,255,255,0.3)", marginBottom:7 }}>
          <span>{step+1} / {total}</span><span>{workout.name}</span>
        </div>
        <div style={{ height:3, background:"rgba(255,255,255,0.08)", borderRadius:3 }}>
          <div style={{ height:"100%", width:`${pct}%`, background:"#E8FF6B", borderRadius:3, transition:"width .4s ease" }} />
        </div>
      </div>

      <div style={{ background:"rgba(232,255,107,0.04)", border:"1px solid rgba(232,255,107,0.14)", borderRadius:20, padding:"48px 24px", display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center", textAlign:"center", minHeight:200 }}>
        <p style={{ color:"rgba(255,255,255,0.22)", fontSize:11, textTransform:"uppercase", letterSpacing:2, marginBottom:14 }}>Now</p>
        <h3 style={{ fontSize:"clamp(18px,5vw,24px)", fontFamily:"'Lora',serif", color:"#fff", margin:0, lineHeight:1.4 }}>
          {workout.exercises[step]}
        </h3>
      </div>

      {/* Next peek */}
      {step < total-1 && (
        <p style={{ fontSize:12, color:"rgba(255,255,255,0.25)", textAlign:"center", margin:0 }}>
          Next: {workout.exercises[step+1]}
        </p>
      )}

      <button onClick={advance}
        style={{ background:"#E8FF6B", border:"none", borderRadius:13, padding:"14px", fontSize:15, fontWeight:700, color:"#0a0a0d", cursor:"pointer" }}>
        {step < total-1 ? "Next" : "Done"}
      </button>
      <button onClick={onQuit}
        style={{ background:"none", border:"none", color:"rgba(255,255,255,0.18)", fontSize:12, cursor:"pointer" }}>
        Quit workout
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT
// ═══════════════════════════════════════════════════════════════════════════════

  export default function App() {

  const [store, setStore] = useState(() => loadStore() || BLANK);

  // auto-save
  useEffect(() => {
    saveStore(store);
  }, [store]);

  // reset emotional state daily
  useEffect(() => {

    if (
      store.manualStateDate &&
      store.manualStateDate !== new Date().toDateString()
    ) {

      set({
        manualState: null,
        manualStateDate: null,
      });

    }

  }, []);

  // centralized updater
  const set = (update) => {

    const next =
      typeof update === "function"
        ? update(store)
        : { ...store, ...update };

    setStore(next);

  };

  // derived behavioral state
  const userState = buildUserState(
    store.history,
    store.manualState
  );

  // onboarding
  const handleOnboardAnswer = (field, value) => {

    if (field === "__skip__") {

      const next = store.onboardStep + 1;

      if (next >= STEPS.length) {

        set({
          screen: "dashboard",
          onboardStep: 0,
        });

      } else {

        set({
          onboardStep: next,
        });

      }

      return;
    }

    const profile = {
      ...store.profile,
      [field]: value,
    };

    const next = store.onboardStep + 1;

    if (next >= STEPS.length) {

      set({
        screen: "dashboard",
        profile,
        onboardStep: 0,
      });

    } else {

      set({
        profile,
        onboardStep: next,
      });

    }

  };

  // emotional state
  const handleStateChange = (v) => {

    set({
      manualState: v,
      manualStateDate: new Date().toDateString(),
    });

  };

  // start workout
  const handleStart = (w) => {

    set({
      screen: "workout",
      activeWorkout: w,
    });

  };

  // skip specific workout
  const handleSkip = (w) => {

    const entry = {
      date: new Date().toISOString(),
      action: "skip",
      workoutId: w.id,
      workoutName: w.name,
      stateAtTime: store.manualState || "auto",
    };

    set((s) => ({
      ...s,
      history: [...s.history, entry],
    }));

  };

  // not today
  const handleNotToday = () => {

    const entry = {
      date: new Date().toISOString(),
      action: "not_today",
      workoutId: null,
      workoutName: null,
      stateAtTime: store.manualState || "auto",
    };

    set((s) => ({
      ...s,
      history: [...s.history, entry],
    }));

  };

  // complete workout
  const handleComplete = () => {

    const w = store.activeWorkout;

    const entry = {
      date: new Date().toISOString(),
      action: "complete",
      workoutId: w.id,
      workoutName: w.name,
      stateAtTime: store.manualState || "auto",
    };

    set((s) => ({
      ...s,

      screen: "dashboard",

      activeWorkout: null,

      lastCompletedWorkoutId: w.id,

      lastWorkoutDate: new Date().toISOString(),

      history: [...s.history, entry],
    }));

  };

  // quit active workout
  const handleQuit = () => {

    set({
      screen: "dashboard",
      activeWorkout: null,
    });

  };

  // dev reset
  const handleReset = () => {

    localStorage.removeItem(STORE_KEY);

    setStore(BLANK);

  };

  const showWordmark = store.screen !== "workout";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0a0a0d",
        backgroundImage:
          "radial-gradient(ellipse at 15% 10%, rgba(232,255,107,0.052) 0%, transparent 55%), radial-gradient(ellipse at 85% 85%, rgba(80,160,255,0.032) 0%, transparent 55%)",
        display: "flex",
        justifyContent: "center",
        fontFamily: "'DM Mono',monospace",
        padding: "0 0 64px",
      }}
    >

      <style>{`
        * {
          box-sizing:border-box;
        }

        button {
          font-family:inherit;
        }

        input {
          font-family:inherit;
        }

        ::-webkit-scrollbar {
          display:none;
        }
      `}</style>

      <div
        style={{
          width: "100%",
          maxWidth: 400,
          padding: "44px 22px 0",
        }}
      >

        {showWordmark && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 28,
            }}
          >
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#E8FF6B",
              }}
            />

            <span
              style={{
                fontSize: 11,
                fontWeight: 500,
                letterSpacing: 3,
                textTransform: "uppercase",
                color: "rgba(255,255,255,0.22)",
              }}
            >
              comeback
            </span>
          </div>
        )}

        {store.screen === "onboarding" && (
          <Onboarding
            stepIndex={store.onboardStep}
            profile={store.profile}
            onAnswer={handleOnboardAnswer}
          />
        )}

        {store.screen === "dashboard" && (
          <Dashboard
            store={store}
            userState={userState}
            onStart={handleStart}
            onSkip={handleSkip}
            onNotToday={handleNotToday}
            onStateChange={handleStateChange}
            onReset={handleReset}
          />
        )}

        {store.screen === "workout" &&
          store.activeWorkout && (
            <ActiveWorkout
              workout={store.activeWorkout}
              onComplete={handleComplete}
              onQuit={handleQuit}
            />
          )}

      </div>
    </div>
  );
}