
"use strict";
/* ---------------- constants ---------------- */
const STAGES = ["Lead","Qualified","Engaging","Bid submitted","Awarded","Contracted","Collecting","Commission paid"];
const LOBBY = ["Not Started","Initial Contact Made","Meeting Held","Proposal / EOI Submitted","Follow-Up In Progress","Negotiation","Tender Awarded","Tender Lost"];
const SOURCES = ["Government e-procurement portal","Client website","National newspaper","Tender aggregator","Client mailing list","OEM or partner alert","Restricted invitation / RFQ","Existing client","Own prospecting"];
const CATEGORIES = ["ERP implementation","Business application","System development","Software licensing","Support & maintenance","Infrastructure / hardware","Consultancy","Other ICT"];
const TTYPES = ["RFP","RFQ","EOI","Restricted tender","Direct procurement"];
const MTYPES = ["Physical visit","Pre-bid meeting (called by client)","Site visit (called by client)","Virtual meeting","Phone call"];
const PHYSICAL = MTYPES.slice(0,3);
const EVIDENCE = ["Signed attendance sheet","Client stamp / official letter","Geotagged photo at client premises","Business card + email confirmation","Client calendar invite / minutes","None"];
const ROLES = ["Director","MD/CEO","Bid Manager","Senior Associate","Junior Associate","Marketing Manager","Marketing Officer","Finance","Legal Reviewer","Technical Lead"];
/* Bidding Department SOPs */
const TRACKER = ["Under Review","Bid","Bid with conditions","No-Bid","In Preparation","In Review","Approved","Submitted","Under Evaluation","Won","Lost","Contract Signed – Handed Over","Completed","Closed"];
const SC_CRIT = [
  {k:"tech",l:"Technical fit and capability"},{k:"exp",l:"Relevant experience and references"},{k:"rel",l:"Client relationship and insight"},
  {k:"comp",l:"Competitive position"},{k:"margin",l:"Margin and commercial terms"},{k:"risk",l:"Delivery risk and technical team capacity"},{k:"time",l:"Time and resources available"}];
const ACT_TYPES = ["Clarification","Pre-bid meeting","Site visit","Demonstration / proof of concept","Tender opening","Post-qualification response","Follow-up","Completion follow-up","Debrief","Other"];
const COST_CATS = ["Staff & consultant days","Software licences & subscriptions","Hardware","Customisation & development","Integrations","Data migration","Training","Travel","Subcontractors","Warranty, support & maintenance","Overheads","Contingency","Financing costs","Cost of tender security","Taxes"];
const TYPICAL_DOCS = ["Certificate of incorporation","CR12 / company search","Tax compliance certificate","Single business permit","OEM / partner authorisation letter","ICT regulator or professional registration","Audited financial statements","Bank statements / letter of financial standing","Tender security / bid bond / declaration","Form of Tender (signed)","Confidential Business Questionnaire","Self-declarations, anti-corruption and conflict-of-interest forms","Power of attorney / company resolution","Evidence of similar work (contracts, LPOs, completion certificates, recommendations)","Key staff CVs and certificates","AGPO / preference certificate"];
const FINAL_CHECKS = [
  ["c1","Tender number, title and entity name correct on every document and envelope"],["c2","All addenda included and acknowledged"],
  ["c3","All client forms completed, signed, stamped and dated by the authorised signatory"],["c4","All mandatory documents attached and valid (no expired certificates)",true],
  ["c5","Tender security or declaration attached, with the correct amount, validity and beneficiary"],["c6","Technical proposal follows the required structure and answers every requirement"],
  ["c7","Financial proposal uses the client's price schedules unchanged; arithmetic checked twice",true],["c8","Prices in figures and words match; currency and taxes correct"],
  ["c9","Bid validity period meets or exceeds the requirement"],["c10","Pages numbered, indexed and bound or uploaded as required"],
  ["c11","Required number of originals and copies prepared; soft copies provided if required"],["c12","Director approval recorded",true],
  ["c13","Submission receipt obtained and filed; copy of the full submission archived",true],["c14","GreenCom Tender Lobbying Tracker updated to Submitted",true]];
const HANDOVER = [["h1","Signed contract and any amendments"],["h2","Full tender document and addenda"],["h3","Our submitted technical and financial proposals"],["h4","Clarification Log"],["h5","Price schedules and payment milestones"],["h6","Commitments, assumptions, exclusions and risks recorded during bidding"],["h7","Warranty and SLA obligations"],["h8","Client contacts"]];
const FOLDERS = ["01 Tender Documents and Addenda","02 Clarifications","03 Compliance and Statutory Documents","04 Technical Proposal","05 Financial Proposal","06 Review Records","07 Final Submission","08 Post-Submission and Contract"];
/* Commission parameters live in secure/commission, readable only by Editors (Director, MD/CEO, Finance). Defaults here are blank on purpose. */
const COMM_KEYS = ["commRate","commCap","minMarginPct","minVerified","whtComm","retentionPct","bidCommBM","bidCommSA","bidCommJA","bidCommBase"];
const DEFAULT_CFG = {commRate:0,commCap:0,minMarginPct:0,minVerified:0,whtComm:0,vatRate:0.16,tier1Min:20000000,tier2Min:5000000,
  geoRadius:150,minDwell:20,minChars:120,feeL1Max:20000,feeL2Max:100000,feeCapPct:0.005,retireDays:7,hospLimit:2000,retentionPct:0,
  standstillDays:14,reportStart:"2026-11-01",reportEnd:"2026-12-31",staff:[],feeCategories:[],
  scWeights:{tech:60,exp:20,rel:2,comp:5,margin:3,risk:5,time:5}, bidThreshold:4.0, directorThreshold:3.0, submitBufferH:48, clarBufferDays:3,
  decisionDays:2, followUpDays:7, escalateDays:30, validityAlertDays:14, reviewDays:14, targetMargin:0.2,
  bidCommBM:0, bidCommSA:0, bidCommJA:0, bidCommBase:"Contract value ex-VAT"};
const COLLS = {tenders:"t",meetings:"m",stakeholders:"sh",deals:"d",invoices:"inv",payouts:"po",documents:"docs",fees:"fee",checkins:"ck",biditems:"bi",library:"lib",experience:"exp"};
const XLSX_URL = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";

/* ---------------- state ---------------- */
const S = {cfg:{...DEFAULT_CFG}, t:{},m:{},sh:{},d:{},inv:{},po:{},docs:{},fee:{},ck:{},bi:{},lib:{},exp:{}, so:{}, ppl:{}, prof:{}, loaded:new Set(), db:null, user:null, dl:null,
  uid:null, email:null, staff:null, emailMatch:null, canEdit:false, isOwner:false, dirty:null, busy:false, tab:{}, filter:{q:"",stage:"",lead:"",tier:""}, tf:{status:"open",q:""},
  month:new Date().toLocaleDateString("en-CA").slice(0,7), quarter:"", dbState:"loading", imp:null, editItem:null,
  mycomm:null, mycommAll:{}, main:{}, secure:{}, ai:null, reader:{open:false}, aiSc:{}, aiClar:{}, aiDraft:{}, brief:{}, chat:[], chatBusy:false, aiOpen:false, pal:false, palIdx:0, minCheck:{}};

/* ---------------- helpers ---------------- */
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const has = v => v !== "" && v != null;
const fmt = (n, d=0) => num(n).toLocaleString("en-KE",{minimumFractionDigits:d,maximumFractionDigits:d});
const kes = n => { n = num(n); const a = Math.abs(n); return a >= 1e9 ? (n/1e9).toFixed(2)+" bn" : a >= 1e6 ? (n/1e6).toFixed(1)+" m" : a >= 1e3 ? Math.round(n/1e3)+" k" : fmt(n); };
const pct = (n, d=0) => (num(n)*100).toFixed(d)+"%";
const today = () => new Date().toLocaleDateString("en-CA");
const nowIso = () => new Date().toISOString();
const dOnly = s => String(s||"").slice(0,10);
const days = (a,b) => (Date.parse(dOnly(b)) - Date.parse(dOnly(a))) / 864e5;
const addDays = (s,n) => new Date(Date.parse(dOnly(s)) + n*864e5).toISOString().slice(0,10);
function wdays(a,b){ let d = Date.parse(dOnly(a)), e = Date.parse(dOnly(b)); if (isNaN(d) || isNaN(e)) return null; let sign = 1; if (e < d) { [d,e] = [e,d]; sign = -1; } let n = 0; for (let x = d + 864e5; x <= e; x += 864e5) { const w = new Date(x).getUTCDay(); if (w !== 0 && w !== 6) n++; } return n*sign; }
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fd = s => { s = dOnly(s); if (!/^\d{4}-\d\d-\d\d$/.test(s)) return "—"; return s.slice(8,10)+" "+MON[+s.slice(5,7)-1]+" "+s.slice(0,4); };
const ftime = s => s && String(s).length > 10 ? String(s).slice(11,16) : "";
const pill = (txt, cls="") => `<span class="pill ${cls}">${esc(txt)}</span>`;
const safeUrl = u => /^https:\/\//i.test(u||"") ? u : "";
const link = (u, label) => safeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label||"Open")}</a>` : esc(u||"");
const list = o => Object.values(o);
const short = n => String(n||"").replace(/\s*\(.*\)/,"");
const staffBy = name => (S.cfg.staff||[]).find(s => s.name === name);
const lvl = name => num(staffBy(name)?.level);
const tierOf = b => num(b) >= S.cfg.tier1Min ? "Tier 1" : num(b) >= S.cfg.tier2Min ? "Tier 2" : "Tier 3";
function toast(msg){ const el = document.createElement("div"); el.className="toast"; el.setAttribute("role","status"); el.textContent=msg; document.body.appendChild(el); setTimeout(()=>el.remove(),3200); }
function nextId(prefix, coll, width){ let mx = 0; for (const id of Object.keys(S[coll])) { const m = id.match(/^[A-Z]+-(\d+)$/); if (id.startsWith(prefix) && m) mx = Math.max(mx, +m[1]); } return prefix + String(mx+1).padStart(width,"0"); }
function setPath(o, path, v){ const ks = path.split("."); let c = o; ks.slice(0,-1).forEach(k => { c[k] = (c[k] && typeof c[k]==="object") ? c[k] : {}; c = c[k]; }); c[ks.at(-1)] = v; }
function getPath(o, path){ return path.split(".").reduce((c,k)=> c==null ? undefined : c[k], o); }
const clone = o => JSON.parse(JSON.stringify(o||{}));

/* ---------------- persistence ---------------- */
async function save(coll, id, patch, whole){
  if (!S.db) { toast("Shared data is not connected in this view, so nothing was saved."); return false; }
  const key = COLLS[coll] || null, exists = key && S[key][id];
  const stamp = {updatedAt:nowIso(), updatedBy:S.uid || ""};
  try {
    const ref = S.db.collection(coll).doc(id);
    if (!whole && exists) await ref.update({...patch, ...stamp});
    else { const base = exists && !whole ? clone(S[key][id]) : {}; delete base.id; await ref.set({...base, ...patch, ...stamp}); }
    return true;
  } catch(e){ toast(e && e.code === "invalid_argument" ? "Your access does not allow this change. Contracts, invoices, payouts, policy and imports need Editor access." : "Not saved: " + (e && e.message || "try again")); return false; }
}

/* ---------------- sign-offs: each person writes only their own ---------------- */
const staffOfUid = uid => (S.cfg.staff||[]).find(s => s.uid && s.uid === uid) || null;
function signoffs(key){
  const out = [];
  for (const [uid, doc] of Object.entries(S.so)) { const e = doc && doc[key]; if (e && typeof e === "object") { const st = staffOfUid(uid); out.push({...e, uid, staff:st, name: st ? st.name : ""}); } }
  return out.sort((a,b) => String(a.at||"").localeCompare(String(b.at||"")));
}
function approval(key, test){ const ok = signoffs(key).filter(e => e.staff && test(e.staff)); return ok.at(-1) || null; }
async function signoff(key, val){
  if (!S.db || !S.uid) { toast("Sign in to record approvals."); return false; }
  if (!S.staff) { toast("Your account has no staff record yet. Ask the system administrator."); return false; }
  const cur = clone(S.so[S.uid]); delete cur.id;
  cur[key] = {...val, at:nowIso()};
  try { await S.db.doc("signoffs/" + S.uid).set(cur); return true; } catch(e){ toast("Sign-off not saved: " + (e.message||"")); return false; }
}
const ge = n => s => num(s.level) >= n;
const role = r => s => s.role === r;
const isFin = role("Finance"), isBM = role("Bid Manager"), isSA = role("Senior Associate"), isLegal = role("Legal Reviewer"), isTech = role("Technical Lead");

/* ---------------- who is viewing ---------------- */
const me = () => S.staff;
const myLvl = () => num(S.staff?.level);
const amRole = r => S.staff?.role === r;
const amFinance = () => amRole("Finance");
const amBM = () => amRole("Bid Manager");
const writable = () => !!S.db;
const admin = () => !!S.db && S.canEdit;
/* ---------------- role-based access: everyone sees only what is at their level ---------------- */
const ROLE_PAGES = {
  "Finance":["dashboard","fees","deals","commission","documents","import","mycomm","guide"],
  "Bid Manager":["dashboard","tracker","pipeline","kpis","experience","library","sops","documents","mycomm","guide"],
  "Senior Associate":["dashboard","tracker","experience","library","sops","documents","mycomm","guide"],
  "Junior Associate":["dashboard","tracker","library","sops","documents","mycomm","guide"],
  "Marketing Manager":["dashboard","pipeline","meetings","fees","documents","mycomm","guide"],
  "Marketing Officer":["dashboard","pipeline","meetings","fees","mycomm","guide"],
  "Technical Lead":["dashboard","tracker","experience","guide"],
  "Legal Reviewer":["dashboard","tracker","sops","guide"]};
const ROLE_TABS = {"Senior Associate":["overview","decide","plan","clarify","comply","price","review","submit","evaluate","close"],"Junior Associate":["overview","plan","clarify","comply","submit","evaluate","close"],"Marketing Manager":["overview","people","meetings"],"Marketing Officer":["overview","people","meetings"],"Technical Lead":["overview","close"],"Legal Reviewer":["overview","review"],"Finance":["overview","evaluate","close"]};
const isExec = () => !!S.staff && num(S.staff.level) >= 2;
function canPage(k){
  if (k === "dashboard" || k === "guide") return true;
  if (k === "policy") return S.isOwner || isExec();
  if (!S.staff) return false;
  if (isExec()) return true;
  return (ROLE_PAGES[S.staff.role] || ["mycomm"]).includes(k);
}
function visibleTender(t){
  if (!t || !S.staff) return false;
  const r = S.staff.role, n = S.staff.name;
  if (isExec() || r === "Bid Manager" || r === "Marketing Manager") return true;
  const tm = bidTeam(t), st = bidStatus(t);
  if (r === "Senior Associate" || r === "Junior Associate") return [tm.senior, tm.junior].includes(n) || st === "Under Review" || (["Bid","Bid with conditions"].includes(st) && !tm.senior && !tm.junior);
  if (r === "Marketing Officer") return t.lead === n || list(S.m).some(m => m.tender === t.id && m.staff === n);
  if (r === "Technical Lead") return tm.tech === n || !!(t.bid && t.bid.result === "Won");
  if (r === "Legal Reviewer") return ["In Review","Approved","Submitted","Under Evaluation","Won"].includes(st);
  if (r === "Finance") return !!(t.bid && t.bid.result === "Won");
  return false;
}
function tabsFor(){ if (isExec() || amBM()) return TTABS; const a = ROLE_TABS[S.staff && S.staff.role]; return a ? TTABS.filter(x => a.includes(x[0])) : TTABS.filter(x => x[0] === "overview"); }
const seeAllMeetings = () => isExec() || amRole("Marketing Manager");
function noAccess(){ return `<div class="head"><div><h1>Not available</h1><p class="sub">This page is not part of your role. Ask the Director if you need access.</p></div><a class="btn pri" href="#dashboard">Go to your home page</a></div>`; }
function resolveStaff(){
  const st = S.cfg.staff || [];
  S.staff = S.uid ? st.find(s => s.uid && s.uid === S.uid) || null : null;
  S.emailMatch = !S.staff && S.email ? st.find(s => (s.email||"").toLowerCase() === S.email) || null : null;
}

/* ================= BIDDING DEPARTMENT LOGIC ================= */
const items = (tid, kind) => list(S.bi).filter(x => x.tender === tid && x.kind === kind).sort((a,b) => String(a.createdAt||"").localeCompare(String(b.createdAt||"")));
function screenOf(t){ const s = t.screen || {}; if (!s.ict && !s.eligible && !s.time) return {done:false, pass:false}; const pass = s.ict === "Yes" && s.eligible === "Yes" && s.time === "Yes"; return {done:!!(s.ict && s.eligible && s.time), pass, s}; }
function scoreOf(t){
  const sc = t.sc || {}, c = sc.crit || {}, W = S.cfg.scWeights || DEFAULT_CFG.scWeights;
  let tot = 0, w = 0, n = 0;
  SC_CRIT.forEach(k => { const wt = num(W[k.k]); w += wt; if (num(c[k.k])) { tot += num(c[k.k]) * wt; n++; } });
  const total = n === SC_CRIT.length && w ? Math.round(tot / w * 100) / 100 : null;
  const p2fail = has(sc.passMark) && has(sc.estScore) && num(sc.estScore) < num(sc.passMark);
  const knock = !!String(sc.knockouts||"").trim() && !sc.partner;
  const mand = sc.p1Elig === "No" || sc.p1Tech === "No" || p2fail || knock;
  const band = mand ? "NO-BID (mandatory or knock-out)" : total == null ? "NOT SCORED" : total >= S.cfg.bidThreshold ? "BID" : total >= S.cfg.directorThreshold ? "DIRECTOR DECIDES" : "NO-BID";
  return {total, mand, knock, band, weightSum:w};
}
const borderline = sc => has(sc) && num(sc) >= S.cfg.directorThreshold && num(sc) < S.cfg.bidThreshold;
function decisionOf(t){
  const a = signoffs("dec:"+t.id).filter(e => e.staff && (ge(2)(e.staff) || (isBM(e.staff) && !borderline(e.score) && !e.mand))).at(-1);
  return a ? {v:a.v, by:a.name, at:a.at, note:a.note||"", conditions:a.conditions||"", score:a.score} : null;
}
const isBidDecision = d => d && (d.v === "Bid" || d.v === "Bid with conditions");
function approvalOf(t){ const a = approval("appr:"+t.id, ge(2)); if (!a) return null; return {...a, stale: num(a.price) !== num(t.bid && t.bid.price)}; }
function arithOf(t, who){ const a = approval(`arith:${t.id}:${who}`, who === "bm" ? isBM : isSA); if (!a) return null; return {...a, stale: num(a.price) !== num(t.bid && t.bid.price)}; }
function costTotal(tid){ return items(tid,"cost").reduce((s,x) => s + num(x.qty||1)*num(x.rate), 0); }
function priceInfo(t){ const b = t.bid || {}, cost = costTotal(t.id) || num(b.cost), price = num(b.price); return {price, cost, margin: price ? (price - cost)/price : null}; }
function reviewOpen(tid){ return items(tid,"rev").filter(x => ["Critical","Major"].includes(x.priority) && x.status !== "Re-checked"); }
function docCheck(t){
  const ds = items(t.id,"doc"); const close = dOnly(t.closeDate);
  const rows = ds.map(x => { const cd = x.companyDoc ? S.docs[x.companyDoc] : null; const exp = cd ? cd.expiry : x.expiry;
    let st = "Missing";
    if (x.status === "Collected" || x.status === "Checked") st = x.status;
    let validity = "No expiry";
    if (exp) { if (close && exp < close) validity = "Expires before closing"; else if (close && exp < addDays(close, 30)) validity = "Renew: expires within 30 days of closing"; else validity = "Valid at closing"; }
    const ok = st === "Checked" && !!x.signed && !/before|Renew/.test(validity);
    return {x, cd, exp, st, validity, ok}; });
  return {rows, all: rows.length > 0 && rows.every(r => r.ok), bad: rows.filter(r => !r.ok).length};
}
function bidPlan(t){
  const b = t.bid || {}, ms = b.ms || {}, start = dOnly(t.issueDate || t.logged), close = t.closeDate;
  if (!start || !close) return null;
  const s = Date.parse(start), e = Date.parse(close); if (!(e > s)) return null;
  const at = f => new Date(s + (e - s)*f).toISOString().slice(0,10);
  const appr = approvalOf(t);
  const rows = [
    {k:"clar",l:"Clarification questions sent",due: t.clarDeadline ? addDays(t.clarDeadline, -S.cfg.clarBufferDays) : ""},
    {k:"tech",l:"Technical draft complete (60%)",due:at(.60)},{k:"price",l:"Pricing draft complete (65%)",due:at(.65)},
    {k:"red",l:"Red Team review (75%)",due:at(.75)},{k:"fix",l:"Corrections complete (85%)",due:at(.85)},
    {k:"appr",l:"Director approval (90%)",due:at(.90),auto:true},{k:"asm",l:"Final assembly (95%)",due:at(.95)},
    {k:"sub",l:`Submitted (${S.cfg.submitBufferH} h before closing)`,due:new Date(e - S.cfg.submitBufferH*36e5).toISOString().slice(0,10),auto:true}];
  rows.forEach(r => { r.done = r.k === "appr" ? (appr && !appr.stale ? dOnly(appr.at) : "") : r.k === "sub" ? dOnly(b.submittedAt) : ms[r.k] || ""; r.state = r.done ? (r.due && r.done > r.due ? "Done late" : "Done") : (r.due && r.due < today() ? "Overdue" : "Upcoming"); });
  return rows;
}
const onTime = t => { const b = t.bid || {}; if (!b.submittedAt || !t.closeDate) return null; return Date.parse(t.closeDate) - Date.parse(b.submittedAt) >= S.cfg.submitBufferH*36e5; };
const completion = t => approval("done:"+t.id, isTech);
const handoverAck = t => approval("hand:"+t.id, isTech);
function lettersOk(t){ const c = (t.bid||{}).completion || {}; return !!(c.certDate && c.recDate && approval("letters:"+t.id, isSA)); }
function bidStatus(t){
  const b = t.bid || {}, dec = decisionOf(t), deal = list(S.d).find(d => d.tender === t.id);
  if (b.lessons && b.lessons.date && (["Lost","Cancelled","Non-responsive"].includes(b.result) || lettersOk(t))) return "Closed";
  if (lettersOk(t)) return "Completed";
  if (b.result === "Won" && ((deal && dealSigned(deal)) || ((b.contract||{}).signedDate && (b.contract||{}).no)) && handoverAck(t)) return "Contract Signed – Handed Over";
  if (b.result === "Won") return "Won";
  if (["Lost","Cancelled","Non-responsive"].includes(b.result)) return "Lost";
  if (b.submittedAt && b.receipt) return (b.openingDate && dOnly(b.openingDate) <= today()) || b.openingNotes ? "Under Evaluation" : "Submitted";
  const ap = approvalOf(t); if (ap && !ap.stale) return "Approved";
  if (isBidDecision(dec) && ((b.ms||{}).red || items(t.id,"rev").length)) return "In Review";
  if (isBidDecision(dec) && b.kickoffDate) return "In Preparation";
  if (dec) return dec.v;
  return "Under Review";
}
const OPEN_ST = s => !["No-Bid","Lost","Closed","Completed"].includes(s);
const stCls = s => /Won|Signed|Completed|Approved/.test(s) ? "good" : /Lost|No-Bid/.test(s) ? "bad" : /Closed/.test(s) ? "" : /Submitted|Evaluation/.test(s) ? "info" : /Review|Preparation|Bid/.test(s) ? "org" : "warn";
function lastUpdated(t){ let u = t.updatedAt || ""; items2(t.id).forEach(x => { if ((x.updatedAt||"") > u) u = x.updatedAt; }); return u; }
const items2 = tid => list(S.bi).filter(x => x.tender === tid);
function nextActionOf(t){
  const acts = items(t.id,"act").filter(a => a.nextAction && !a.done).map(a => ({text:a.nextAction, due:a.due||""}));
  if (t.nextAction) acts.push({text:t.nextAction, due:t.nextDue||""});
  acts.sort((a,b) => (a.due||"9999").localeCompare(b.due||"9999"));
  return acts[0] || null;
}
function bidTeam(t){ const b = t.bid || {}, tm = b.team || {}; const bm = tm.bm || ((S.cfg.staff||[]).find(isBM)||{}).name || ""; return {bm, senior:tm.senior||"", junior:tm.junior||"", tech:tm.tech||""}; }
function canSeePrice(t){ if (!S.staff) return S.canEdit; if (myLvl() >= 2 || amBM() || amFinance()) return true; const tm = bidTeam(t); return [tm.senior, tm.junior].includes(S.staff.name); }

/* ================= LOOK & FEEL: icons, top bar, palette ================= */
const IC = {
  home:"M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  grid:"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  users:"M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8",
  coins:"M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  clip:"M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12h6M9 16h4",
  chart:"M4 20V10M10 20V4M16 20v-7M22 20H2",
  award:"M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14l-1.5 7 5-3 5 3-1.5-7",
  book:"M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  list:"M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  sign:"M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M8 17c1.5-2 3-2 4 0s2.5 1 4-1",
  wallet:"M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.01",
  folder:"M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  swap:"M7 4v14M7 4L3 8M7 4l4 4M17 20V6M17 20l-4-4M17 20l4-4",
  cog:"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  help:"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  search:"M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  spark:"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  check:"M20 6L9 17l-5-5",
  x:"M18 6L6 18M6 6l12 12",
  up:"M12 19V5M5 12l7-7 7 7",
  doc:"M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6",
  bolt:"M13 2L4 14h7l-1 8 9-12h-7z",
  clock:"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2"};
const icon = (k, sz=18) => `<svg class="ic" width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]||""}"/></svg>`;
const initials = n => short(n).split(/\s+/).filter(Boolean).slice(0,2).map(w => w[0].toUpperCase()).join("") || "?";
function greet(){ const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }

function renderTop(){
  const el = document.getElementById("top"); if (!el) return;
  const who = S.staff || S.emailMatch;
  el.innerHTML = `<button class="search" data-act="palette" aria-label="Search and commands">${icon("search",16)}<span>Search tenders, contracts, pages…</span><kbd>Ctrl K</kbd></button>
    <div class="row" style="gap:8px">${S.ai ? `<button class="btn ai-btn" data-act="ai-open">${icon("spark",16)}Ask Claude</button>` : ""}${who ? `<span class="me" title="${esc(who.name)}"><span class="av">${esc(initials(who.name))}</span><span class="me-t">${esc(short(who.name))}<small>${esc(who.role||"")}</small></span></span>` : ""}<a class="btn sm" href="${esc((window.GC_BOOT||{}).base||"/")}auth/logout.php" title="Sign out">Sign out</a></div>`;
}

/* ---- command palette ---- */
function paletteResults(q){
  q = q.trim().toLowerCase();
  const out = [];
  const acts = [["Log a tender","new-tender-go","clip","tracker"],["Read a tender document with Claude","reader-go","spark","tracker"],["Log a meeting","log-meeting","users","meetings"],["Write the Director's weekly brief","brief-go","spark","kpis"],["Ask Claude about the register","ai-open","spark","dashboard"],["Download the full register","dl-xlsx","swap","import"]];
  acts.forEach(([l,a,i,pg]) => { if (canPage(pg) && (!q || l.toLowerCase().includes(q))) out.push({kind:"Action", label:l, act:a, ic:i}); });
  NAV.forEach(([g, its]) => its.forEach(([k,l]) => { if (canPage(k) && (!q || l.toLowerCase().includes(q) || g.toLowerCase().includes(q))) out.push({kind:"Page", label:k === "dashboard" && isExec() ? "Director dashboard" : l, href:"#"+k, ic:NAVIC[k]||"grid"}); }));
  if (q) {
    list(S.t).filter(visibleTender).filter(t => (t.id+" "+t.institution+" "+t.project+" "+(t.ref||"")).toLowerCase().includes(q)).slice(0,8).forEach(t => out.push({kind:"Tender", label:`${t.id} · ${t.institution}`, sub:t.project, href:"#tender-"+t.id, ic:"doc"}));
    list(S.d).filter(d => (d.id+" "+tLabel(d.tender)).toLowerCase().includes(q)).slice(0,4).forEach(d => out.push({kind:"Contract", label:`${d.id} · ${tLabel(d.tender)}`, href:"#deal-"+d.id, ic:"sign"}));
    if (S.ai) out.push({kind:"Ask", label:`Ask Claude: "${q}"`, act:"ai-ask-q", q, ic:"spark"});
  }
  return out.slice(0, 14);
}
function renderPalette(){
  let el = document.getElementById("pal");
  if (!S.pal) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "pal"; el.className = "overlay"; el.innerHTML = `<div class="pal" role="dialog" aria-label="Search and commands"><div class="pal-in">${icon("search",18)}<input id="pal-q" placeholder="Type to search tenders, pages and actions" autocomplete="off"></div><div id="pal-list" class="pal-list"></div></div>`; document.body.appendChild(el); el.addEventListener("click", e => { if (e.target === el) { S.pal = false; renderPalette(); } }); }
  const q = (document.getElementById("pal-q")||{}).value || "";
  const res = paletteResults(q); S.palRes = res; S.palIdx = Math.min(S.palIdx||0, Math.max(0,res.length-1));
  document.getElementById("pal-list").innerHTML = res.map((r,i) => `<button class="pal-item ${i===S.palIdx?"on":""}" data-act="pal-pick" data-i="${i}">${icon(r.ic,16)}<span><b>${esc(r.label)}</b>${r.sub?`<small>${esc(r.sub)}</small>`:""}</span><em>${esc(r.kind)}</em></button>`).join("") || `<div class="empty">No matches.</div>`;
}
function palPick(i){ const r = (S.palRes||[])[i]; if (!r) return; S.pal = false; renderPalette(); if (r.href) location.hash = r.href.slice(1); else if (r.act === "ai-ask-q") { aiOpen(); aiSend(r.q); } else if (ACT[r.act]) ACT[r.act](document.createElement("button")); }

/* ================= SMART RULES ================= */
function winChance(t){
  const s = scoreOf(t), st = tenderStage(t), ppl = list(S.sh).filter(p => p.institution === t.institution);
  const champ = ppl.some(p => p.stance === "Champion"), ceo = list(S.m).some(m => m.tender === t.id && m.ceoPresent && meetingEval(m).valid);
  const sameCat = list(S.t).filter(x => x.id !== t.id && x.category && x.category === t.category && x.bid && ["Won","Lost","Non-responsive"].includes(x.bid.result));
  const hist = (sameCat.filter(x => x.bid.result === "Won").length + 1) / (sameCat.length + 3);
  if (s.mand) return {p:3, f:["Fails a mandatory check or has a knock-out"]};
  const f = [], parts = [];
  if (s.total != null) { parts.push(0.45 * (s.total - 1) / 4); f.push(`Scorecard ${s.total.toFixed(2)}/5`); } else { parts.push(0.45 * 0.4); f.push("Scorecard not done (assumed average)"); }
  parts.push(0.15 * Math.min(1, st.valid / Math.max(1,S.cfg.minVerified))); f.push(`${st.valid} verified meeting(s)`);
  parts.push(champ ? 0.1 : 0); f.push(champ ? "Champion identified" : "No champion");
  parts.push(ceo ? 0.05 : 0); if (ceo) f.push("Client CEO met");
  parts.push(0.25 * hist); f.push(`Past ${t.category||"similar"} bids: ${sameCat.filter(x=>x.bid.result==="Won").length} won of ${sameCat.length}`);
  return {p:Math.round(Math.max(3, Math.min(90, parts.reduce((a,x)=>a+x,0)*100))), f};
}
function bidHealth(t){
  const b = t.bid || {}, st = bidStatus(t);
  if (!isBidDecision(decisionOf(t)) || b.submittedAt || !OPEN_ST(st) || !t.closeDate) return null;
  const dd = days(today(), t.closeDate), plan = bidPlan(t) || [], od = plan.filter(r => r.state === "Overdue").length, dc = docCheck(t), crit = reviewOpen(t.id).length, ap = approvalOf(t);
  const why = [];
  if (od) why.push(`${od} milestone(s) overdue`); if (dc.rows.length && !dc.all) why.push(`${dc.bad} document(s) not ready`); if (!dc.rows.length) why.push("no mandatory documents checklist"); if (crit) why.push(`${crit} open critical/major issue(s)`); if (!(ap && !ap.stale) && dd <= 3) why.push("not approved yet");
  const lvl = dd < 0 ? "Missed" : (dd <= 2 && !(ap && !ap.stale)) || od >= 2 ? "Critical" : why.length ? "At risk" : "On track";
  const done = plan.filter(r => r.done).length;
  return {lvl, why, progress: plan.length ? done / plan.length : 0, dd};
}
const healthCls = h => h === "On track" ? "good" : h === "At risk" ? "warn" : "bad";
function similarTender(ref, entity, title, exceptId){
  const tok = s => new Set(String(s||"").toLowerCase().replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(w => w.length > 2));
  const a = tok(entity + " " + title);
  let best = null;
  list(S.t).forEach(t => { if (t.id === exceptId) return;
    if (ref && t.ref && String(t.ref).trim().toLowerCase() === String(ref).trim().toLowerCase()) { best = {t, why:"same reference number", s:1}; return; }
    const b = tok(t.institution + " " + t.project); let inter = 0; a.forEach(w => { if (b.has(w)) inter++; });
    const j = inter / Math.max(1, a.size + b.size - inter);
    if (j >= 0.55 && (!best || j > best.s)) best = {t, why:"very similar entity and title", s:j}; });
  return best;
}

/* ---- My work: what the signed-in person must do now ---- */
function myWork(){
  const me_ = S.staff; if (!me_) return [];
  const W = [], L = num(me_.level), R = me_.role, name = me_.name;
  const add = (sev, title, t, detail, tab) => W.push({sev, title, t, detail, tab});
  list(S.t).filter(visibleTender).forEach(t => {
    const st = bidStatus(t), b = t.bid || {}, tm = bidTeam(t), dec = decisionOf(t), sc = screenOf(t), s = scoreOf(t), mine = [tm.bm, tm.senior, tm.junior, tm.tech].includes(name) || t.lead === name;
    const live = t.closeDate && days(today(), t.closeDate) >= 0;
    if (R === "Senior Associate" && st === "Under Review" && live && !sc.done) add("warn","Quick screen",t,"SOP-01: within 24 hours of logging","decide");
    if (R === "Bid Manager" && st === "Under Review" && sc.pass && !dec && s.total != null && !s.mand && !borderline(s.total)) add("warn","Decide Bid / No-Bid",t,`score ${s.total.toFixed(2)} · ${s.band}`,"decide");
    if (L >= 2 && st === "Under Review" && sc.pass && !dec && (borderline(s.total) || s.mand)) add("warn","Director decision needed",t,`score ${s.total==null?"—":s.total.toFixed(2)} · ${s.band}`,"decide");
    if (isBidDecision(dec) && !b.submittedAt) {
      const dc = docCheck(t), bm = arithOf(t,"bm"), sa = arithOf(t,"sa");
      if (R === "Bid Manager" && dc.all && !approval(`docs:${t.id}:red`, isBM)) add("info","Sign off the documents checklist",t,"SOP-05","comply");
      if (R === "Bid Manager" && num(b.price) && (!bm || bm.stale)) add("info","Check the price arithmetic",t,"SOP-07 first check","price");
      if (R === "Senior Associate" && num(b.price) && bm && !bm.stale && (!sa || sa.stale) && bm.name !== name) add("info","Independent arithmetic check",t,"SOP-07 second check","price");
      if (R === "Legal Reviewer" && (b.ms||{}).red && !approval("legal:"+t.id, isLegal)) add("info","Legal / contracts review",t,"SOP-09","review");
      const ap = approvalOf(t); if (L >= 2 && (!ap || ap.stale) && approvalPrereqs(t).every(p => p[1])) add("warn","Approve the bid",t,`price KES ${fmt(b.price)}`,"review");
      if (mine) { const h = bidHealth(t); if (h && h.lvl !== "On track") add(h.lvl === "At risk" ? "warn" : "bad", `Bid ${h.lvl.toLowerCase()}`, t, h.why.join(", ") || `${h.dd} days left`, "plan"); }
    }
    if (b.result === "Won") {
      const h = b.handover || {}, allH = HANDOVER.every(([k]) => h[k]);
      if (R === "Technical Lead" && allH && h.meetingDate && !handoverAck(t)) add("warn","Acknowledge the Handover Pack",t,"SOP-12","close");
      if (R === "Technical Lead" && handoverAck(t) && !completion(t) && (tm.tech === name || !tm.tech)) add("info","Confirm completion when done",t,"SOP-13","close");
      const c = b.completion || {}; if (R === "Senior Associate" && c.certDate && c.recDate && !approval("letters:"+t.id, isSA)) add("info","Check the completion letters",t,"SOP-13","close");
    }
    const na = nextActionOf(t); if (mine && na && na.due && na.due <= today() && OPEN_ST(st)) add(na.due < today() ? "bad" : "warn", "Next action due", t, `${na.text} · ${fd(na.due)}`, "overview");
  });
  list(S.m).forEach(m => { const e = meetingEval(m); if (m.staff !== name && e.review.v === "Pending" && e.verdict === "VERIFIED" && (L >= 1 || R === "Bid Manager")) add("info","Review a meeting",S.t[m.tender],`${m.ref||m.id} by ${short(m.staff)}`,"meetings"); if (m.staff === name && e.flags.includes("MINUTES TOO SHORT") && e.verdict === "VERIFIED") add("warn","Finish your meeting minutes",S.t[m.tender],`${m.ref||m.id} on ${fd(m.date)}`,"meetings"); if (L >= 2 && e.flags.includes("QUIET PERIOD")) add("bad","Quiet-period meeting to review",S.t[m.tender],`${m.ref||m.id}`,"meetings"); });
  list(S.fee).forEach(f => { if (f.staff === name) return; const e = feeEval(f); const m = e.status.match(/^Pending L(\d)/); if (m && L >= +m[1]) add("info",`Approve fee (level ${m[1]})`,S.t[f.tender],`${f.ref||f.id} · KES ${fmt(f.amount)}`,null); if (e.status === "Pending Finance check" && R === "Finance") add("info","Finance check on a fee",S.t[f.tender],`${f.ref||f.id} · KES ${fmt(f.amount)}`,null); });
  list(S.po).forEach(p => { const s = poState(p), parts = p.type === "Bidding" ? [p.participant] : ((S.d[p.deal]||{}).splits||[]).map(x => x && x.name).concat([p.participant]); if (parts.includes(name)) return; if (s.status === "Proposed" && !s.dir && L >= 2) add("warn","Approve a commission payout",null,`${p.deal} · ${short(p.participant)} · KES ${fmt(p.gross)}`,null); if (s.status === "Proposed" && s.dir && !s.md && L >= 3) add("warn","MD/CEO payout approval",null,`${p.deal} · ${short(p.participant)}`,null); if (s.status === "Approved" && R === "Finance") add("info","Pay an approved payout",null,`${p.deal} · ${short(p.participant)} · KES ${fmt(p.gross)}`,null); });
  list(S.d).forEach(d => { const parts = (d.splits||[]).map(x => x && x.name); if (parts.includes(name)) return; const c = dealCalc(d); if (L >= 2 && !c.dir && c.gates.slice(0,4).every(g => g.ok)) add("info","Gate 5: Director approval",S.t[d.tender],d.id,null); if (L >= 3 && c.dir && !c.md) add("info","Gate 5: MD/CEO approval",S.t[d.tender],d.id,null); });
  const order = {bad:0,warn:1,info:2};
  return W.sort((a,b) => order[a.sev] - order[b.sev]);
}
function workHref(w){ if (w.tab === "meetings") return "#meetings"; if (w.t) return "#tender-" + w.t.id; if (/payout/i.test(w.title)) return "#commission"; if (/fee/i.test(w.title)) return "#fees"; return "#dashboard"; }

/* ================= CLAUDE (sample) ================= */
const PDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFW_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const MAMMOTH_URL = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js";
function loadScript(src, globalName){ if (window[globalName]) return Promise.resolve(window[globalName]); return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = () => res(window[globalName]); s.onerror = () => rej(new Error("A document reader did not load. Check your connection and try again.")); document.head.appendChild(s); }); }
async function fileText(file, progress){
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    await loadScript(PDFW_URL, "pdfjsWorker"); const lib = await loadScript(PDF_URL, "pdfjsLib");
    try { lib.GlobalWorkerOptions.workerSrc = PDFW_URL; } catch(e) {}
    const doc = await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()), isEvalSupported:false, disableFontFace:true}).promise;
    let out = "";
    for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); out += tc.items.map(x => x.str).join(" ") + "\n"; progress(`Reading page ${i} of ${doc.numPages}…`); if (out.length > 400000) break; }
    return {text:out, pages:doc.numPages};
  }
  if (name.endsWith(".docx")) { const m = await loadScript(MAMMOTH_URL, "mammoth"); const r = await m.extractRawText({arrayBuffer:await file.arrayBuffer()}); return {text:r.value}; }
  return {text:await file.text()};
}
function aiErr(e){
  const c = e && e.code;
  return {not_granted:"AI features are switched off. A system administrator can enable them under Policy & settings.", sampling_disabled:"Claude is not available for this account.", rate_limited:"Claude is busy or your usage limit has been reached. Try again later.", prompt_too_large:"That is too much text for one request. Paste the key sections (invitation, instructions, evaluation criteria) instead.", invalid_json:"Claude's answer could not be read. Try again.", refused:"Claude declined this request.", session_expired:"Sign in again to use Claude.", empty_completion:"Claude did not return an answer. Try again with less text."}[c] || (c === "cancelled" ? "" : "Claude could not answer just now. Try again.");
}
function md(text){
  const lines = esc(text).split(/\n/); let html = "", inList = false, ol = false;
  const inline = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\b(T-\d{3})\b/g, '<a href="#tender-$1">$1</a>').replace(/\b(D-\d{3})\b/g, '<a href="#deal-$1">$1</a>');
  for (const ln of lines) {
    const b = ln.match(/^\s*[-*•]\s+(.*)/), n = ln.match(/^\s*\d+[.)]\s+(.*)/), h = ln.match(/^\s*#{1,4}\s+(.*)/);
    if (b || n) { const want = !!n; if (!inList || ol !== want) { if (inList) html += ol ? "</ol>" : "</ul>"; html += want ? "<ol>" : "<ul>"; inList = true; ol = want; } html += `<li>${inline((b||n)[1])}</li>`; continue; }
    if (inList) { html += ol ? "</ol>" : "</ul>"; inList = false; }
    if (h) html += `<p class="mdh">${inline(h[1])}</p>`; else if (ln.trim()) html += `<p>${inline(ln)}</p>`;
  }
  if (inList) html += ol ? "</ol>" : "</ul>";
  return html;
}
const COMPANY = "Green Com Enterprise Solutions Limited is a Kenyan ICT company that bids for public and private tenders for ERP and business application implementation, system development, software licensing (including Microsoft) and support.";
function tenderFacts(t){
  const b = t.bid || {}, s = scoreOf(t), st = tenderStage(t);
  return [`Tender ${t.id}${t.ref?" ("+t.ref+")":""}: ${t.institution} — ${t.project}`, `Type ${t.ttype||"?"}, category ${t.category||"?"}, estimated value KES ${fmt(t.budget)}`, `Issue ${t.issueDate||"?"}, clarification deadline ${t.clarDeadline||"?"}, closing ${t.closeDate||"?"}`, `Tracker status ${bidStatus(t)}; scorecard ${s.total==null?"not done":s.total.toFixed(2)+"/5"}; ${st.valid} verified client meetings`, t.aiBrief ? `Summary: ${t.aiBrief}` : "", (t.aiRisks||[]).length ? `Risks: ${(t.aiRisks||[]).join("; ")}` : "", b.price ? `Our bid price KES ${fmt(b.price)} ex-VAT` : ""].filter(Boolean).join("\n");
}
function contextExperience(){ const rows = list(S.t).filter(t => t.bid && t.bid.result === "Won").map(t => `${t.institution}: ${t.project}`).concat(list(S.exp).map(x => `${x.client}: ${x.project}`)); return rows.length ? rows.slice(0,25).join("\n") : "None recorded in the system yet."; }

/* ---- tender reader ---- */
async function readTender(){
  const R = S.reader; if (!S.ai || R.busy) return;
  const setStatus = msg => { R.status = msg; const el = document.getElementById("rd-status"); if (el) el.textContent = msg; };
  R.busy = true; R.error = ""; R.result = null; render();
  try {
    let text = (document.getElementById("rd-text")||{}).value || "";
    const fi = document.getElementById("rd-file");
    if (fi && fi.files && fi.files[0]) { R.fileName = fi.files[0].name; setStatus("Extracting text…"); const r = await fileText(fi.files[0], setStatus); text = r.text; R.pages = r.pages || null; }
    text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 300) throw {code:"local", message: R.fileName && R.fileName.toLowerCase().endsWith(".pdf") ? "This PDF has almost no selectable text (it is probably scanned). Paste the key sections instead." : "Add a tender document or paste at least a few paragraphs."};
    R.truncated = text.length > 170000; text = text.slice(0, 170000);
    setStatus(`Claude is reading ${R.pages ? R.pages + " pages" : Math.round(text.length/1000) + "k characters"}… this can take a minute.`);
    R.ctl = new AbortController();
    const prompt = `${COMPANY}\nYou are its bid analyst. Read the tender document below and extract facts for the Tender Register. Use only what the document states; use null when it is absent. Dates as YYYY-MM-DD; times as YYYY-MM-DDTHH:MM in 24-hour East Africa Time. Money as plain numbers in KES.\nReply with only one JSON object of this shape:\n{"ref":string|null,"ttype":"RFP"|"RFQ"|"EOI"|"Restricted tender"|"Direct procurement"|null,"entity":string|null,"title":string|null,"category":${JSON.stringify(CATEGORIES)} member or null,"estimatedValueKES":number|null,"issueDate":string|null,"clarDeadline":string|null,"preBid":string|null,"siteVisit":string|null,"closing":string|null,"bidValidityDays":number|null,"tenderSecurityKES":number|null,"techPassMark":number|null,"summary":"3-5 plain sentences: scope, modules, users, sites, timeline, evaluation method","mandatoryDocuments":[string],"requirements":[{"type":"Mandatory requirement"|"Evaluation criterion"|"Instruction","text":string,"clause":string|null}],"risks":[string],"unclear":[{"clause":string|null,"question":string}]}\nRules: list every mandatory document (max 25); the 40 most important requirements and evaluation criteria, each under 200 characters, quoting clause numbers; up to 8 risks for us (knock-out items, tight timelines, unusual liabilities, OEM authorisations); up to 10 short, neutral clarification questions about genuinely unclear or conflicting points that do not reveal our strategy or price.\n\nTENDER DOCUMENT:\n<<<\n${text}\n>>>`;
    const out = await S.ai.json(prompt, {signal:R.ctl.signal, modelTier:"default"});
    if (!out || typeof out !== "object") throw {code:"invalid_json"};
    R.result = out; R.status = "";
  } catch(e) { R.error = e && e.code === "local" ? e.message : aiErr(e); R.status = ""; }
  R.busy = false; render();
}
function readerFields(r){
  const iso = v => v && /^\d{4}-\d\d-\d\d/.test(String(v)) ? String(v) : "";
  return {ref:r.ref||"", ttype:TTYPES.includes(r.ttype)?r.ttype:"", institution:r.entity||"", project:r.title||"", category:CATEGORIES.includes(r.category)?r.category:"", budget:num(r.estimatedValueKES)||"", issueDate:iso(r.issueDate).slice(0,10), clarDeadline:iso(r.clarDeadline).slice(0,10), preBidDate:iso(r.preBid).slice(0,16), siteVisitDate:iso(r.siteVisit).slice(0,16), closeDate:iso(r.closing).slice(0,16)};
}
async function applyReader(targetId){
  const R = S.reader, r = R.result; if (!r) return;
  const f = readerFields(r); let tid = targetId, t = tid ? S.t[tid] : null;
  S.busy = true;
  try {
    const patch = {aiBrief:String(r.summary||"").slice(0,2000), aiRisks:(r.risks||[]).slice(0,8).map(String), aiUnclear:(r.unclear||[]).slice(0,10).map(q => ({clause:String(q.clause||""), question:String(q.question||"")})), aiReadAt:nowIso(), aiSource:R.fileName||"pasted text"};
    Object.entries(f).forEach(([k,v]) => { if (has(v) && (!t || !has(t[k]))) patch[k] = v; });
    const bid = {}; if (has(r.bidValidityDays) && !(t && t.bid && t.bid.validityDays)) bid.validityDays = num(r.bidValidityDays); if (has(r.tenderSecurityKES) && num(r.tenderSecurityKES) && !(t && t.bid && t.bid.securityAmount)) { bid.securityAmount = num(r.tenderSecurityKES); bid.securityRequired = true; }
    if (Object.keys(bid).length) patch.bid = bid;
    if (has(r.techPassMark) && !(t && t.sc && has(t.sc.passMark))) patch.sc = {passMark:num(r.techPassMark)};
    if (!t) { tid = nextId("T-","t",3); await save("tenders", tid, {...patch, code:tid, logged:today(), source:"", lead:""}, true); }
    else await save("tenders", tid, patch);
    const have = new Set(items(tid,"req").map(x => String(x.text||"").toLowerCase().slice(0,60)));
    let nReq = 0, nDoc = 0;
    for (const q of (r.requirements||[]).slice(0,40)) { const txt = String(q.text||"").slice(0,300); if (!txt || have.has(txt.toLowerCase().slice(0,60))) continue; if (await save("biditems", "B-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), {kind:"req", tender:tid, type:["Mandatory requirement","Evaluation criterion","Instruction"].includes(q.type)?q.type:"Mandatory requirement", text:txt, clause:String(q.clause||""), status:"Open", createdAt:nowIso(), createdBy:S.uid||"", ai:true}, true)) nReq++; }
    const haveD = new Set(items(tid,"doc").map(x => String(x.name||"").toLowerCase()));
    for (const dn of (r.mandatoryDocuments||[]).slice(0,25)) { const name = String(dn).slice(0,200); if (!name || haveD.has(name.toLowerCase())) continue; const cd = matchCompanyDoc(name); if (await save("biditems", "B-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), {kind:"doc", tender:tid, name, companyDoc:cd?cd.id:"", status:cd?"Collected":"Missing", signed:false, createdAt:nowIso(), createdBy:S.uid||"", ai:true}, true)) nDoc++; }
    toast(`Applied to ${tid}: register filled, ${nReq} requirements and ${nDoc} documents added`);
    S.reader = {open:false}; S.from = "tracker"; S.tab.tender = "overview"; S.busy = false; location.hash = "tender-" + tid; render();
  } catch(e) { S.busy = false; toast("Could not apply: " + (e.message||"")); render(); }
}
function matchCompanyDoc(name){
  const n = name.toLowerCase();
  const keys = [["tax compliance","Tax compliance"],["cr12","CR12"],["cr 12","CR12"],["permit","business permit"],["pin","KRA PIN"],["agpo","AGPO"],["audited","Audited accounts"],["iso","ISO"],["cmmi","CMMI"],["incorporation","incorporation"],["power of attorney","Power of attorney"],["manufacturer","OEM"],["oem","OEM"],["authori","OEM"],["ict authority","ICT Authority"]];
  for (const [k, d] of keys) if (n.includes(k)) { const hit = list(S.docs).find(x => x.name.toLowerCase().includes(d.toLowerCase())); if (hit) return hit; }
  return null;
}
function readerCard(tid){
  const R = S.reader || {}, t = tid ? S.t[tid] : null;
  if (!S.ai) return `<div class="card"><h2>${icon("spark")} Read a tender with Claude</h2><p class="muted">AI features are switched off. A system administrator can enable them under Policy &amp; settings.</p></div>`;
  let body = "";
  if (R.result) { const r = R.result, f = readerFields(r), dup = !tid ? similarTender(f.ref, f.institution, f.project) : null;
    body = `<div class="ai-result"><div class="row" style="justify-content:space-between"><h3>${icon("check")} Claude read ${esc(R.fileName||"the text")}${R.pages?` (${R.pages} pages)`:""}</h3>${R.truncated?pill("Long document: only the first part was read","warn"):""}</div>
      ${dup ? `<div class="banner warn" style="margin:8px 0">Possible duplicate: <a href="#tender-${esc(dup.t.id)}">${esc(dup.t.id)} ${esc(dup.t.institution)}</a> has the ${esc(dup.why)}. <button class="btn sm" data-act="reader-apply" data-id="${esc(dup.t.id)}">Apply to ${esc(dup.t.id)} instead</button></div>` : ""}
      <p class="small">${esc(r.summary||"")}</p>
      <div class="tbl" style="margin:10px 0"><table><tbody>${[["Reference",f.ref],["Type",f.ttype],["Entity",f.institution],["Title",f.project],["Category",f.category],["Estimated value",f.budget?"KES "+fmt(f.budget):""],["Issue date",fd(f.issueDate)],["Clarification deadline",fd(f.clarDeadline)],["Pre-bid / site visit",[f.preBidDate,f.siteVisitDate].filter(Boolean).map(x=>fd(x)+" "+ftime(x)).join(" · ")],["Closing",f.closeDate?fd(f.closeDate)+" "+ftime(f.closeDate):""],["Bid validity",r.bidValidityDays?r.bidValidityDays+" days":""],["Tender security",r.tenderSecurityKES?"KES "+fmt(r.tenderSecurityKES):""],["Technical pass mark",has(r.techPassMark)?r.techPassMark+"%":""]].map(([k,v]) => `<tr><td class="muted small" style="width:200px">${esc(k)}</td><td>${v?esc(v):`<span class="muted">not found</span>`}${t && v && has(t[{Reference:"ref",Entity:"institution",Title:"project"}[k]]) ? ` <span class="muted small">(kept existing)</span>` : ""}</td></tr>`).join("")}</tbody></table></div>
      <div class="grid g2"><div><b class="small">${(r.mandatoryDocuments||[]).length} mandatory documents</b><ul class="small tight">${(r.mandatoryDocuments||[]).slice(0,8).map(x=>`<li>${esc(x)}</li>`).join("")}${(r.mandatoryDocuments||[]).length>8?`<li class="muted">and ${(r.mandatoryDocuments||[]).length-8} more</li>`:""}</ul></div>
      <div><b class="small">${(r.requirements||[]).length} requirements · ${(r.risks||[]).length} risks</b><ul class="small tight">${(r.risks||[]).slice(0,6).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div></div>
      <div class="row" style="margin-top:12px"><button class="btn pri" data-act="reader-apply" data-id="${esc(tid||"")}">${icon("check",16)}${tid?"Apply to this tender":"Create the tender"}</button><button class="btn" data-act="reader-reset">Read another</button><span class="small muted">Empty fields are filled; existing entries are kept. Check every date against the document.</span></div></div>`; }
  else body = `<p class="small muted" style="margin-top:0">Upload the tender document (PDF or Word) or paste its text. Claude extracts the register fields, every mandatory document, the key requirements and evaluation criteria, the risks and clarification points. Nothing is saved until you apply it.</p>
      <div class="grid g2"><div class="fld"><label for="rd-file">Tender document (.pdf, .docx, .txt)</label><input id="rd-file" type="file" accept=".pdf,.docx,.txt"${R.busy?" disabled":""}></div><div class="fld"><label for="rd-text">Or paste the text</label><textarea id="rd-text" placeholder="Paste the invitation, instructions to tenderers and evaluation criteria"${R.busy?" disabled":""}></textarea></div></div>
      <div class="row" style="margin-top:10px">${R.busy?`<button class="btn" data-act="reader-stop">Stop</button><span class="small muted ai-wait" id="rd-status">${esc(R.status||"Working…")}</span>`:`<button class="btn pri" data-act="reader-run">${icon("spark",16)}Read with Claude</button>${tid?"":`<button class="btn" data-act="reader-close">Close</button>`}`}</div>${R.error?`<div class="banner warn" style="margin-top:10px">${esc(R.error)}</div>`:""}`;
  return `<div class="card ai-card"><h2>${icon("spark")} Read ${tid?"this tender's document":"a tender document"} with Claude</h2>${body}</div>`;
}

/* ---- scorecard advisor ---- */
async function adviseScore(tid){
  const t = S.t[tid]; if (!S.ai || !t) return;
  const A = S.aiSc[tid] = {busy:true}; render();
  try {
    A.ctl = new AbortController();
    const docs = list(S.docs).map(d => `${d.name}: expires ${d.expiry||"no expiry"}`).join("\n") || "No company documents filed.";
    const reqs = items(tid,"req").slice(0,40).map(x => `- [${x.type}] ${x.text}`).join("\n") || "No requirements captured.";
    const ppl = list(S.sh).filter(p => p.institution === t.institution).map(p => `${p.name} (${p.role}): ${p.stance}`).join("; ") || "none mapped";
    const hist = (() => { const done = list(S.t).filter(x => x.bid && ["Won","Lost","Non-responsive"].includes(x.bid.result)); return done.length ? `${done.filter(x=>x.bid.result==="Won").length} won of ${done.length} decided bids` : "no bid results recorded yet"; })();
    const W = S.cfg.scWeights;
    const prompt = `${COMPANY}\nYou advise the Bid Manager on the Bid/No-Bid scorecard (Appendix B of our SOPs). Be candid and specific; where information is missing, say so and score conservatively.\n\nTENDER\n${tenderFacts(t)}\n\nREQUIREMENTS\n${reqs}\n\nOUR COMPANY DOCUMENTS\n${docs}\n\nOUR COMPLETED / WON PROJECTS\n${contextExperience()}\n\nCLIENT RELATIONSHIP\nStakeholders: ${ppl}. Verified meetings: ${tenderStage(t).valid}. Our history: ${hist}.\n\nScore each criterion 1 (poor) to 5 (excellent). Weights: ${SC_CRIT.map(c => c.l+" "+W[c.k]+"%").join(", ")}.\nReply with only JSON: {"p1Elig":"Yes"|"No","p1Tech":"Yes"|"No","knockouts":[string],"scores":{${SC_CRIT.map(c => `"${c.k}":{"score":1-5,"why":"one sentence"}`).join(",")}},"recommendation":"Bid"|"Bid with conditions"|"No-Bid","conditions":string|null,"reasons":"2-3 sentences","missing":[string]}`;
    const out = await S.ai.json(prompt, {signal:A.ctl.signal});
    S.aiSc[tid] = {result:out};
  } catch(e) { S.aiSc[tid] = {error:aiErr(e)}; }
  render();
}
function adviceCard(t){
  const A = S.aiSc[t.id] || {};
  if (!S.ai) return "";
  if (A.busy) return `<div class="ai-box"><span class="ai-wait">${icon("spark",16)} Claude is assessing this tender against the scorecard…</span> <button class="btn sm" data-act="ai-stop-sc" data-id="${esc(t.id)}">Stop</button></div>`;
  if (A.error) return `<div class="banner warn">${esc(A.error)} <button class="btn sm" data-act="advise" data-id="${esc(t.id)}">Try again</button></div>`;
  if (!A.result) return `<div class="ai-box">${icon("spark",16)} <span class="small">Let Claude suggest Part 1 answers, knock-outs and Part 3 scores from the tender, our documents, experience and relationship.</span> <button class="btn sm ai-btn" data-act="advise" data-id="${esc(t.id)}">Suggest scores</button></div>`;
  const r = A.result, sc = r.scores || {};
  let tot = 0, w = 0; SC_CRIT.forEach(c => { const v = num(sc[c.k] && sc[c.k].score); w += num(S.cfg.scWeights[c.k]); tot += v * num(S.cfg.scWeights[c.k]); });
  return `<div class="ai-box col"><div class="row" style="justify-content:space-between"><b>${icon("spark",16)} Claude suggests: ${esc(r.recommendation||"")} ${w?`(${(tot/w).toFixed(2)}/5)`:""}</b><span class="row"><button class="btn sm pri" data-act="use-advice" data-id="${esc(t.id)}">Fill the scorecard with these</button><button class="btn sm" data-act="advise" data-id="${esc(t.id)}">Ask again</button></span></div>
    <p class="small" style="margin:6px 0">${esc(r.reasons||"")}${r.conditions?` <b>Conditions:</b> ${esc(r.conditions)}`:""}</p>
    <div class="tbl"><table><tbody>${SC_CRIT.map(c => `<tr><td class="small" style="width:40%">${esc(c.l)}</td><td class="num"><b>${esc(sc[c.k]&&sc[c.k].score||"—")}</b></td><td class="small muted">${esc(sc[c.k]&&sc[c.k].why||"")}</td></tr>`).join("")}</tbody></table></div>
    ${(r.knockouts||[]).length?`<p class="small" style="margin:6px 0"><b>Possible knock-outs:</b> ${esc(r.knockouts.join("; "))}</p>`:""}${(r.missing||[]).length?`<p class="small muted" style="margin:0">Missing information: ${esc(r.missing.join("; "))}</p>`:""}
    <p class="small muted" style="margin:6px 0 0">Suggestions only. The Senior Associate drafts and the Bid Manager decides, as SOP-02 requires.</p></div>`;
}

/* ---- clarification drafter ---- */
async function draftClar(tid){
  const t = S.t[tid]; if (!S.ai || !t) return;
  const A = S.aiClar[tid] = {busy:true}; render();
  try {
    A.ctl = new AbortController();
    const reqs = items(tid,"req").slice(0,40).map(x => `- ${x.clause?"["+x.clause+"] ":""}${x.text}`).join("\n");
    const asked = items(tid,"clar").map(x => "- " + x.question).join("\n") || "none";
    const seeds = (t.aiUnclear||[]).map(q => `- ${q.clause?"["+q.clause+"] ":""}${q.question}`).join("\n");
    const prompt = `${COMPANY}\nDraft written clarification questions for this ICT tender (SOP-04). Check functional requirements, integrations, data migration, user numbers, hosting and existing infrastructure, and unclear evaluation criteria. Keep each question short, neutral and linked to a clause. NEVER reveal our strategy, pricing or solution. Do not repeat questions already sent.\n\nTENDER\n${tenderFacts(t)}\n\nREQUIREMENTS\n${reqs||"none captured"}\n\nPOINTS ALREADY NOTED AS UNCLEAR\n${seeds||"none"}\n\nALREADY ASKED\n${asked}\n\nReply with only a JSON array of up to 10 objects: [{"clause":string|null,"question":string,"why":"why it matters to our bid, one short sentence"}]`;
    const out = await S.ai.json(prompt, {signal:A.ctl.signal});
    S.aiClar[tid] = {result:Array.isArray(out) ? out : []};
  } catch(e) { S.aiClar[tid] = {error:aiErr(e)}; }
  render();
}
function clarCard(t){
  if (!S.ai) return "";
  const A = S.aiClar[t.id] || {};
  if (A.busy) return `<div class="ai-box"><span class="ai-wait">${icon("spark",16)} Claude is drafting clarification questions…</span></div>`;
  if (A.error) return `<div class="banner warn">${esc(A.error)}</div>`;
  if (!A.result) return `<div class="ai-box">${icon("spark",16)} <span class="small">Claude can draft neutral clarification questions from the requirements and the points it found unclear.</span> <button class="btn sm ai-btn" data-act="draft-clar" data-id="${esc(t.id)}">Draft questions</button></div>`;
  return `<div class="ai-box col"><b>${icon("spark",16)} Draft questions: tick the ones to add to the Clarification Log</b><div class="checks" style="margin-top:8px">${A.result.map((q,i) => `<label class="fld chk flat" style="align-items:flex-start"><input type="checkbox" class="clar-pick" data-i="${i}" checked><span class="small"><b>${esc(q.clause||"General")}:</b> ${esc(q.question)}<br><span class="muted">${esc(q.why||"")}</span></span></label>`).join("")}</div><div class="row" style="margin-top:10px"><button class="btn sm pri" data-act="add-clar" data-id="${esc(t.id)}">Add ticked questions</button><button class="btn sm" data-act="draft-clar" data-id="${esc(t.id)}">Draft again</button></div></div>`;
}

/* ---- requirement answer drafter ---- */
async function draftAnswer(itemId){
  const x = S.bi[itemId]; if (!S.ai || !x) return; const t = S.t[x.tender];
  const A = S.aiDraft[itemId] = {busy:true, text:""}; render();
  try {
    A.ctl = new AbortController();
    const lib = list(S.lib).slice(0,8).map(l => `### ${l.title} (${l.category})\n${String(l.text||"").slice(0,900)}`).join("\n\n") || "No library content yet.";
    const prompt = `${COMPANY}\nDraft our technical proposal answer to ONE tender requirement, using our five-part answer (SOP-06): 1) what the client asked for, 2) what we will do, 3) how we will do it, 4) who will do it, 5) proof that it works. Use the evaluation wording in the first line. Back claims only with the evidence given below; where evidence is missing, write [add evidence: …] placeholders instead of inventing facts, names, numbers or clients. Plain, confident English, under 300 words.\n\nTENDER\n${tenderFacts(t)}\n\nREQUIREMENT ${x.clause?"("+x.clause+")":""}\n${x.text}\n\nOUR COMPLETED PROJECTS\n${contextExperience()}\n\nAPPROVED CONTENT LIBRARY\n${lib}`;
    await S.ai(prompt, {signal:A.ctl.signal, cache:false, onText:({text}) => { A.text = text; const el = document.getElementById("draft-"+itemId); if (el) el.innerHTML = md(text); }});
    A.busy = false;
  } catch(e) { A.busy = false; A.error = aiErr(e); }
  render();
}

/* ---- weekly brief ---- */
async function writeBrief(){
  if (!S.ai || S.brief.busy) return;
  S.brief = {busy:true, text:""}; render();
  try {
    S.brief.ctl = new AbortController();
    const prompt = `${COMPANY}\nWrite the Bid Manager's weekly tracker summary for the Director (SOP-15 step 7). Lead with what needs the Director's decision or help, then closing dates in the next 14 days, results received, bids at risk and overdue actions, then a one-line pipeline position. Use short headed sections and bullets, tender IDs (T-###), KES amounts and dates. Only use the data below; do not invent anything. Under 350 words.\n\n${snapshot()}`;
    await S.ai(prompt, {signal:S.brief.ctl.signal, cache:false, onText:({text}) => { S.brief.text = text; const el = document.getElementById("brief-out"); if (el) el.innerHTML = md(text); }});
    S.brief.busy = false;
  } catch(e) { S.brief.busy = false; S.brief.error = aiErr(e); }
  render();
}

/* ---- minutes check ---- */
async function checkMinutes(){
  const ta = document.getElementById("f-minutes"); if (!S.ai || !ta) return;
  const ceo = (document.getElementById("f-ceoNotes")||{}).value || "", dec = (document.getElementById("f-decisions")||{}).value || "", nxt = (document.getElementById("f-nextStep")||{}).value || "";
  S.minCheck = {busy:true}; const out = document.getElementById("min-check"); if (out) out.innerHTML = `<span class="ai-wait small">${icon("spark",14)} Checking…</span>`;
  try {
    const r = await S.ai.json(`Review these client meeting minutes from a Kenyan ICT sales team. A good record states who attended, what the client needs, the client CEO's position if present, decisions, commitments with owners and dates, and the next step. Reply with only JSON: {"verdict":"Good"|"Needs work","missing":[string],"suggestion":"one improved sentence they could add"}\n\nMINUTES: ${ta.value}\nCEO NOTES: ${ceo}\nDECISIONS: ${dec}\nNEXT STEP: ${nxt}`, {modelTier:"quick"});
    S.minCheck = {result:r};
    if (out) out.innerHTML = `<div class="ai-box col small">${pill(r.verdict||"", r.verdict==="Good"?"good":"warn")} ${(r.missing||[]).length?`Missing: ${esc(r.missing.join("; "))}.`:""} ${r.suggestion?`<br><span class="muted">Try: ${esc(r.suggestion)}</span>`:""}</div>`;
  } catch(e) { if (out) out.innerHTML = `<span class="small" style="color:var(--bad)">${esc(aiErr(e))}</span>`; }
}

/* ---- ask Claude about the register ---- */
function snapshot(){
  const exec = isExec(), seePrice = exec || amBM();
  const T = list(S.t).filter(visibleTender).map(t => ({t, s:bidStatus(t)}));
  const open = T.filter(x => OPEN_ST(x.s) && (x.s !== "Under Review" || (x.t.closeDate && days(today(), x.t.closeDate) >= 0)));
  const line = ({t,s}) => { const na = nextActionOf(t), h = bidHealth(t), sc = scoreOf(t).total; return `${t.id} | ${t.institution} | ${t.project.slice(0,60)} | KES ${kes(t.budget)} | ${s}${h?" ("+h.lvl+")":""} | closes ${t.closeDate?dOnly(t.closeDate):"?"} | BM ${short(bidTeam(t).bm)||"?"} | score ${sc==null?"-":sc.toFixed(2)} | next: ${na?na.text+" "+(na.due||""):"-"}`; };
  const att = (exec ? attention() : myWork().map(w => [w.sev, w.title, w.t, w.detail])).slice(0,25).map(a => `- ${a[1]}: ${a[2]?a[2].id+" "+a[2].institution+" · ":""}${a[3]}`).join("\n");
  const deals = exec ? (list(S.d).map(d => { const c = dealCalc(d); return `${d.id} ${tLabel(d.tender)}: value KES ${kes(d.value)}, cash collected ${pct(c.cash)}, commission ${c.eligible?"eligible":"on hold"}`; }).join("\n") || "none") : "Not available at this user's level.";
  const k = seePrice ? bidKpis(qOf(today())).map(([l,v]) => `${l}: ${v}`).join("; ") : "Not available at this user's level.";
  const counts = {}; T.forEach(x => counts[x.s] = (counts[x.s]||0)+1);
  const closedRecent = T.filter(x => x.t.bid && x.t.bid.result).map(({t}) => `${t.id} ${t.institution}: ${t.bid.result}${t.bid.lostReason?" ("+t.bid.lostReason+")":""} ${t.bid.letterDate||""}`).slice(0,20).join("\n") || "none";
  const meet = list(S.m).filter(m => (seeAllMeetings() || (S.staff && m.staff === S.staff.name)) && m.date >= addDays(today(), -30)).map(m => { const e = meetingEval(m); return `${m.ref||m.id} ${m.date} ${m.tender} ${short(m.staff)}: ${e.verdict}${e.valid?", counts":""}`; }).slice(0,30).join("\n") || "none";
  return `TODAY: ${today()}. Viewer: ${S.staff ? S.staff.name + " (" + (S.staff.role||"") + ")" : "unlinked user"}.\nSTATUS COUNTS (${T.length} tenders this user can see): ${Object.entries(counts).map(([k,v]) => k+" "+v).join(", ")}\n\nOPEN TENDERS (id | entity | title | value | status | closing | bid manager | score | win estimate | next action):\n${open.map(line).join("\n") || "none"}\n\nRESULTS:\n${closedRecent}\n\nNEEDS ATTENTION:\n${att || "nothing"}\n\nCONTRACTS:\n${deals}\n\nMEETINGS LAST 30 DAYS:\n${meet}\n\nTHIS QUARTER'S BID KPIs: ${k}`.slice(0, 120000);
}
function aiOpen(){ S.aiOpen = true; renderAi(); setTimeout(() => { const i = document.getElementById("ai-in"); if (i) i.focus(); }, 30); }
async function aiSend(q){
  q = (q || "").trim(); if (!q || !S.ai || S.chatBusy) return;
  S.chat.push({role:"user", content:q}); S.chat.push({role:"assistant", content:"", pending:true}); S.chatBusy = true; renderAi();
  const cur = S.chat.at(-1);
  try {
    S.chatCtl = new AbortController();
    const rules = `${COMPANY}\nYou are the assistant inside Green Com's Marketing & Bids Control Centre. Answer questions about the register below: tenders, bids, deadlines, meetings, contracts and commission. Be brief and specific: lead with the answer, then bullets. Cite tender IDs (T-###) and contract IDs (D-###). Use only the data given; if the answer is not in it, say what is missing. Never invent numbers. Never reveal how commission is calculated, commission rates, margins or other people's commission, and answer only from what this user may see. Follow Green Com's anti-corruption rules: never suggest contacting evaluators or giving benefits to public officers.\n\nREGISTER DATA\n${snapshot()}`;
    const turns = [{role:"user", content:rules}, ...S.chat.filter(m => !m.pending).slice(-10).map(m => ({role:m.role, content:m.content}))];
    if (turns.at(-1).role !== "user") turns.push({role:"user", content:q});
    const r = await S.ai(turns, {signal:S.chatCtl.signal, cache:false, onText:({text}) => { cur.content = text; const el = document.getElementById("ai-last"); if (el) el.innerHTML = md(text); }});
    cur.content = r.text; delete cur.pending;
  } catch(e) { cur.content = (e && e.text) || ""; cur.err = aiErr(e); delete cur.pending; if (!cur.content && !cur.err) S.chat.pop(); }
  S.chatBusy = false; renderAi();
}
function renderAi(){
  let el = document.getElementById("aidr");
  if (!S.aiOpen) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("aside"); el.id = "aidr"; el.className = "drawer"; el.setAttribute("aria-label","Ask Claude"); document.body.appendChild(el); }
  const sugg = ["What needs my attention this week?","Which bids are at risk and why?","Which tenders close in the next 14 days?","Summarise our win/loss reasons","Which Tier 1 tenders have no verified meeting?"];
  el.innerHTML = `<div class="dr-h"><b>${icon("spark")} Ask Claude</b><span class="row"><button class="btn sm" data-act="ai-clear">New chat</button><button class="icon-btn" data-act="ai-close" aria-label="Close">${icon("x")}</button></span></div>
  <div class="dr-b" id="ai-msgs">${S.chat.length ? S.chat.map((m,i) => `<div class="msg ${m.role}">${m.role === "user" ? esc(m.content) : `<div ${i === S.chat.length-1 ? 'id="ai-last"' : ""}>${m.pending && !m.content ? `<span class="ai-wait">${icon("spark",14)} Thinking…</span>` : md(m.content)}</div>${m.err?`<p class="small" style="color:var(--bad)">${esc(m.err)}</p>`:""}`}</div>`).join("") : `<p class="small muted">Claude reads the live register (open tenders, results, attention list, contracts, meetings and KPIs) and answers in plain language. Requests go to Claude through Green Com's account and are recorded.</p><div class="sugg">${sugg.map(s => `<button class="btn sm" data-act="ai-sugg" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>`}</div>
  <form class="dr-f" data-form="ai-chat"><input id="ai-in" placeholder="Ask about tenders, deadlines, commission…" autocomplete="off"${S.chatBusy?" disabled":""}>${S.chatBusy?`<button class="btn" type="button" data-act="ai-stop">Stop</button>`:`<button class="btn pri" type="submit">${icon("up",16)}</button>`}</form>`;
  const box = document.getElementById("ai-msgs"); if (box) box.scrollTop = box.scrollHeight;
}

/* ---------------- marketing & commission logic ---------------- */
function reviewOf(m){ const a = approval("mtg:"+m.id, s => s.name !== m.staff); if (a) return {v:a.v, by:a.name, at:a.at}; if (m.sample && m.review) return {v:m.review, by:m.reviewer||""}; return {v:"Pending", by:""}; }
function quietCleared(m){ return approval("quiet:"+m.id, ge(2)) || (m.sample && m.quietCleared) || null; }
function gpsOf(m){
  if (m.appKey) {
    const ck = S.ck[m.appKey];
    if (!ck) return {err:"APP RECORD NOT IMPORTED"};
    if (ck.staff !== m.staff || ck.tender !== m.tender) return {err:"APP RECORD DOES NOT MATCH"};
    return {source:"App GPS", checkIn:ck.checkIn, checkOut:ck.checkOut, distIn:ck.distIn, distOut:ck.distOut, radius:num(ck.radius)||S.cfg.geoRadius, trusted:true, ck};
  }
  return {source:m.source||"Manual entry", checkIn:m.checkIn, checkOut:m.checkOut, distIn:m.distIn, distOut:m.distOut, radius:S.cfg.geoRadius, trusted:!!m.sample};
}
function quietWindow(t){
  const start = t && (t.issueDate || t.advertDate); if (!start) return null;
  const deal = list(S.d).find(d => d.tender === t.id);
  return {start, end:(t.bid && t.bid.letterDate) || (deal && deal.awardDate) || ""};
}
function inQuiet(t, date){ const w = quietWindow(t); if (!w || !date) return false; return dOnly(date) >= w.start && (!w.end || dOnly(date) <= w.end); }
function meetingEval(m){
  const c = S.cfg, t = S.t[m.tender], g = gpsOf(m), rv = reviewOf(m);
  const dwell = g.checkIn && g.checkOut ? Math.round((Date.parse(g.checkOut) - Date.parse(g.checkIn))/6e4) : null;
  let verdict;
  if (g.err) verdict = g.err;
  else if (!PHYSICAL.includes(m.type)) verdict = "NOT A PHYSICAL VISIT";
  else if (g.source !== "App GPS") verdict = "REJECTED – NON-GPS SOURCE";
  else if (!g.trusted) verdict = "REJECTED – TYPED, NOT FROM APP";
  else if (!g.checkIn) verdict = "NO CHECK-IN";
  else if (!g.checkOut) verdict = "CHECK-OUT MISSING";
  else if (!has(g.distIn)) verdict = "SITE NOT GEO-CODED";
  else if (num(g.distIn) > g.radius || num(g.distOut) > g.radius) verdict = "OUTSIDE FENCE";
  else if (dwell < c.minDwell) verdict = "TOO SHORT";
  else verdict = "VERIFIED";
  const flags = [];
  if ((m.minutes||"").trim().length < c.minChars) flags.push("MINUTES TOO SHORT");
  if (m.ceoPresent && !m.ceoName) flags.push("CEO NAME MISSING");
  if (rv.by && rv.by === m.staff) flags.push("SELF-REVIEW");
  if (g.checkIn && m.date && dOnly(g.checkIn) !== m.date) flags.push("DATE MISMATCH");
  if (m.type === "Physical visit" && inQuiet(t, m.date) && !quietCleared(m)) flags.push("QUIET PERIOD");
  const valid = verdict === "VERIFIED" && rv.v === "Approved" && rv.by && rv.by !== m.staff && flags.length === 0;
  return {verdict, flags, dwell, valid, review:rv, gps:g};
}
const verdictCls = v => v === "VERIFIED" ? "good" : /MISSING|NOT GEO|SHORT|NOT IMPORTED/.test(v) ? "warn" : "bad";
function feeDec(f, k){
  const test = k === "finance" ? s => isFin(s) && s.name !== f.staff : s => num(s.level) >= Number(k.slice(1)) && s.name !== f.staff;
  const a = approval(`fee:${f.id}:${k}`, test);
  if (a) return {v:a.v, by:a.name, at:a.at};
  if (f.sample && f[k]) return {v:f[k], by:"sample"};
  return null;
}
function feePay(f){ const a = approval(`fee:${f.id}:pay`, isFin); if (a) return a; if (f.sample) return {paid:num(f.paid), retired:num(f.retired), paidDate:f.paidDate||""}; return {paid:0, retired:0}; }
const feeRejected = f => ["l1","l2","l3","finance"].some(k => feeDec(f,k)?.v === "Rejected");
function feeEval(f){
  const c = S.cfg, t = S.t[f.tender];
  const amt = num(f.amount);
  const reqLvl = amt > c.feeL2Max ? 3 : amt > c.feeL1Max ? 2 : 1;
  const first = Math.min(3, Math.max(1, lvl(f.staff) + 1));
  const final = Math.min(3, Math.max(reqLvl, first));
  const cat = (c.feeCategories||[]).find(x => x.name === f.category);
  const blocked = f.publicOfficer && num(f.perOfficer) > c.hospLimit;
  const pay = feePay(f);
  const flags = [];
  if (cat && amt > num(cat.limit)) flags.push("OVER CATEGORY LIMIT");
  if (blocked) flags.push("BENEFIT TO PUBLIC OFFICER ABOVE LIMIT");
  if (t) {
    const booked = list(S.fee).filter(x => x.tender === f.tender && !feeRejected(x)).reduce((s,x)=>s+num(x.amount),0);
    if (num(t.budget) > 0 && booked > num(t.budget)*c.feeCapPct) flags.push("OVER TENDER SPEND CAP");
    if (decisionOf(t)?.v === "No-Bid") flags.push("TENDER IS NO-BID");
    if (inQuiet(t, f.date) && feeDec(f,"l2")?.v !== "Approved") flags.push("QUIET PERIOD – DIRECTOR MUST APPROVE");
  }
  let status;
  const names = {1:"Marketing Manager",2:"Director",3:"MD/CEO"};
  if (blocked) status = "BLOCKED – compliance referral";
  else if (!f.declaration) status = "Draft – declaration missing";
  else {
    for (let i = first; i <= final; i++) { const d = feeDec(f,"l"+i)?.v; if (d === "Rejected") { status = "Rejected"; break; } if (d !== "Approved") { status = `Pending L${i} – ${names[i]}`; break; } }
    if (!status) { const fin = feeDec(f,"finance")?.v; status = fin === "Rejected" ? "Rejected" : fin !== "Approved" ? "Pending Finance check" : !num(pay.paid) ? "Approved – awaiting payment" : num(pay.retired) < num(pay.paid) ? "Paid – awaiting retirement" : "Retired / closed"; }
  }
  if (num(pay.paid) && (status.startsWith("Pending") || status.startsWith("Draft"))) flags.push("PAID WITHOUT FULL APPROVAL");
  if (num(pay.paid) && num(pay.retired) < num(pay.paid) && pay.paidDate && days(pay.paidDate, today()) > c.retireDays) flags.push("RETIREMENT OVERDUE");
  const cost = f.recoverable && flags.length === 0 && status === "Retired / closed" ? num(pay.retired) : 0;
  return {status, flags, first, final, cost, pay};
}
const feeCls = s => /BLOCKED|Rejected/.test(s) ? "bad" : /Retired/.test(s) ? "good" : /Draft|Pending/.test(s) ? "warn" : "info";
function tenderFlags(tid){
  const out = [], t = S.t[tid];
  list(S.m).filter(m => m.tender === tid).forEach(m => { if (meetingEval(m).flags.includes("QUIET PERIOD")) out.push(`Meeting ${m.ref||m.id} held in the quiet period`); });
  list(S.fee).filter(f => f.tender === tid).forEach(f => { const e = feeEval(f); if (e.status.startsWith("BLOCKED") || e.flags.length) out.push(`Fee ${f.ref||f.id}: ${e.flags.join(", ") || e.status}`); });
  if (t) {
    const dec = decisionOf(t), b = t.bid || {};
    if (isBidDecision(dec) && scoreOf(t).knock) out.push("Bid decided with an unresolved knock-out item");
    if (dec && dec.v === "No-Bid" && b.submittedAt) out.push("Bid submitted on a No-Bid tender");
    if (b.submittedAt) { const ap = approvalOf(t); if (!ap) out.push("Submitted without Director approval"); else if (ap.stale) out.push("Price changed after Director approval"); }
  }
  return out;
}
function dealSigned(d){ const stEnd = d.awardDate ? addDays(d.awardDate, S.cfg.standstillDays) : ""; return !!(d.awardDate && d.signedDate && d.signedLink && lvl(d.signatory) >= 2 && d.signedDate >= stEnd); }
function dealAppr(d, k){
  const parts = (d.splits||[]).map(s => s && s.name);
  const a = approval(`deal:${d.id}:${k}`, s => num(s.level) >= (k === "md" ? 3 : 2) && !parts.includes(s.name));
  if (a) return {by:a.name, at:a.at};
  const f = k === "md" ? "mdApproved" : "dirApproved";
  if (d.sample && d[f+"By"]) return {by:d[f+"By"], at:d[f+"At"]};
  return null;
}
function poState(p){
  const d = S.d[p.deal]; const parts = p.type === "Bidding" ? [p.participant] : (d && d.splits || []).map(s => s && s.name).concat([p.participant]); const np = s => !parts.includes(s.name);
  const rev = approval(`po:${p.id}:rev`, ge(2)), dir = approval(`po:${p.id}:dir`, s => ge(2)(s) && np(s)), md = approval(`po:${p.id}:md`, s => ge(3)(s) && np(s)), paid = approval(`po:${p.id}:paid`, isFin);
  const status = rev ? "Reversed" : (dir && md && paid) ? "Paid" : (dir && md) ? "Approved" : "Proposed";
  return {status, rev, dir, md, paid};
}
function dealCalc(d){
  const c = S.cfg, v = num(d.value), mode = d.vat || "Inclusive";
  const rate = mode === "Exempt / zero-rated" ? 0 : c.vatRate;
  const vat = mode === "Exclusive" ? v*rate : v - v/(1+rate);
  const net = mode === "Exclusive" ? v : v - vat, gross = mode === "Exclusive" ? v + vat : v;
  const k = d.costs || {};
  const brokerage = num(k.brokeragePct)*net + num(k.brokerageFixed);
  const fees = list(S.fee).filter(f => f.tender === d.tender).reduce((s,f)=>s+feeEval(f).cost,0);
  const lines = [["Software licence cost",num(k.licence)],["Hardware & sub-contractor",num(k.hardware)],["Implementation & delivery",num(k.delivery)],["Brokerage / introducer fee",brokerage],["Bid & compliance costs",num(k.bid)],["Performance security & financing",num(k.security)],["Marketing fees retired (auto)",fees],["Other deductions",num(k.other)]];
  const ded = lines.reduce((s,l)=>s+l[1],0), margin = net - ded, mPct = net ? margin/net : 0;
  const cr = has(d.rateOverride) ? num(d.rateOverride) : c.commRate;
  const ent = margin <= 0 ? 0 : (c.commCap > 0 ? Math.min(margin*cr, c.commCap) : margin*cr);
  const verified = list(S.m).filter(m => m.tender === d.tender && meetingEval(m).valid).length;
  const flags = tenderFlags(d.tender);
  const stEnd = d.awardDate ? addDays(d.awardDate, c.standstillDays) : "";
  let g1 = "";
  if (!d.awardDate) g1 = "Award date missing"; else if (!d.signedDate) g1 = "Not signed yet"; else if (!d.signedLink) g1 = "Signed copy not filed"; else if (lvl(d.signatory) < 2) g1 = "Signatory is not a Director or MD/CEO"; else if (d.signedDate < stEnd) g1 = "SIGNED BEFORE STANDSTILL ended " + fd(stEnd);
  const dir = dealAppr(d,"dir"), md = dealAppr(d,"md");
  const gates = [
    {n:"Awarded and signed after standstill", ok:!g1, why:g1 || "Signed " + fd(d.signedDate)},
    {n:`At least ${c.minVerified} verified meetings`, ok:verified >= c.minVerified, why:verified + " verified"},
    {n:"No open control flags", ok:flags.length === 0, why:flags.length ? flags.length + " open" : "None"},
    {n:`Margin at least ${pct(c.minMarginPct)}`, ok:margin > 0 && mPct >= c.minMarginPct, why:pct(mPct,1)},
    {n:"Director and MD/CEO approved", ok:!!(dir && md), why:[dir ? "Director ✓" : "Director pending", md ? "MD/CEO ✓" : "MD/CEO pending"].join(" · ")}];
  const eligible = gates.every(g => g.ok);
  const invs = list(S.inv).filter(i => i.deal === d.id);
  const invoiced = invs.reduce((s,i)=>s+num(i.amount),0);
  const received = invs.reduce((s,i)=>s+num(i.received)+num(i.wht),0);
  const cash = gross ? Math.min(1, received/gross) : 0;
  const earned = eligible ? ent*cash : 0;
  const releasable = d.closedOut ? earned : earned*(1 - c.retentionPct);
  const allPos = list(S.po).filter(p => p.deal === d.id).map(p => ({p, s:poState(p).status}));
  const pos = allPos.filter(x => x.p.type !== "Bidding");
  const committed = pos.filter(x => x.s !== "Reversed").reduce((s,x)=>s+num(x.p.gross),0);
  const paid = pos.filter(x => x.s === "Paid").reduce((s,x)=>s+num(x.p.gross),0);
  const balance = Math.max(0, releasable - committed);
  const clawback = Math.max(0, committed - releasable);
  const splits = (d.splits||[]).filter(s => s && s.name);
  const shareSum = splits.reduce((s,x)=>s+num(x.share),0);
  /* Bidding Department commission: Bid Manager on every won tender; Associates only on tenders they worked on */
  const t = S.t[d.tender] || {}, team = bidTeam(t);
  const bmName = ((c.staff||[]).find(isBM) || {}).name || team.bm;
  const bidBase = c.bidCommBase === "Net commissionable margin" ? Math.max(0, margin) : net;
  const bidGate = !g1 && flags.length === 0;
  const bidLines = [[bmName,"Bid Manager",c.bidCommBM],[team.senior,"Senior Associate",c.bidCommSA],[team.junior,"Junior Associate",c.bidCommJA]].filter(x => x[0] && num(x[2]) > 0).map(([name, role, rate]) => {
    const entL = bidBase * num(rate), earnedL = bidGate ? entL * cash : 0, relL = d.closedOut ? earnedL : earnedL * (1 - c.retentionPct);
    const mine = allPos.filter(x => x.p.type === "Bidding" && x.p.participant === name);
    const comL = mine.filter(x => x.s !== "Reversed").reduce((s,x)=>s+num(x.p.gross),0), paidL = mine.filter(x => x.s === "Paid").reduce((s,x)=>s+num(x.p.gross),0);
    return {name, role, rate:num(rate), ent:entL, earned:earnedL, releasable:relL, retained:earnedL-relL, committed:comL, paid:paidL, balance:Math.max(0, relL - comL)}; });
  const bid = {lines:bidLines, base:bidBase, gate:bidGate, why: g1 ? g1 : flags.length ? flags.length + " open control flag(s)" : "Contract signed after standstill", balance:bidLines.reduce((s,x)=>s+x.balance,0), retained:bidLines.reduce((s,x)=>s+x.retained,0), paid:bidLines.reduce((s,x)=>s+x.paid,0)};
  return {vat,net,gross,lines,ded,margin,mPct,cr,ent,verified,flags,stEnd,gates,eligible,invoiced,received,cash,earned,releasable,retained:earned-releasable,committed,paid,balance,clawback,splits,splitOk:Math.abs(shareSum-1)<1e-6,shareSum,dir,md,bid};
}
function tenderStage(t){
  const valid = list(S.m).filter(m => m.tender === t.id && meetingEval(m).valid).length;
  const deal = list(S.d).find(d => d.tender === t.id);
  const b = t.bid || {}, dec = decisionOf(t);
  let s = 1;
  if (isBidDecision(dec)) s = 2;
  if (valid > 0) s = Math.max(s,3);
  if (b.submittedAt && b.receipt) s = Math.max(s,4);
  if (b.result === "Won" || (deal && deal.awardDate)) s = Math.max(s,5);
  let dc = null;
  if (deal) { dc = dealCalc(deal); if (dc.gates[0].ok) s = Math.max(s,6); if (dc.received > 0) s = Math.max(s,7); if (dc.paid > 0) s = 8; }
  const lost = ["Lost","Cancelled","Non-responsive"].includes(b.result) || (dec && dec.v === "No-Bid");
  return {s, lost, valid, deal, dc, dec, skipped: s >= 4 && !isBidDecision(dec)};
}

/* ---------------- navigation ---------------- */
const NAV = [
  ["Home", [["dashboard","Home",""],["mycomm","My commission",""]]],
  ["Marketing", [["pipeline","Pipeline","1–2"],["meetings","Meetings","3"],["fees","Marketing fees","3"]]],
  ["Bidding Department", [["tracker","Tender tracker","SOP"],["kpis","Bid KPIs","14"],["experience","Past experience","13"],["library","Content library",""],["sops","Bid procedures",""]]],
  ["Contracts & commission", [["deals","Contracts","6–7"],["commission","Commission","8"]]],
  ["Registers", [["documents","Company documents","05"],["import","Import & export",""],["policy","Policy & staff",""],["guide","How it works",""]]]];
const NAVKEYS = NAV.flatMap(g => g[1].map(x => x[0]));
const NAVIC = {dashboard:"home",mycomm:"wallet",pipeline:"grid",meetings:"users",fees:"coins",tracker:"clip",kpis:"chart",experience:"award",library:"book",sops:"list",deals:"sign",commission:"coins",documents:"folder",import:"swap",policy:"cog",guide:"help"};
function renderNav(){
  const r = route().name;
  const vis = list(S.t).filter(visibleTender);
  const openBids = vis.filter(t => { const s = bidStatus(t); return OPEN_ST(s) && s !== "Under Review"; }).length;
  const work = myWork().length;
  const counts = {dashboard:work, pipeline:vis.length, meetings:seeAllMeetings() ? Object.keys(S.m).length : 0, deals:Object.keys(S.d).length, tracker:openBids};
  const label = k => k === "dashboard" ? (isExec() ? "Director dashboard" : "Home") : null;
  document.getElementById("nav-main").innerHTML = NAV.map(([g, its0]) => { const its = its0.filter(([k]) => canPage(k)); return its.length ? `<h6>${esc(g)}</h6>` + its.map(([k,l0,n]) => { const l = label(k) || l0;
    const on = r === k || (r === "tender" && k === (S.from === "tracker" ? "tracker" : "pipeline")) || (r === "deal" && k === "deals");
    return `<a class="nav ${on?"on":""}" href="#${k}"${on?' aria-current="page"':""} title="${esc(n?"SOP "+n:l)}">${icon(NAVIC[k]||"grid",17)}${esc(l)}${counts[k] ? `<span class="cnt"${k==="dashboard"?' style="background:var(--orange);color:#fff"':""}>${counts[k]}</span>` : ""}</a>`;
  }).join("") : ""; }).join("");
  renderTop();
  const who = document.getElementById("who");
  if (S.dbState === "off") who.textContent = "Shared data is not available in this view.";
  else if (S.staff) who.innerHTML = `Signed in as <b>${esc(S.staff.name)}</b><br>${esc(S.staff.role||"")}`;
  else if (S.emailMatch) who.innerHTML = `Signed in as <b>${esc(S.emailMatch.name)}</b><br>Account not linked yet: sign-offs are off.`;
  else who.textContent = "Signed in. You are not in the staff roster, so sign-offs are off.";
}
function route(){ const h = (location.hash||"").slice(1); if (h.startsWith("tender-")) return {name:"tender", id:h.slice(7)}; if (h.startsWith("deal-")) return {name:"deal", id:h.slice(5)}; if (h === "bids") return {name:"tracker"}; return {name: NAVKEYS.includes(h) ? h : "dashboard"}; }

/* ---------------- render loop ---------------- */
let raf = 0;
function schedule(){ if (S.busy) return; if (S.dirty) { const n = document.getElementById("stale"); if (n) n.hidden = false; return; } if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }
function render(){
  renderNav();
  const r = route(), v = document.getElementById("view");
  const views = {dashboard:vDashboard, mycomm:vMyComm, pipeline:vPipeline, tender:vTender, meetings:vMeetings, fees:vFees, tracker:vTracker, kpis:vKpis, experience:vExperience, library:vLibrary, sops:vSops, deals:vDeals, deal:vDeal, commission:vCommission, documents:vDocuments, import:vImport, policy:vPolicy, guide:vGuide};
  const allowed = r.name === "tender" ? (canPage("tracker") || canPage("pipeline")) && visibleTender(S.t[r.id]) || !S.t[r.id] && Object.keys(S.t).length === 0 : r.name === "deal" ? canPage("deals") : canPage(r.name);
  let html = "";
  if (S.dbState === "off") html += `<div class="banner warn">The Control Centre cannot reach the server right now. Check your connection; the page reconnects by itself.</div>`;
  else if (S.dbState === "slow") html += `<div class="banner warn">The register is taking longer than usual to load. What you see may be incomplete.</div>`;
  if (S.emailMatch && S.dbState !== "off") html += `<div class="banner">You are ${esc(S.emailMatch.name)} in the staff roster, but your account is not linked yet, so you cannot sign off anything. The page owner links it under Policy & staff.</div>`;
  html += `<div class="banner" id="stale" hidden>A colleague changed something. Save or cancel your edit to see it.</div>`;
  html += allowed ? views[r.name](r) : noAccess();
  v.innerHTML = html;
  const hd = v.querySelector(".head > div:first-child");
  if (hd && !hd.querySelector(".eyebrow")) {
    const grp = r.name === "tender" ? "Tender workspace" : r.name === "deal" ? "Contract" : ((NAV.find(g => g[1].some(x => x[0] === r.name)) || ["Green Com"])[0]);
    hd.insertAdjacentHTML("afterbegin", `<div class="eyebrow">${esc(grp)}</div>`);
    const h1 = hd.querySelector("h1");
    if (h1 && !["tender","deal"].includes(r.name)) { const w = h1.textContent.trim().split(/\s+/); if (w.length > 1) { const last = w.pop(); h1.innerHTML = esc(w.join(" ")) + " <em>" + esc(last) + "</em>"; } }
  }
}

/* ---------------- form helpers ---------------- */
function field(f, obj){
  const v = getPath(obj||{}, f.k);
  const id = "f-" + (f.idp||"") + f.k.replace(/\./g,"-");
  const dis = f.ro ? " disabled" : "";
  let input;
  if (f.t === "select") input = `<select id="${id}" name="${f.k}"${dis}>${(f.blank===false?"":`<option value=""></option>`)}${f.o.map(o => { const [val,lab] = Array.isArray(o) ? o : [o,o]; return `<option value="${esc(val)}"${String(v??"")===String(val)?" selected":""}>${esc(lab)}</option>`; }).join("")}</select>`;
  else if (f.t === "textarea") input = `<textarea id="${id}" name="${f.k}"${dis}>${esc(v)}</textarea>`;
  else if (f.t === "checkbox") return `<div class="fld chk${f.flat?" flat":""}${f.wide?" wide":""}"><input type="checkbox" id="${id}" name="${f.k}"${v?" checked":""}${dis}><label for="${id}">${esc(f.l)}</label>${f.h?`<span class="hint ${f.hc||""}">${esc(f.h)}</span>`:""}</div>`;
  else input = `<input id="${id}" name="${f.k}" type="${f.t||"text"}"${f.t==="number"?` step="${f.step||"any"}"`:""} value="${esc(v)}"${dis}${f.ph?` placeholder="${esc(f.ph)}"`:""}>`;
  return `<div class="fld${f.wide?" wide":""}"><label for="${id}">${esc(f.l)}</label>${input}${f.h?`<span class="hint ${f.hc||""}">${esc(f.h)}</span>`:""}</div>`;
}
function form(name, id, fields, obj, opts={}){
  const can = opts.can != null ? (writable() && opts.can) : (opts.admin ? admin() : writable());
  const fs = can ? fields : fields.map(f => ({...f, ro:true}));
  return `<form class="f" data-form="${esc(name)}" data-id="${esc(id||"")}">${fs.map(f => field(f,obj)).join("")}
    <div class="actions">${can?`<button class="btn pri" type="submit">${esc(opts.submit||"Save")}</button>`:""}${opts.cancel?`<button class="btn" type="button" data-act="cancel">Cancel</button>`:""}${!can && opts.admin ? `<span class="small muted">Read only: changing this needs Editor access.</span>` : ""}${opts.note?`<span class="small muted">${opts.note}</span>`:""}</div></form>`;
}
function readForm(fm){
  const out = {};
  fm.querySelectorAll("[name]").forEach(el => {
    if (el.disabled) return;
    let v;
    if (el.type === "checkbox") v = el.checked;
    else if (el.type === "number") v = el.value === "" ? "" : Number(el.value);
    else v = el.value.trim();
    setPath(out, el.name, v);
  });
  return listify(out);
}
/* Rows named like "staff.0.name" arrive as {0:{…},1:{…}}; turn those into real lists. */
function listify(o){ if (!o || typeof o !== "object") return o; Object.keys(o).forEach(k => { o[k] = listify(o[k]); }); const ks = Object.keys(o); return ks.length && ks.every(k => /^\d+$/.test(k)) ? ks.sort((a,b)=>a-b).map(k => o[k]) : o; }
const staffOpts = (minLvl=0) => (S.cfg.staff||[]).filter(s => s.name && num(s.level) >= minLvl).map(s => s.name);
const staffRole = (...rs) => (S.cfg.staff||[]).filter(s => s.name && rs.includes(s.role)).map(s => s.name);
const tenderOpts = () => list(S.t).sort((a,b)=>a.id.localeCompare(b.id)).map(t => [t.id, `${t.id} · ${t.institution} · ${(t.project||"").slice(0,50)}`]);
const tLabel = id => { const t = S.t[id]; return t ? t.institution : (id||""); };
const yn = ["Yes","No"];
function sigBtn(act, label, enabled, why, data=""){ return enabled ? `<button class="btn sm" data-act="${act}" ${data}>${esc(label)}</button>` : `<span class="small muted">${esc(why)}</span>`; }
function sigLine(label, a, btn){ return `<div class="gate"><span>${esc(label)}</span><span class="row">${a ? pill((a.v||"Signed")+" · "+short(a.name)+" "+fd(a.at), a.stale ? "warn" : "good") + (a.stale ? pill("Price changed since — sign again","bad") : "") : ""}${(!a || a.stale) ? btn : ""}</span></div>`; }

/* ---------------- generic bid-item panels ---------------- */
const ITEM = {
  req:{title:"Requirements Compliance Matrix", hint:"Every mandatory requirement, evaluation criterion and instruction, with our section, owner and status.",
    cols:[["type","Type"],["text","Requirement / criterion"],["section","Our section"],["owner","Owner"],["status","Status"]],
    fields:()=>[{k:"type",l:"Type",t:"select",o:["Mandatory requirement","Evaluation criterion","Instruction"]},{k:"text",l:"Requirement (quote the clause)",wide:true},{k:"clause",l:"Tender clause / page"},{k:"section",l:"Answered in our section"},{k:"owner",l:"Owner",t:"select",o:staffOpts()},{k:"status",l:"Status",t:"select",o:["Open","Drafted","Checked","Complete"],blank:false}],
    def:{status:"Open",type:"Mandatory requirement"}, cls:{status:v=>v==="Complete"?"good":v==="Checked"?"info":"warn"}},
  clar:{title:"Clarification Log", hint:"Short, numbered questions linked to the clause. Never reveal our strategy, pricing or solution.",
    cols:[["no","No."],["clause","Clause"],["question","Question"],["sentDate","Sent"],["answer","Answer / addendum"],["answerDate","Answered"]],
    fields:()=>[{k:"no",l:"Question number"},{k:"clause",l:"Clause / page"},{k:"question",l:"Question",t:"textarea",wide:true},{k:"sentDate",l:"Sent on",t:"date"},{k:"answer",l:"Answer received",t:"textarea",wide:true},{k:"answerDate",l:"Answered on",t:"date"},{k:"addendum",l:"Addendum number"}],
    def:{}, date:["sentDate","answerDate"]},
  act:{title:"Client contact and activity log", hint:"Every clarification, pre-bid meeting, site visit, demonstration and follow-up, through official channels only.",
    cols:[["date","Date"],["type","Activity"],["contact","Client contact"],["outcome","Outcome"],["nextAction","Next action"],["due","Due"]],
    fields:()=>[{k:"date",l:"Date",t:"date"},{k:"type",l:"Activity",t:"select",o:ACT_TYPES},{k:"contact",l:"Client contact person"},{k:"outcome",l:"Outcome",wide:true},{k:"nextAction",l:"Next action"},{k:"due",l:"Next action due",t:"date"},{k:"done",l:"Next action done",t:"checkbox"}],
    def:()=>({date:today()}), date:["date","due"]},
  doc:{title:"Mandatory Documents Checklist", hint:"Built from the tender's mandatory or preliminary stage. Link each to the company document so expiry is checked against the closing date.",
    cols:[["name","Document"],["_cd","Company record"],["_val","Validity at closing"],["signed","Signed / stamped"],["status","Status"]],
    fields:()=>[{k:"name",l:"Document required"},{k:"companyDoc",l:"Company document record",t:"select",o:list(S.docs).map(d=>[d.id,d.name])},{k:"expiry",l:"Expiry (if not linked)",t:"date"},{k:"signed",l:"Current, signed, stamped and dated",t:"checkbox"},{k:"status",l:"Status",t:"select",o:["Missing","Collected","Checked"],blank:false},{k:"note",l:"Note"}],
    def:{status:"Missing"}, cls:{status:v=>v==="Checked"?"good":v==="Collected"?"info":"bad"}},
  cost:{title:"Cost model", hint:"Every cost behind the price. One-off and recurring costs on separate lines.",
    cols:[["cat","Category"],["desc","Description"],["qty","Qty"],["rate","Rate KES"],["_amt","Amount KES"],["recurring","Recurring"]],
    fields:()=>[{k:"cat",l:"Category",t:"select",o:COST_CATS},{k:"desc",l:"Description",wide:true},{k:"qty",l:"Quantity / days",t:"number"},{k:"rate",l:"Rate (KES)",t:"number"},{k:"recurring",l:"Recurring cost",t:"checkbox"}],
    def:{qty:1}},
  rev:{title:"Review Log (Red Team)", hint:"Four passes in order: compliance, scoring, pricing, editing. Every critical and major issue is fixed and re-checked before approval.",
    cols:[["pass","Pass"],["comment","Comment"],["priority","Priority"],["owner","Owner"],["status","Status"]],
    fields:()=>[{k:"pass",l:"Review pass",t:"select",o:["1 Compliance","2 Scoring","3 Pricing","4 Editing"]},{k:"comment",l:"Comment",wide:true},{k:"priority",l:"Priority",t:"select",o:["Critical","Major","Minor"],blank:false},{k:"owner",l:"Owner",t:"select",o:staffOpts()},{k:"status",l:"Status",t:"select",o:["Open","Fixed","Re-checked"],blank:false}],
    def:{priority:"Major",status:"Open"}, cls:{priority:v=>v==="Critical"?"bad":v==="Major"?"warn":"", status:v=>v==="Re-checked"?"good":v==="Fixed"?"info":"warn"}}
};
function cellOf(kind, x, k, t){
  if (k === "_amt") return fmt(num(x.qty||1)*num(x.rate));
  if (k === "_cd") { const cd = x.companyDoc && S.docs[x.companyDoc]; return cd ? esc(cd.name) : `<span class="muted">not linked</span>`; }
  if (k === "_val") { const r = docCheck(t).rows.find(r => r.x.id === x.id); return r ? pill(r.validity, /before/.test(r.validity) ? "bad" : /Renew/.test(r.validity) ? "warn" : r.validity === "No expiry" ? "" : "good") : ""; }
  const v = x[k];
  if (typeof v === "boolean") return v ? pill("Yes","good") : pill("No");
  if ((ITEM[kind].date||[]).includes(k)) { const od = k === "due" && v && !x.done && v < today(); return od ? pill(fd(v)+" overdue","bad") : esc(fd(v)); }
  if (ITEM[kind].cls && ITEM[kind].cls[k] && v) return pill(v, ITEM[kind].cls[k](v));
  if (k === "owner" || k === "contact") return esc(short(v));
  return esc(v);
}
function itemPanel(t, kind, extra=""){
  const cfg = ITEM[kind], rows = items(t.id, kind);
  const ed = S.editItem && S.bi[S.editItem] && S.bi[S.editItem].kind === kind ? S.bi[S.editItem] : null;
  const def = typeof cfg.def === "function" ? cfg.def() : cfg.def;
  return `<div class="sect"><h3>${esc(cfg.title)}</h3><p class="small muted" style="margin:0 0 8px">${esc(cfg.hint)}</p>${extra}
  <div class="tbl"><table><thead><tr>${cfg.cols.map(c=>`<th>${esc(c[1])}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map(x => `<tr>${cfg.cols.map(c=>`<td class="small">${cellOf(kind,x,c[0],t)}</td>`).join("")}<td><div class="row">${kind==="req"&&S.ai&&writable()?`<button class="btn sm ai-btn" data-act="draft-ans" data-id="${esc(x.id)}" title="Draft our answer with Claude">${icon("spark",14)}Draft</button>`:""}${writable()?`<button class="btn sm" data-act="item-edit" data-id="${esc(x.id)}">Edit</button><button class="btn sm bad" data-act="del" data-coll="biditems" data-id="${esc(x.id)}">Remove</button>`:""}</div></td></tr>`).join("") || `<tr><td colspan="${cfg.cols.length+1}" class="empty">Nothing recorded yet.</td></tr>`}</tbody></table></div>
  ${kind==="req" ? rows.filter(x => S.aiDraft[x.id]).map(x => { const A = S.aiDraft[x.id]; return `<div class="ai-box col" style="margin-top:10px"><div class="row" style="justify-content:space-between"><b>${icon("spark",16)} Draft answer: ${esc(String(x.text).slice(0,80))}${String(x.text).length>80?"…":""}</b><span class="row">${A.busy?`<button class="btn sm" data-act="draft-stop" data-id="${esc(x.id)}">Stop</button>`:`<button class="btn sm" data-act="draft-copy" data-id="${esc(x.id)}">Copy</button><button class="btn sm" data-act="draft-ans" data-id="${esc(x.id)}">Redraft</button><button class="icon-btn" data-act="draft-close" data-id="${esc(x.id)}" aria-label="Close">${icon("x",16)}</button>`}</span></div><div id="draft-${esc(x.id)}" class="ai-draft small">${A.text?md(A.text):`<span class="ai-wait">${icon("spark",14)} Writing…</span>`}</div>${A.error?`<p class="small" style="color:var(--bad)">${esc(A.error)}</p>`:""}<p class="small muted" style="margin:4px 0 0">Replace every [add evidence] placeholder with real proof before use.</p></div>`; }).join("") : ""}
  <details${ed?" open":""} style="margin-top:8px"><summary class="small" style="cursor:pointer;font-weight:600">${ed?"Edit entry":"Add an entry"}</summary><div style="margin-top:10px">${form("item", `${kind}|${t.id}|${ed?ed.id:""}`, cfg.fields().map(f=>({...f, idp:kind+"-"})), ed || def, {submit:ed?"Save":"Add", cancel:!!ed})}</div></details></div>`;
}

/* ================= VIEWS ================= */
/* ----- personal home for everyone below Director level ----- */
function vHome(){
  const who = S.staff || S.emailMatch, work = myWork(), mine = S.mycomm || {};
  const T = list(S.t).filter(visibleTender);
  const soon = T.filter(t => t.closeDate && OPEN_ST(bidStatus(t)) && !(t.bid && t.bid.submittedAt) && days(today(), t.closeDate) >= 0 && days(today(), t.closeDate) <= 30 && bidStatus(t) !== "Under Review").sort((a,b) => a.closeDate.localeCompare(b.closeDate)).slice(0,8);
  const myBids = S.staff ? T.filter(t => { const tm = bidTeam(t); return [tm.bm, tm.senior, tm.junior, tm.tech].includes(S.staff.name) && OPEN_ST(bidStatus(t)); }).length : 0;
  const myMeet = S.staff ? list(S.m).filter(m => m.staff === S.staff.name && m.date >= S.cfg.reportStart && m.date <= S.cfg.reportEnd) : [];
  const due = (mine.due||[]).reduce((a,x)=>a+num(x.amount),0), paidY = (mine.rows||[]).filter(x => x.status === "Paid" && String(x.month||"").slice(0,4) === today().slice(0,4)).reduce((a,x)=>a+num(x.gross),0);
  const quick = NAV.flatMap(g => g[1]).filter(([k]) => k !== "dashboard" && canPage(k)).slice(0,8);
  return `<div class="head"><div><div class="eyebrow">${esc(S.staff ? S.staff.role || "Green Com" : "Green Com")}</div><div class="hello">${greet()}${who?`, <em>${esc(short(who.name).split(" ")[0])}</em>`:""}</div><p class="sub">${new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}${S.staff?` · ${work.length} item${work.length===1?"":"s"} in your queue`:""}</p></div><div class="row">${S.ai&&canPage("tracker")?`<button class="btn ai-btn" data-act="reader-go">${icon("spark",16)}Read a tender</button>`:""}${S.ai?`<button class="btn ai-btn" data-act="ai-open">${icon("spark",16)}Ask Claude</button>`:""}${canPage("meetings")?`<button class="btn pri" data-act="log-meeting"${writable()?"":" disabled"}>Log a meeting</button>`:canPage("tracker")?`<a class="btn pri" href="#tracker">Open the tracker</a>`:""}</div></div>
  ${!S.staff ? `<div class="card"><h2>Welcome</h2><p class="muted">Your account has no role yet, so there is nothing to show. Ask the system administrator to set your role; your pages appear as soon as it is set.</p></div>` : `
  <div class="kpis">
    ${canPage("tracker")?`<div class="kpi"><span class="kic">${icon("clip",16)}</span><div class="l">My open bids</div><div class="v">${myBids}</div><div class="s">tenders where you are on the bid team</div></div>`:""}
    ${canPage("meetings")?`<div class="kpi"><span class="kic">${icon("users",16)}</span><div class="l">My valid meetings</div><div class="v">${myMeet.filter(m => meetingEval(m).valid).length} / ${myMeet.length}</div><div class="s">this reporting window</div></div>`:""}
    <div class="kpi"><span class="kic o">${icon("bolt",16)}</span><div class="l">My work</div><div class="v">${work.length}</div><div class="s">items waiting for you</div></div>
    ${canPage("mycomm")?`<div class="kpi"><span class="kic o">${icon("wallet",16)}</span><div class="l">My commission due</div><div class="v">KES ${kes(due)}</div><div class="s">paid this year KES ${kes(paidY)}</div></div>`:""}
  </div>
  <div class="grid g2"><div class="card"><h2>${icon("bolt")} My work</h2>${work.length ? work.slice(0,12).map(w => `<a class="work" href="${workHref(w)}" data-worktab="${esc(w.tab||"")}"><span class="wi ${w.sev}">${icon(w.sev==="bad"?"clock":w.sev==="warn"?"bolt":"check",16)}</span><span><b>${esc(w.title)}</b><br><span class="small muted">${w.t?esc(w.t.id+" · "+w.t.institution)+" · ":""}${esc(w.detail||"")}</span></span></a>`).join("") : `<div class="empty">${icon("check",20)}<br>You are up to date.</div>`}</div>
  <div class="card"><h2>${icon("clock")} Closing soon</h2>${soon.length ? soon.map(t => { const dd = days(today(), t.closeDate), h = bidHealth(t); return `<a class="closing" href="#tender-${esc(t.id)}" style="text-decoration:none;color:inherit"><span class="cd" style="color:${dd<=2?"var(--bad)":dd<=7?"var(--warn)":"var(--fg)"}">${dd}<small>day${dd===1?"":"s"}</small></span><span><b>${esc(t.institution)}</b><br><span class="small muted">${esc(t.id)} · ${esc(t.project.slice(0,60))}</span></span><span>${h?`<span class="dot ${healthCls(h.lvl)}"></span><span class="small">${esc(h.lvl)}</span>`:pill(bidStatus(t), stCls(bidStatus(t)))}</span></a>`; }).join("") : `<div class="empty">Nothing of yours closes in the next 30 days.</div>`}
  ${quick.length ? `<h3 style="margin:16px 0 8px">Your pages</h3><div class="row">${quick.map(([k,l]) => `<a class="btn sm" href="#${k}">${icon(NAVIC[k]||"grid",14)}${esc(l)}</a>`).join("")}</div>` : ""}</div></div>`}`;
}
function vMyComm(){
  const mine = S.mycomm || {}, rows = mine.rows || [], due = mine.due || [];
  const sum = f => rows.filter(f).reduce((a,x)=>a+num(x.gross),0);
  return `<div class="head"><div><h1>My commission</h1><p class="sub">Your own commission only. Amounts are prepared and approved by Finance and the Director${mine.updatedAt?`; last updated ${fd(mine.updatedAt)}`:""}.</p></div></div>
  ${!S.staff ? `<div class="card"><p class="muted">Your account has no staff record yet.</p></div>` : `
  <div class="kpis"><div class="kpi"><span class="kic o">${icon("wallet",16)}</span><div class="l">Due in the next run</div><div class="v">KES ${kes(due.reduce((a,x)=>a+num(x.amount),0))}</div><div class="s">waiting for client payments and approval</div></div>
  <div class="kpi"><span class="kic">${icon("clock",16)}</span><div class="l">Awaiting approval</div><div class="v">KES ${kes(sum(x => x.status === "Proposed"))}</div></div>
  <div class="kpi"><span class="kic">${icon("check",16)}</span><div class="l">Approved, to be paid</div><div class="v">KES ${kes(sum(x => x.status === "Approved"))}</div></div>
  <div class="kpi"><span class="kic o">${icon("award",16)}</span><div class="l">Paid to date</div><div class="v">KES ${kes(sum(x => x.status === "Paid"))}</div></div></div>
  ${due.length ? `<div class="card"><h2>Coming up</h2><div class="tbl"><table><thead><tr><th>Contract</th><th>Type</th><th class="num">Amount KES</th></tr></thead><tbody>${due.map(x => `<tr><td>${esc(x.client)}</td><td>${pill(x.type, x.type==="Bidding"?"org":"acc")}</td><td class="num">${fmt(x.amount)}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
  <div class="card"><h2>Statement</h2><div class="tbl"><table><thead><tr><th>Month</th><th>Contract</th><th>Type</th><th class="num">Gross KES</th><th class="num">Net KES (est.)</th><th>Status</th><th>Payroll ref</th></tr></thead><tbody>${rows.map(x => `<tr><td class="mono">${esc(x.month)}</td><td>${esc(x.client)}</td><td>${pill(x.type, x.type==="Bidding"?"org":"acc")}</td><td class="num">${fmt(x.gross)}</td><td class="num">${fmt(x.net)}</td><td>${pill(x.status, x.status==="Paid"?"good":x.status==="Reversed"?"bad":x.status==="Approved"?"info":"warn")}</td><td class="small">${esc(x.ref||"")}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">No commission recorded for you yet.</td></tr>`}</tbody></table></div>
  <p class="small muted">Questions about an amount go to Finance.</p></div>`}`;
}
async function publishStatements(){
  if (!admin()) return 0; let n = 0;
  const D = list(S.d).map(d => ({d, c:dealCalc(d)}));
  for (const st of (S.cfg.staff||[]).filter(s => s.uid && s.name)) {
    const rows = list(S.po).filter(p => p.participant === st.name).map(p => { const s = poState(p); return {month:p.month||"", client:tLabel(S.d[p.deal] && S.d[p.deal].tender), type:p.type||"Marketing", gross:num(p.gross), net:num(p.net), status:s.status, ref:(s.paid && s.paid.ref)||""}; }).sort((a,b) => b.month.localeCompare(a.month));
    const due = [];
    D.forEach(({d,c}) => { c.splits.forEach(s => { const a = c.balance*num(s.share); if (s.name === st.name && c.eligible && c.splitOk && a > 0.5) due.push({client:tLabel(d.tender), type:"Marketing", amount:Math.round(a)}); }); c.bid.lines.forEach(L => { if (L.name === st.name && L.balance > 0.5) due.push({client:tLabel(d.tender), type:"Bidding", amount:Math.round(L.balance)}); }); });
    const body = {name:st.name, rows, due}, cur = S.mycommAll[st.uid];
    if (cur && JSON.stringify({name:cur.name, rows:cur.rows, due:cur.due}) === JSON.stringify(body)) continue;
    try { await S.db.doc("mycomm/" + st.uid).set({...body, updatedAt:nowIso()}); n++; } catch(e) {}
  }
  return n;
}
function vDashboard(){
  if (!isExec()) return vHome();
  const c = S.cfg, T = list(S.t);
  const st = T.map(t => ({t, ...tenderStage(t)}));
  const open = st.filter(x => !x.lost && x.s < 6);
  const pipeVal = open.reduce((s,x)=>s+num(x.t.budget),0);
  const weighted = open.reduce((s,x)=>s+num(x.t.budget)*num(x.t.winProb)/100,0);
  const inWin = list(S.m).filter(m => m.date >= c.reportStart && m.date <= c.reportEnd);
  const validWin = inWin.filter(m => meetingEval(m).valid).length;
  const bids = T.filter(t => t.bid && t.bid.submittedAt);
  const won = bids.filter(t => t.bid.result === "Won");
  const decided = bids.filter(t => ["Won","Lost","Non-responsive"].includes(t.bid.result));
  const D = list(S.d).map(d => ({d, c:dealCalc(d)}));
  const invoiced = D.reduce((s,x)=>s+x.c.invoiced,0), received = D.reduce((s,x)=>s+x.c.received,0);
  const payable = D.reduce((s,x)=>s+x.c.balance+x.c.bid.balance,0);
  const reached = STAGES.map((_,i) => st.filter(x => x.s >= i+1));
  const max = Math.max(1, reached[0].length), rowH = 30, W = 640;
  const funnel = `<svg class="funnel" viewBox="0 0 ${W} ${STAGES.length*rowH+8}" role="img" aria-label="Tenders reaching each stage">${STAGES.map((s,i) => {
    const n = reached[i].length, val = reached[i].reduce((a,x)=>a+num(x.t.budget),0), y = i*rowH + 4, bw = Math.max(n ? 3 : 0, (W-300) * n / max);
    return `<text x="0" y="${y+18}">${i+1}  ${esc(s)}</text><rect class="trk" x="150" y="${y+5}" width="${W-300}" height="18" rx="4"/><rect class="bar" x="150" y="${y+5}" width="${bw.toFixed(1)}" height="18" rx="4"/><text x="${W-142}" y="${y+18}">${n}</text><text class="q" x="${W-100}" y="${y+18}">KES ${kes(val)}</text>`;
  }).join("")}</svg>`;
  const al = attention();
  const people = (c.staff||[]).filter(s => s.name);
  const score = people.map(p => {
    const ms = inWin.filter(m => m.staff === p.name), v = ms.filter(m => meetingEval(m).valid).length;
    const led = T.filter(t => t.lead === p.name || bidTeam(t).bm === p.name), wonV = led.filter(t => t.bid && t.bid.result === "Won").reduce((s,t)=>s+num(t.bid.price||t.budget),0);
    let comm = 0; D.forEach(x => { x.c.splits.forEach(s => { if (s.name === p.name && x.c.splitOk && x.c.eligible) comm += x.c.balance*num(s.share); }); x.c.bid.lines.forEach(L => { if (L.name === p.name) comm += L.balance; }); });
    return `<tr><td>${esc(p.name)}</td><td class="num">${ms.length}</td><td class="num">${v}</td><td class="num">${ms.length?pct(v/ms.length):"—"}</td><td class="num">${led.length}</td><td class="num">${wonV?kes(wonV):"—"}</td><td class="num">${comm?fmt(comm):"—"}</td></tr>`;
  }).join("");
  const who = S.staff || S.emailMatch, work = myWork();
  const soon = T.filter(t => t.closeDate && OPEN_ST(bidStatus(t)) && !(t.bid && t.bid.submittedAt) && days(today(), t.closeDate) >= 0 && days(today(), t.closeDate) <= 30 && bidStatus(t) !== "Under Review").sort((a,b) => a.closeDate.localeCompare(b.closeDate)).slice(0,8);
  const soonAll = T.filter(t => t.closeDate && days(today(), t.closeDate) >= 0 && days(today(), t.closeDate) <= 30 && OPEN_ST(bidStatus(t)) && !(t.bid && t.bid.submittedAt)).length;
  const workCard = who ? `<div class="card"><div class="row" style="justify-content:space-between"><h2>${icon("bolt")} My work</h2><span class="small muted">${S.staff ? (work.length ? `${work.length} item${work.length>1?"s":""} for ${esc(S.staff.role||"you")}` : "") : "Link your account to see your work"}</span></div>${S.staff ? (work.length ? work.slice(0,10).map(w => `<a class="work" href="${workHref(w)}" data-worktab="${esc(w.tab||"")}"><span class="wi ${w.sev}">${icon(w.sev==="bad"?"clock":w.sev==="warn"?"bolt":"check",16)}</span><span><b>${esc(w.title)}</b><br><span class="small muted">${w.t?esc(w.t.id+" · "+w.t.institution)+" · ":""}${esc(w.detail||"")}</span></span></a>`).join("") + (work.length > 10 ? `<p class="small muted">and ${work.length-10} more</p>` : "") : `<div class="empty">${icon("check",20)}<br>You are up to date.</div>`) : `<p class="small muted">Your account has no staff record yet. The owner links it under Policy & staff.</p>`}</div>` : "";
  const refs = [...new Set(list(S.t).filter(t => t.bid && t.bid.result === "Won").map(t => t.institution).concat(list(S.exp).map(x => x.client)).concat(list(S.d).map(d => tLabel(d.tender))).filter(Boolean))].slice(0,8);
  return `<div class="head"><div><div class="eyebrow">Director dashboard · Marketing · Bids · Commission</div><div class="hello">${greet()}${who?`, <em>${esc(short(who.name).split(" ")[0])}</em>`:""}</div><p class="sub">${new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})} · ${soonAll} open tender${soonAll===1?"":"s"} close in the next 30 days · ${work.length} item${work.length===1?"":"s"} in your queue</p></div><div class="row">${S.ai?`<button class="btn ai-btn" data-act="reader-go">${icon("spark",16)}Read a tender</button><button class="btn ai-btn" data-act="ai-open">${icon("spark",16)}Ask Claude</button>`:""}<button class="btn pri" data-act="log-meeting"${writable()?"":" disabled"}>Log a meeting</button></div>${refs.length?`<div class="trust"><b>Contracts and references on record</b>${refs.map(n => `<span>${esc(n)}</span>`).join("")}</div>`:""}</div>
  <div class="kpis">
    <div class="kpi"><span class="kic">${icon("grid",16)}</span><div class="l">Open pipeline</div><div class="v">KES ${kes(pipeVal)}</div><div class="s">${open.length} tenders · weighted KES ${kes(weighted)}</div></div>
    <div class="kpi"><span class="kic">${icon("users",16)}</span><div class="l">Valid meetings</div><div class="v">${validWin} / ${inWin.length}</div><div class="s">GPS-verified, reviewed, in window</div></div>
    <div class="kpi"><span class="kic o">${icon("award",16)}</span><div class="l">Bid win rate</div><div class="v">${decided.length?pct(won.length/decided.length):"—"}</div><div class="s">${won.length} won of ${bids.length} submitted</div></div>
    <div class="kpi"><span class="kic">${icon("coins",16)}</span><div class="l">Cash collected</div><div class="v">KES ${kes(received)}</div><div class="s">of KES ${kes(invoiced)} invoiced</div></div>
    <div class="kpi"><span class="kic o">${icon("wallet",16)}</span><div class="l">Commission payable</div><div class="v">KES ${kes(payable)}</div><div class="s">ready for the next run</div></div>
  </div>
  <div class="grid g2">${workCard}
    <div class="card"><h2>${icon("clock")} Closing soon</h2>${soon.length ? soon.map(t => { const dd = days(today(), t.closeDate), h = bidHealth(t); return `<a class="closing" href="#tender-${esc(t.id)}" style="text-decoration:none;color:inherit"><span class="cd" style="color:${dd<=2?"var(--bad)":dd<=7?"var(--warn)":"var(--fg)"}">${dd}<small>day${dd===1?"":"s"}</small></span><span><b>${esc(t.institution)}</b><br><span class="small muted">${esc(t.id)} · ${esc(t.project.slice(0,60))}</span></span><span>${h?`<span class="dot ${healthCls(h.lvl)}"></span><span class="small">${esc(h.lvl)}</span>`:pill(bidStatus(t), stCls(bidStatus(t)))}</span></a>`; }).join("") : `<div class="empty">No bids in preparation close in the next 30 days.</div>`}</div>
  </div>
  <div class="grid g2">
    <div class="card"><h2>How far tenders have got</h2><p class="small muted" style="margin:0 0 8px">Tenders that reached each stage, proven by records</p><div style="overflow-x:auto">${funnel}</div></div>
    <div class="card"><h2>Needs attention</h2>${al.length ? al.slice(0,16).map(a => `<div class="alert">${pill(a[1],a[0])}<div class="small">${a[2] ? `<a href="#tender-${esc(a[2].id)}">${esc(a[2].id)} ${esc(a[2].institution)}</a> · ` : ""}${esc(a[3])}</div></div>`).join("") + (al.length > 16 ? `<p class="small muted">and ${al.length-16} more</p>` : "") : `<div class="empty">Nothing needs attention.</div>`}</div>
  </div>
  <div><h2 style="margin-bottom:10px">Staff scorecard</h2><div class="tbl"><table><thead><tr><th>Staff</th><th class="num">Meetings</th><th class="num">Valid</th><th class="num">Rate</th><th class="num">Tenders led</th><th class="num">Won value</th><th class="num">Commission payable (KES)</th></tr></thead><tbody>${score || `<tr><td colspan="7" class="empty">Add staff under Policy & staff.</td></tr>`}</tbody></table></div></div>`;
}
function attention(){
  const c = S.cfg, T = list(S.t), al = [];
  T.forEach(t => {
    const b = t.bid || {}, st = bidStatus(t), sc = screenOf(t), dec = decisionOf(t);
    if (t.closeDate && OPEN_ST(st) && !b.submittedAt && st !== "Under Review") { const dd = days(today(), t.closeDate); if (dd >= 0 && dd <= 7) al.push([dd <= 2 ? "bad" : "warn", `Closes in ${dd} day${dd===1?"":"s"}`, t, "not submitted yet"]); }
    if (st === "Under Review" && t.closeDate && days(today(), t.closeDate) >= 0) { if (!sc.done && t.logged && wdays(t.logged, today()) >= 1) al.push(["warn","Quick screen overdue",t,"SOP-01: screen within 24 hours"]); else if (sc.pass && !dec && sc.s.date && wdays(sc.s.date, today()) > c.decisionDays) al.push(["warn","Bid/No-Bid overdue",t,`SOP-02: decide within ${c.decisionDays} working days`]); }
    if (st === "Under Review" && sc.pass && scoreOf(t).band === "DIRECTOR DECIDES" && !dec) al.push(["info","Director decision needed",t,`score ${scoreOf(t).total} is borderline`]);
    if (isBidDecision(dec) && OPEN_ST(st) && !b.submittedAt) { const plan = bidPlan(t); if (plan) plan.filter(r => r.state === "Overdue").slice(0,1).forEach(r => al.push(["warn","Bid milestone overdue",t,`${r.l} was due ${fd(r.due)}`])); }
    if (b.submittedAt && !b.result && has(b.validityDays)) { const exp = addDays(b.submittedAt, num(b.validityDays)); const dd = days(today(), exp); if (dd <= c.validityAlertDays) al.push([dd < 0 ? "bad" : "warn","Bid validity",t,`expires ${fd(exp)}: request an extension if needed`]); }
    if (b.result && b.securityRequired && !b.securityReturned && b.letterDate && days(b.letterDate, today()) > 30) al.push(["warn","Tender security not released",t,"SOP-11: arrange release and refund"]);
    const comp = (b.completion||{});
    if (comp.requestSent && !lettersOk(t)) { const dd = days(comp.requestSent, today()); if (dd > c.escalateDays) al.push(["bad","Completion letters overdue",t,`requested ${fd(comp.requestSent)}: escalate to the Director`]); else { const last = items(t.id,"act").filter(a => a.type === "Completion follow-up").map(a => a.date).sort().at(-1) || comp.requestSent; if (days(last, today()) >= c.followUpDays) al.push(["info","Completion follow-up due",t,`last contact ${fd(last)}`]); } }
    if (completion(t) && !comp.requestSent) al.push(["warn","Request completion certificate",t,"SOP-13: project confirmed complete"]);
    const na = nextActionOf(t); if (na && na.due && na.due < today() && OPEN_ST(st)) al.push(["warn","Next action overdue",t,`${na.text} (due ${fd(na.due)})`]);
  });
  list(S.docs).forEach(d => { if (d.expiry) { const dd = days(today(), d.expiry); if (dd < 0) al.push(["bad","Document expired",null,`${d.name} expired ${fd(d.expiry)}`]); else if (dd <= 30) al.push(["warn","Document expiring",null,`${d.name} on ${fd(d.expiry)}`]); } });
  list(S.d).forEach(d => { if (d.perfExpiry) { const dd = days(today(), d.perfExpiry); if (dd <= 30) al.push([dd < 0 ? "bad" : "warn", "Performance security", S.t[d.tender], `${d.id} expires ${fd(d.perfExpiry)}`]); } });
  list(S.inv).forEach(i => { if (i.due && num(i.received)+num(i.wht) < num(i.amount)) { const dd = days(i.due, today()); if (dd > 0) al.push([dd > 60 ? "bad" : "warn", `Invoice ${dd} days overdue`, null, `${i.no||i.id} · ${tLabel(S.d[i.deal]?.tender)}`]); } });
  list(S.m).forEach(m => { const e = meetingEval(m); if (e.flags.includes("QUIET PERIOD")) al.push(["bad","Quiet-period meeting",S.t[m.tender],`${m.ref||m.id} on ${fd(m.date)}`]); if (e.review.v === "Pending" && e.verdict === "VERIFIED") al.push(["info","Meeting awaiting review",S.t[m.tender],`${m.ref||m.id} by ${short(m.staff)}`]); if (e.verdict === "APP RECORD NOT IMPORTED") al.push(["warn","Check-in not imported",S.t[m.tender],`${m.ref||m.id}: import the workbook`]); });
  list(S.fee).forEach(f => { const e = feeEval(f); if (e.status.startsWith("BLOCKED")) al.push(["bad","Fee blocked",S.t[f.tender],`${f.ref||f.id}: ${f.purpose}`]); else if (e.status.startsWith("Pending")) al.push(["info",e.status,S.t[f.tender],`${f.ref||f.id} · KES ${fmt(f.amount)}`]); });
  const inFlight = list(S.po).filter(p => ["Proposed","Approved"].includes(poState(p).status)).length;
  if (inFlight) al.push(["info",`${inFlight} payout${inFlight>1?"s":""} in progress`,null,"see Commission"]);
  const unlinked = (c.staff||[]).filter(s => s.name && !s.uid).length;
  
  const order = {bad:0,warn:1,info:2};
  return al.sort((a,b)=>order[a[0]]-order[b[0]]);
}

function vPipeline(){
  const F = S.filter;
  const leads = [...new Set(list(S.t).map(t => t.lead).filter(Boolean))].sort();
  return `<div class="head"><div><h1>Pipeline</h1><p class="sub">Every tender from lead to commission. Stage is proven by records, not typed.</p></div><div class="row"><button class="btn" data-act="dl-pipeline">Download CSV</button><button class="btn pri" data-act="new-tender"${writable()?"":" disabled"}>Log a tender</button></div></div>
  <div class="row">
    <input id="flt-q" placeholder="Search institution, project or ID" value="${esc(F.q)}" style="max-width:320px" aria-label="Search tenders">
    <select id="flt-stage" aria-label="Stage" style="max-width:190px"><option value="">All stages</option>${STAGES.map((s,i)=>`<option value="${i+1}"${F.stage==String(i+1)?" selected":""}>${i+1} ${esc(s)}</option>`).join("")}<option value="lost"${F.stage==="lost"?" selected":""}>Lost / No-Bid</option></select>
    <select id="flt-lead" aria-label="Lead" style="max-width:240px"><option value="">All leads</option><option value="-"${F.lead==="-"?" selected":""}>No lead assigned</option>${leads.map(l=>`<option${F.lead===l?" selected":""}>${esc(l)}</option>`).join("")}</select>
    <select id="flt-tier" aria-label="Tier" style="max-width:140px"><option value="">All tiers</option>${["Tier 1","Tier 2","Tier 3"].map(t=>`<option${F.tier===t?" selected":""}>${t}</option>`).join("")}</select>
  </div>
  <div class="tbl"><table><thead><tr><th>ID</th><th>Institution · project</th><th class="num">Budget KES</th><th>Tier</th><th>Lead</th><th>Stage</th><th>Tracker status</th><th class="num">Bid score /5</th><th>Closes</th><th class="num">Valid mtgs</th></tr></thead><tbody id="pipe-body">${pipeRows()}</tbody></table></div>`;
}
function pipeFiltered(){
  const F = S.filter, q = F.q.toLowerCase();
  let rows = list(S.t).filter(visibleTender).map(t => ({t, st:tenderStage(t)}));
  rows = rows.filter(({t,st}) => (!q || (t.id+" "+t.institution+" "+t.project+" "+(t.ref||"")).toLowerCase().includes(q)) && (!F.tier || tierOf(t.budget) === F.tier) && (!F.lead || (F.lead === "-" ? !t.lead : t.lead === F.lead)) && (!F.stage || (F.stage === "lost" ? st.lost : (!st.lost && String(st.s) === F.stage))));
  rows.sort((a,b) => (a.t.closeDate||"9999").localeCompare(b.t.closeDate||"9999") || num(b.t.budget) - num(a.t.budget));
  return rows;
}
function pipeRows(){
  const rows = pipeFiltered();
  if (!rows.length) return `<tr><td colspan="10" class="empty">${Object.keys(S.t).length ? "No tender matches these filters." : "No tenders yet. Log the first one, or import the workbook."}</td></tr>`;
  return rows.map(({t,st}) => { const g = scoreOf(t).total, tier = tierOf(t.budget), bs = bidStatus(t);
    return `<tr class="click" data-go="#tender-${esc(t.id)}"><td class="mono">${esc(t.id)}</td><td><b>${esc(t.institution)}</b><br><span class="small muted">${esc(t.project)}</span></td><td class="num">${fmt(t.budget)}</td><td>${pill(tier, tier==="Tier 1"?"acc":"")}</td><td class="small">${t.lead?esc(short(t.lead)):pill("No lead","warn")}</td><td>${st.lost?pill("Closed","bad"):pill(st.s+" "+STAGES[st.s-1], st.s>=6?"good":st.s>=3?"info":"")}${st.skipped?" "+pill("No Bid decision","warn"):""}</td><td>${pill(bs, stCls(bs))}</td><td class="num">${g==null?"—":g.toFixed(2)}</td><td class="small">${t.closeDate?fd(t.closeDate):"—"}</td><td class="num">${st.valid}</td></tr>`; }).join("");
}
function stageBar(s, lost){ return `<div class="stages" aria-label="Stage ${s} of 8">${STAGES.map((n,i)=>`<div class="stg ${i+1<=s?"done":""} ${i+1===s?"cur":""}"><b>${i+1}</b>${esc(n)}</div>`).join("")}</div>${lost?`<p>${pill("Not won: lost, cancelled or No-Bid","bad")}</p>`:""}`; }

/* ----- tender workspace ----- */
const TTABS = [["overview","Register","01"],["decide","Screen & decide","01–02"],["plan","Plan","03"],["clarify","Clarify","04"],["comply","Comply","05–06"],["price","Price","07"],["review","Review & approve","08–09"],["submit","Submit","10"],["evaluate","Evaluate","11"],["close","Hand over & close","12–14"],["people","Stakeholders","M"],["meetings","Meetings","M"]];
function vTender(r){
  const t = S.t[r.id];
  if (!t) return `<div class="empty">${Object.keys(S.t).length ? "That tender is not in the register." : "Loading…"} <a href="#tracker">Back to the tracker</a></div>`;
  const TT = tabsFor(); const tab = TT.some(x => x[0] === S.tab.tender) ? S.tab.tender : TT[0][0];
  const st = tenderStage(t), bs = bidStatus(t), tm = bidTeam(t), lu = lastUpdated(t), na = nextActionOf(t);
  const flags = tenderFlags(t.id);
  const views = {overview:tOverview, decide:tDecide, plan:tPlan, clarify:tClarify, comply:tComply, price:tPrice, review:tReview, submit:tSubmit, evaluate:tEvaluate, close:tClose, people:peoplePanel, meetings:t => meetingTable(list(S.m).filter(m => m.tender === t.id), true) + `<p><button class="btn" data-act="log-meeting" data-tender="${esc(t.id)}"${writable()?"":" disabled"}>Log a meeting for this tender</button></p>`};
  const back = S.from === "pipeline" ? `<a href="#pipeline">Pipeline</a>` : `<a href="#tracker">Tender tracker</a>`;
  return `<div class="head"><div><p class="sub mono">${back} / ${esc(t.id)}${t.ref?" · "+esc(t.ref):""}</p><h1>${esc(t.institution)}</h1><p class="sub">${esc(t.project)} · ${t.ttype?esc(t.ttype)+" · ":""}KES ${fmt(t.budget)} · closes ${t.closeDate?fd(t.closeDate)+" "+esc(ftime(t.closeDate)):"—"}</p></div><div style="text-align:right">${pill(bs, stCls(bs))} ${(() => { const h = bidHealth(t); return h ? `<span class="pill ${healthCls(h.lvl)}" title="${esc(h.why.join("; "))}"><span class="dot ${healthCls(h.lvl)}"></span>${esc(h.lvl)}</span>` : ""; })()} ${OPEN_ST(bs) && bs !== "No-Bid" ? (() => { const w = winChance(t); return `<span class="pill acc" title="${esc("Rule-of-thumb estimate from: " + w.f.join("; "))}">Win est. ${w.p}%</span>`; })() : ""}<div class="small muted" style="margin-top:4px">Bid Manager ${esc(short(tm.bm)||"—")} · updated ${fd(lu)}</div></div></div>
  <div class="card">${stageBar(st.s, st.lost)}${na?`<p class="small" style="margin:10px 0 0"><b>Next action:</b> ${esc(na.text)} ${na.due?(na.due<today()?pill("due "+fd(na.due),"bad"):pill("due "+fd(na.due))):""}</p>`:""}${st.skipped?`<p>${pill("A bid was submitted without a recorded Bid decision","warn")}</p>`:""}${flags.length?`<div style="margin-top:8px">${flags.map(f=>pill(f,"bad")).join(" ")}</div>`:""}</div>
  <div class="tabs" role="tablist">${TT.map(([k,l,n])=>`<button class="tab ${tab===k?"on":""}" role="tab" aria-selected="${tab===k}" data-act="tab" data-scope="tender" data-tab="${k}"><small>${n}</small>${l}</button>`).join("")}</div>
  <div class="card">${views[tab](t, st)}</div>`;
}
function tOverview(t){
  const brief = t.aiBrief ? `<div class="ai-box col"><b>${icon("spark",16)} Claude's summary of the tender document <span class="muted small">(${esc(t.aiSource||"")}, ${fd(t.aiReadAt)})</span></b><p class="small" style="margin:6px 0">${esc(t.aiBrief)}</p>${(t.aiRisks||[]).length?`<p class="small" style="margin:0"><b>Risks to watch:</b></p><ul class="small tight">${t.aiRisks.map(r=>`<li>${esc(r)}</li>`).join("")}</ul>`:""}</div>` : "";
  const reader = S.ai && writable() ? (S.reader.open && S.reader.tid === t.id ? readerCard(t.id) : `<div class="row" style="margin-bottom:12px"><button class="btn ai-btn" data-act="reader-go" data-id="${esc(t.id)}">${icon("spark",16)}${t.aiBrief?"Read the document again":"Read the tender document with Claude"}</button><span class="small muted">Fills empty register fields and adds requirements and mandatory documents.</span></div>`) : "";
  return brief + reader + `<p class="small muted" style="margin-top:0">SOP-01 Tender Register entry. No one works on a tender unless it is logged here; the tracker status above updates itself from what is recorded on each tab.</p>` + form("tender", t.id, [
    {k:"ref",l:"Tender reference number"},{k:"ttype",l:"Tender type",t:"select",o:TTYPES},{k:"category",l:"Category",t:"select",o:CATEGORIES},
    {k:"institution",l:"Procuring entity"},{k:"project",l:"Title",wide:true},{k:"budget",l:"Estimated value (KES)",t:"number"},
    {k:"issueDate",l:"Issue / advert date",t:"date",h:"Starts the bid plan and the lobbying quiet period"},{k:"clarDeadline",l:"Clarification deadline",t:"date"},{k:"preBidDate",l:"Pre-bid meeting",t:"datetime-local"},{k:"siteVisitDate",l:"Site visit",t:"datetime-local"},
    {k:"closeDate",l:"Closing date and time",t:"datetime-local"},{k:"source",l:"Source",t:"select",o:SOURCES},{k:"sourceLink",l:"Source link",ph:"https://…"},{k:"logged",l:"Date logged",t:"date"},
    {k:"lead",l:"Marketing lead",t:"select",o:staffOpts()},{k:"winProb",l:"Win probability %",t:"number"},{k:"lobbyStage",l:"Lobbying stage (marketing)",t:"select",o:LOBBY},
    {k:"nextAction",l:"Next action",wide:true},{k:"nextDue",l:"Next action due",t:"date"},{k:"directorHelp",l:"Help needed from the Director",wide:true,h:"Appears in the weekly tracker summary"}], t);
}
function tDecide(t){
  const sc = screenOf(t), s = scoreOf(t), dec = decisionOf(t), hist = signoffs("dec:"+t.id).filter(e => e.staff);
  const canBM = amBM() && !borderline(s.total) && !s.mand && s.total != null, canDir = myLvl() >= 2;
  const W = S.cfg.scWeights || DEFAULT_CFG.scWeights, crit = (t.sc||{}).crit || {};
  return `<div class="grid g2"><div>
    <h3>Quick screen (SOP-01, 30 minutes)</h3><p class="small muted" style="margin:0 0 8px">Senior Associate. Pass good tenders to the Bid Manager within 24 hours.</p>
    ${form("screen", t.id, [{k:"screen.ict",l:"Is this ICT work we do?",t:"select",o:yn},{k:"screen.eligible",l:"Are we eligible?",t:"select",o:yn},{k:"screen.time",l:"Is there enough time?",t:"select",o:yn},{k:"screen.client",l:"Do we know the client?",t:"select",o:yn},{k:"screen.by",l:"Screened by",t:"select",o:staffOpts()},{k:"screen.date",l:"Screened on",t:"date"}], {screen:{date:today(), by:S.staff?.name||"", ...(t.screen||{})}}, {submit:"Save screen", note: sc.done ? (sc.pass ? "Passed: go to the scorecard." : "Did not pass the screen.") : ""})}
  </div><div>
    <h3>Decision (SOP-02)</h3>
    <div class="small muted">Weighted score out of 5</div><div class="score">${s.total==null?"—":s.total.toFixed(2)}</div>
    <p>${pill(s.band, /^BID/.test(s.band)?"good":/NO-BID/.test(s.band)?"bad":"warn")}</p>
    <p class="small muted">${S.cfg.bidThreshold.toFixed(1)}+ is Bid · ${S.cfg.directorThreshold.toFixed(1)}–${(S.cfg.bidThreshold-0.1).toFixed(1)} goes to the Director · below ${S.cfg.directorThreshold.toFixed(1)} is No-Bid. Any No in Part 1 or 2, or an unresolved knock-out, is No-Bid. Decide within ${S.cfg.decisionDays} working days.</p>
    ${dec ? `<p>${pill(dec.v, isBidDecision(dec)?"good":"bad")} by ${esc(dec.by)} on ${fd(dec.at)}</p>${dec.note?`<p class="small">${esc(dec.note)}</p>`:""}${dec.conditions?`<p class="small"><b>Conditions:</b> ${esc(dec.conditions)}</p>`:""}` : `<p class="muted">No decision recorded.</p>`}
    ${hist.length > 1 ? `<p class="small muted">History: ${hist.map(h => `${esc(h.v)} by ${esc(short(h.name))} ${fd(h.at)}`).join(" · ")}</p>` : ""}
    ${(canBM || canDir) ? `<div class="fld"><label for="dec-note">Reason</label><input id="dec-note" placeholder="Why — recorded in the register and tracker"></div><div class="fld" style="margin-top:8px"><label for="dec-cond">Conditions (for Bid with conditions)</label><input id="dec-cond" placeholder="e.g. JV partner signs teaming agreement by 12 Dec"></div><div class="row" style="margin-top:8px"><button class="btn pri" data-act="decide" data-id="${esc(t.id)}" data-v="Bid">Bid</button><button class="btn" data-act="decide" data-id="${esc(t.id)}" data-v="Bid with conditions">Bid with conditions</button><button class="btn bad" data-act="decide" data-id="${esc(t.id)}" data-v="No-Bid">No-Bid</button></div>` : `<p class="small muted">${amBM() ? (s.total == null ? "Complete the scorecard first." : "This score is borderline or failed a mandatory check: the Director decides.") : "The Bid Manager decides; borderline scores go to the Director. Each decision is a personal sign-off."}</p>`}
  </div></div>
  <div class="sect"><h3>Bid/No-Bid Scorecard (Appendix B)</h3><p class="small muted" style="margin:0 0 8px">Senior Associate drafts; Bid Manager decides. Part 3 counts only if every answer in Parts 1 and 2 is Yes.</p>${writable() ? adviceCard(t) : ""}
  <form data-form="sc" data-id="${esc(t.id)}"><div class="grid g2"><div>
    ${field({k:"sc.p1Elig",l:"Part 1: eligibility and general mandatory requirements met?",t:"select",o:yn,ro:!writable()}, t)}
    <div style="height:10px"></div>${field({k:"sc.p1Tech",l:"Part 1: mandatory technical requirements met?",t:"select",o:yn,ro:!writable()}, t)}
    <div style="height:10px"></div><div class="row">${field({k:"sc.passMark",l:"Part 2: client's technical pass mark %",t:"number",ro:!writable()}, t)}${field({k:"sc.estScore",l:"Our estimated technical score %",t:"number",ro:!writable()}, t)}</div>
    <div style="height:10px"></div>${field({k:"sc.knockouts",l:"Knock-out items (mandatory requirements we cannot meet before closing)",t:"textarea",ro:!writable()}, t)}
    ${field({k:"sc.partner",l:"A partner or joint venture closes every knock-out gap",t:"checkbox",flat:true,ro:!writable()}, t)}
    <div style="height:10px"></div>${field({k:"sc.techStaff",l:"Technical team confirmed the right staff are free for the project period",t:"checkbox",flat:true,ro:!writable()}, t)}
  </div><div>
    <h3 style="margin-bottom:6px">Part 3: weighted score</h3>
    ${SC_CRIT.map(c => `<div class="crit"><div>${esc(c.l)}</div><span class="small muted num">${num(W[c.k])}%</span><select name="sc.crit.${c.k}" aria-label="${esc(c.l)} score"${writable()?"":" disabled"}><option value=""></option>${[1,2,3,4,5].map(n=>`<option value="${n}"${num(crit[c.k])===n?" selected":""}>${n} ${["","poor","weak","fair","good","excellent"][n]}</option>`).join("")}</select></div>`).join("")}
    ${s.weightSum !== 100 ? `<p class="small" style="color:var(--bad)">Weights add up to ${s.weightSum}%, not 100%. Fix them under Policy & staff.</p>` : ""}
  </div></div><div class="actions" style="margin-top:12px">${writable()?`<button class="btn pri" type="submit">Save scorecard</button>`:""}</div></form></div>`;
}
function tPlan(t){
  const b = t.bid || {}, plan = bidPlan(t), tm = bidTeam(t), ms = b.ms || {};
  const msFields = plan ? plan.filter(r => !r.auto).map(r => ({k:"bid.ms."+r.k, l:r.l, t:"date", h:`Target ${fd(r.due)} · ${r.state}`, hc: r.state === "Overdue" || r.state === "Done late" ? "bad" : r.state === "Done" ? "good" : ""})) : [];
  return `<p class="small muted" style="margin-top:0">SOP-03. Straight after a Bid decision: folder, compliance matrix, bid plan and kick-off. Milestones are worked backwards from the closing date.</p>
  ${plan ? `<div class="tbl" style="margin-bottom:16px"><table><thead><tr><th>Milestone</th><th>Target</th><th>Done</th><th>Status</th></tr></thead><tbody>${plan.map(r => `<tr><td>${esc(r.l)}</td><td class="small">${fd(r.due)}</td><td class="small">${fd(r.done)}</td><td>${pill(r.state, r.state==="Done"?"good":r.state==="Overdue"||r.state==="Done late"?"bad":"")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="banner warn" style="margin-bottom:12px">Enter the issue date and closing date on the Register tab to build the bid plan.</div>`}
  ${form("bidpart", t.id, [
    {k:"bid.team.bm",l:"Bid Manager",t:"select",o:staffOpts()},{k:"bid.team.senior",l:"Senior Associate",t:"select",o:staffOpts()},{k:"bid.team.junior",l:"Junior Associate",t:"select",o:staffOpts()},{k:"bid.team.tech",l:"Technical Lead",t:"select",o:staffOpts()},
    {k:"bid.folderLink",l:"Bid folder link (SharePoint)",ph:"https://…",h:"Standard folders 01–08: " + FOLDERS.map(f=>f.slice(3)).join(", ")},{k:"bid.kickoffDate",l:"Kick-off meeting held on",t:"date",h:"Moves the tracker to In Preparation"},
    {k:"bid.winThemes",l:"Win themes (main selling points)",t:"textarea",wide:true},{k:"bid.risks",l:"Risks and how we handle them",t:"textarea",wide:true}].concat(msFields), {...t, bid:{...b, team:tm, ms}}, {submit:"Save plan"})}`;
}
function tClarify(t){ return `<p class="small muted" style="margin-top:0">SOP-04. From receiving the tender until the clarification deadline${t.clarDeadline?` (${fd(t.clarDeadline)}; send questions by ${fd(addDays(t.clarDeadline,-S.cfg.clarBufferDays))})`:""}. If the client does not answer, state our assumptions in the proposal.</p>` + (writable() ? clarCard(t) : "") + itemPanel(t,"clar") + itemPanel(t,"act"); }
function tComply(t){
  const dc = docCheck(t), red = approval(`docs:${t.id}:red`, isBM), fin = approval(`docs:${t.id}:final`, isBM);
  const extra = `<div class="row" style="margin-bottom:8px">${dc.rows.length ? (dc.all ? pill("All documents checked, signed and valid","good") : pill(`${dc.bad} document(s) not ready`,"bad")) : ""}${writable() && !dc.rows.length ? `<button class="btn sm" data-act="add-typical" data-id="${esc(t.id)}">Add the typical documents list</button>` : ""}</div>`;
  const b = t.bid || {};
  return `<p class="small muted" style="margin-top:0">SOP-05 and SOP-06. Comply first, impress second: a bid that fails a mandatory requirement scores zero. Never change the client's forms.</p>` + itemPanel(t,"req") + itemPanel(t,"doc",extra)
  + `<div class="sect"><h3>Bid Manager sign-off of the checklist</h3>${sigLine("At the Red Team review", red, sigBtn("doc-sign","Sign off checklist", amBM() && dc.all, amBM() ? "Every document must be checked, signed and valid first." : "Bid Manager signs.", `data-id="${esc(t.id)}" data-k="red"`))}${sigLine("At final assembly", fin, sigBtn("doc-sign","Sign off checklist", amBM() && dc.all, amBM() ? "Every document must be checked, signed and valid first." : "Bid Manager signs.", `data-id="${esc(t.id)}" data-k="final"`))}</div>
  <div class="sect"><h3>Technical proposal (SOP-06)</h3>${form("bidpart", t.id, [{k:"bid.techLink",l:"Technical proposal link (folder 04)",ph:"https://…"},{k:"bid.techConfirmed",l:"Bid Manager confirmed with the technical team that every commitment can be delivered",t:"checkbox"},{k:"bid.techNotes",l:"Solution notes, assumptions and exclusions",t:"textarea",wide:true,h:"Answer every requirement in five parts: what was asked, what we will do, how, who, and proof."}], t, {submit:"Save"})}</div>`;
}
function tPrice(t){
  if (!canSeePrice(t)) return `<div class="empty">Pricing is shared only with the Director, the Bid Manager, Finance and the Associates named on this bid.</div>`;
  const pi = priceInfo(t), b = t.bid || {}, bm = arithOf(t,"bm"), sa = arithOf(t,"sa");
  const extra = `<p class="small" style="margin:0 0 8px">Total cost <b>KES ${fmt(costTotal(t.id))}</b></p>`;
  return `<p class="small muted" style="margin-top:0">SOP-07. Bid Manager prices; Senior Associate checks the arithmetic independently. Only the Director may change the approved price.</p>
  <div class="kpis"><div class="kpi"><div class="l">Bid price ex-VAT</div><div class="v">${pi.price?kes(pi.price):"—"}</div></div><div class="kpi"><div class="l">Cost</div><div class="v">${pi.cost?kes(pi.cost):"—"}</div></div><div class="kpi"><div class="l">Margin</div><div class="v">${pi.margin==null?"—":pct(pi.margin,1)}</div><div class="s">target ${pct(S.cfg.targetMargin)}</div></div><div class="kpi"><div class="l">Against budget</div><div class="v">${pi.price&&num(t.budget)?pct(pi.price/num(t.budget)):"—"}</div><div class="s">of KES ${kes(t.budget)}</div></div></div>`
  + itemPanel(t,"cost",extra)
  + `<div class="sect"><h3>Price and commercial terms</h3>${form("bidpart", t.id, [{k:"bid.price",l:"Bid price ex-VAT, from the client's schedule (KES)",t:"number"},{k:"bid.currency",l:"Currency",t:"select",o:["KES","USD","EUR","Other"]},{k:"bid.taxTreatment",l:"Tax treatment",t:"select",o:["VAT 16% added","VAT inclusive","Zero-rated / exempt","As per tender"]},{k:"bid.validityDays",l:"Bid validity (days)",t:"number"},{k:"bid.competitorEstimate",l:"Estimated competitor price (KES)",t:"number"},{k:"bid.priceLink",l:"Completed price schedules (folder 05)",ph:"https://…"},{k:"bid.paymentPlan",l:"Payment plan and milestones",t:"textarea",wide:true},{k:"bid.priceAssumptions",l:"Technical assumptions behind the price (infrastructure, client licences, one-off vs recurring, warranty, exclusions)",t:"textarea",wide:true}], t, {submit:"Save price"})}</div>
  <div class="sect"><h3>Arithmetic checks (two independent)</h3><p class="small muted" style="margin:0 0 6px">Line totals, sub-totals, taxes and grand total; amounts in words match figures. A price change voids both checks.</p>${sigLine("Bid Manager check", bm, sigBtn("arith","Record my check", amBM() && pi.price, amBM() ? "Enter the price first." : "Bid Manager checks.", `data-id="${esc(t.id)}" data-k="bm"`))}${sigLine("Senior Associate independent check", sa, sigBtn("arith","Record my check", amRole("Senior Associate") && pi.price && (!bm || bm.name !== S.staff?.name), amRole("Senior Associate") ? "Enter the price first." : "A Senior Associate checks.", `data-id="${esc(t.id)}" data-k="sa"`))}</div>`;
}
function approvalPrereqs(t){
  const dec = decisionOf(t), b = t.bid || {}, pi = priceInfo(t), bm = arithOf(t,"bm"), sa = arithOf(t,"sa");
  return [
    ["Bid decision recorded", isBidDecision(dec)],
    ["Red Team review done", !!(b.ms||{}).red],
    ["No open critical or major review issues", reviewOpen(t.id).length === 0],
    ["Mandatory documents signed off at Red Team", !!approval(`docs:${t.id}:red`, isBM)],
    ["Price entered", pi.price > 0],
    ["Both arithmetic checks on the current price", !!(bm && !bm.stale && sa && !sa.stale)],
    ["Technical team confirmed delivery", !!b.techConfirmed]];
}
function tReview(t){
  const pre = approvalPrereqs(t), ok = pre.every(p => p[1]), legal = approval("legal:"+t.id, isLegal), ap = approvalOf(t), pi = priceInfo(t), b = t.bid || {};
  return `<p class="small muted" style="margin-top:0">SOP-08 Red Team at 75% of the time, then SOP-09 approval at 90%. No bid is submitted without recorded approval.</p>`
  + itemPanel(t,"rev")
  + `<div class="sect"><h3>Approval (SOP-09)</h3><div class="grid g2"><div>${pre.map(p => `<div class="gate"><span>${esc(p[0])}</span>${pill(p[1]?"Done":"Missing", p[1]?"good":"bad")}</div>`).join("")}
    ${sigLine("Legal / contracts review", legal, sigBtn("legal","Record legal review", amRole("Legal Reviewer"), "Legal / Contracts Reviewer signs. Recommended before approval.", `data-id="${esc(t.id)}"`))}</div>
    <div>${ap ? `<p>${pill(ap.stale ? "Approval void: price changed" : "Approved", ap.stale ? "bad" : "good")} by ${esc(ap.name)} on ${fd(ap.at)}<br><span class="small">Approved price KES ${fmt(ap.price)} · signatory ${esc(ap.signatory||"—")}</span></p>` : `<p class="muted">Not approved yet.</p>`}
    ${myLvl() >= 2 && (!ap || ap.stale) ? (ok ? `<div class="fld"><label for="appr-sig">Authorised signatory</label><select id="appr-sig">${staffOpts(2).map(n=>`<option>${esc(n)}</option>`).join("")}</select></div><p class="small">You approve the price of <b>KES ${fmt(pi.price)}</b> ex-VAT, the commitments, the tender security and the signatory.${legal?"":" Legal review is not recorded yet."}</p><button class="btn pri" data-act="approve-bid" data-id="${esc(t.id)}">Approve bid as ${esc(short(me().name))}</button>` : `<p class="small muted">Complete every item on the left first.</p>`) : (myLvl() < 2 ? `<p class="small muted">The Director approves.</p>` : "")}
    </div></div></div>`;
}
function tSubmit(t){
  const b = t.bid || {}, fin = b.final || {}, dc = docCheck(t), ap = approvalOf(t), bm = arithOf(t,"bm"), sa = arithOf(t,"sa"), sig = approval("final:"+t.id, isBM);
  const auto = {c4: dc.all, c7: !!(bm && !bm.stale && sa && !sa.stale), c12: !!(ap && !ap.stale), c13: !!(b.submittedAt && safeUrl(b.receipt)), c14: true};
  const manualDone = FINAL_CHECKS.filter(c => !c[2]).every(c => fin[c[0]]), allDone = manualDone && ["c4","c7","c12"].every(k => auto[k]);
  const ot = onTime(t);
  return `<p class="small muted" style="margin-top:0">SOP-10. Submit at least ${S.cfg.submitBufferH} hours before closing; upload online at least 24 hours early. Late bids are rejected.</p>
  <form data-form="final" data-id="${esc(t.id)}"><h3 style="margin-bottom:8px">Final Submission Checklist (Appendix C)</h3><div class="checks">${FINAL_CHECKS.map(([k,l,isAuto]) => isAuto ? `<div class="fld chk flat">${pill(auto[k]?"✓":"—", auto[k]?"good":"bad")}<span class="small">${esc(l)} <span class="muted">(automatic)</span></span></div>` : field({k:"bid.final."+k, l, t:"checkbox", flat:true, ro:!writable()}, t)).join("")}</div>
  <div class="actions" style="margin-top:12px">${writable()?`<button class="btn pri" type="submit">Save checklist</button>`:""}</div></form>
  <div class="sect">${sigLine("Bid Manager signs off the checklist", sig, sigBtn("final-sign","Sign off final checklist", amBM() && allDone, amBM() ? "Tick every item first (approval, documents and arithmetic are automatic)." : "Bid Manager signs.", `data-id="${esc(t.id)}"`))}</div>
  <div class="sect"><h3>Submission record</h3>${ot===false?`<div class="banner warn" style="margin-bottom:8px">Submitted less than ${S.cfg.submitBufferH} hours before closing.</div>`:""}${b.submittedAt && !ap ? `<div class="banner warn" style="margin-bottom:8px">Recorded as submitted without Director approval. This is a control flag.</div>` : ""}
  ${form("bidpart", t.id, [{k:"bid.method",l:"Method",t:"select",o:["Hard copy","E-procurement portal","Email","Hard copy and portal"]},{k:"bid.submittedAt",l:"Submitted on",t:"datetime-local"},{k:"bid.receipt",l:"Official receipt link",ph:"https://… stamped receipt or portal acknowledgement",h:"Required before the bid counts as submitted"},{k:"bid.submittedBy",l:"Submitted by",t:"select",o:staffOpts()},{k:"bid.archiveLink",l:"Exact copy of the submission (folder 07)",ph:"https://…"},{k:"bid.securityRequired",l:"Tender security submitted",t:"checkbox"},{k:"bid.securityAmount",l:"Tender security amount (KES)",t:"number"},{k:"bid.securityExpiry",l:"Tender security expiry",t:"date"}], t, {submit:"Save submission"})}</div>`;
}
function tEvaluate(t){
  const b = t.bid || {}, exp = b.submittedAt && has(b.validityDays) ? addDays(b.submittedAt, num(b.validityDays)) : "";
  return `<p class="small muted" style="margin-top:0">SOP-11. During evaluation, contact the client only through official channels. Never contact evaluators directly.${exp?` Bid validity expires <b>${fd(exp)}</b>.`:""}</p>
  ${form("bidpart", t.id, [{k:"bid.openingDate",l:"Tender opening",t:"date"},{k:"bid.openingNotes",l:"Opening record: bidders present, prices read out, irregularities",t:"textarea",wide:true},{k:"bid.evalStage",l:"Evaluation stage",t:"select",o:["Preliminary / mandatory","Technical","Financial","Post-qualification","Due diligence","Award recommended"]},{k:"bid.expectedAward",l:"Expected award date",t:"date"},{k:"bid.validityExtended",l:"Validity extended to",t:"date"},{k:"bid.rank",l:"Our rank",t:"number"},
    {k:"bid.result",l:"Result",t:"select",o:["Won","Lost","Cancelled","Non-responsive"]},{k:"bid.letterDate",l:"Award or regret letter date",t:"date",h:"Ends the lobbying quiet period"},{k:"bid.lostReason",l:"Main reason lost",t:"select",o:["Price","Technical score","Non-responsive document","Relationship / incumbent","Tender cancelled","Other"]},{k:"bid.resultReason",l:"Evaluation results and reasons given",t:"textarea",wide:true},
    {k:"bid.winningPrice",l:"Winning price (KES)",t:"number"},{k:"bid.securityReturned",l:"Tender security released on",t:"date"},{k:"bid.reviewSought",l:`Review sought at PPARB${b.letterDate?` (window to ${fd(addDays(b.letterDate,S.cfg.reviewDays))})`:""}`,t:"select",o:["No","Under consideration","Filed"]}], t, {submit:"Save evaluation"})}`
  + itemPanel(t,"act");
}
function tClose(t, st){
  const b = t.bid || {}, h = b.handover || {}, ack = handoverAck(t), done = completion(t), comp = b.completion || {}, lt = approval("letters:"+t.id, isSA), ls = b.lessons || {};
  const won = b.result === "Won";
  const deal = list(S.d).find(d => d.tender === t.id);
  const allH = HANDOVER.every(([k]) => h[k]);
  return `<p class="small muted" style="margin-top:0">SOP-12 to SOP-14. Our work ends when the technical team acknowledges the Handover Pack. After that we only collect the completion documents and keep the tracker current.</p>
  ${won ? `<div class="sect"><h3>Contract (SOP-12)</h3>${form("bidpart", t.id, [{k:"bid.contract.no",l:"Contract number"},{k:"bid.contract.signedDate",l:"Signed by the Director on",t:"date"},{k:"bid.contract.start",l:"Start date",t:"date"},{k:"bid.contract.end",l:"End date",t:"date"},{k:"bid.contract.securityProvided",l:"Performance security provided",t:"checkbox"},{k:"bid.contract.link",l:"Signed contract link",ph:"https://…"}], t, {submit:"Save contract details"})}
  ${admin() ? (deal ? `<p class="small">Finance contract record <a class="mono" href="#deal-${esc(deal.id)}">${esc(deal.id)}</a> · ${dealSigned(deal) ? pill("Signed after standstill","good") : pill("Not yet signed / filed","warn")}</p>` : `<p class="small muted">No Finance contract record yet.</p><button class="btn" data-act="new-deal" data-tender="${esc(t.id)}">Open Finance contract record</button>`) : ""}</div>
  <div class="sect"><h3>Handover Pack</h3><form data-form="handover" data-id="${esc(t.id)}"><div class="checks">${HANDOVER.map(([k,l]) => field({k:"bid.handover."+k,l,t:"checkbox",flat:true,ro:!writable()}, t)).join("")}</div><div class="row" style="margin-top:10px">${field({k:"bid.handover.meetingDate",l:"Handover meeting held on",t:"date",ro:!writable()}, t)}${field({k:"bid.handover.link",l:"Handover Pack link",ph:"https://…",ro:!writable()}, t)}</div><div class="actions" style="margin-top:10px">${writable()?`<button class="btn pri" type="submit">Save handover</button>`:""}</div></form>
  ${sigLine("Technical team lead acknowledges receipt", ack, sigBtn("tech-ack","Acknowledge Handover Pack", amRole("Technical Lead") && allH && h.meetingDate, amRole("Technical Lead") ? "Every item and the meeting date must be recorded first." : "The Technical Lead acknowledges in writing.", `data-id="${esc(t.id)}"`))}</div>
  <div class="sect"><h3>Completion Certificate and Recommendation Letter (SOP-13)</h3>
  ${done ? `<p class="small">Completion confirmed by ${esc(done.name)} on ${fd(done.at)}: completed ${fd(done.date)}. ${esc(done.scope||"")}</p>` : (amRole("Technical Lead") && ack ? `<div class="row"><div class="fld"><label for="comp-date">Completion date</label><input id="comp-date" type="date" value="${today()}"></div><div class="fld" style="flex:1"><label for="comp-scope">Scope delivered and acceptance evidence</label><input id="comp-scope"></div><button class="btn" data-act="tech-done" data-id="${esc(t.id)}">Confirm project complete</button></div>` : `<p class="small muted">The Technical Lead confirms completion here (go-live and acceptance done, or final milestone met).</p>`)}
  ${form("bidpart", t.id, [{k:"bid.completion.requestSent",l:"Request letter sent (signed by the Director)",t:"date",h:`Follow up every ${S.cfg.followUpDays} days; escalate after ${S.cfg.escalateDays}. Log each follow-up as "Completion follow-up" on the Evaluate tab.`},{k:"bid.completion.certDate",l:"Completion Certificate received",t:"date"},{k:"bid.completion.recDate",l:"Recommendation Letter received",t:"date"},{k:"bid.completion.link",l:"Scanned letters link",ph:"https://…"}], t, {submit:"Save"})}
  ${sigLine("Senior Associate checked both letters (name, contract, value, dates, scope; signed, stamped, on letterhead)", lt, sigBtn("letters","Record my check", amRole("Senior Associate") && comp.certDate && comp.recDate, amRole("Senior Associate") ? "Record both letters first." : "A Senior Associate checks.", `data-id="${esc(t.id)}"`))}
  <p class="small muted">Never alter, backdate or invent any certificate or letter.</p></div>` : `<p class="muted">Handover and completion apply once the result is Won.</p>`}
  <div class="sect"><h3>Lessons learned (SOP-14)</h3>${form("bidpart", t.id, [{k:"bid.lessons.date",l:"Lessons-learned session held",t:"date",h:"Within 2 weeks of the result. Closes the tender in the tracker."},{k:"bid.debrief",l:"Client debrief requested",t:"checkbox"},{k:"bid.lessons.worked",l:"What worked",t:"textarea",wide:true},{k:"bid.lessons.didnt",l:"What did not work (delays, quality issues)",t:"textarea",wide:true},{k:"bid.lessons.competitor",l:"Scores, ranking, winning price and competitor information",t:"textarea",wide:true}], t, {submit:"Save lessons"})}</div>`;
}

function peoplePanel(t){
  const ppl = list(S.sh).filter(p => p.institution === t.institution);
  const rows = ppl.map(p => { const last = list(S.m).filter(m => S.t[m.tender]?.institution === t.institution && m.contact && p.name && m.contact.toLowerCase() === p.name.toLowerCase() && meetingEval(m).valid).map(m=>m.date).sort().at(-1);
    return `<tr><td><b>${esc(p.name)}</b><br><span class="small muted">${esc(p.designation)}</span></td><td>${esc(p.role)}</td><td>${pill(p.influence||"—", p.influence==="High"?"acc":"")}</td><td>${pill(p.stance||"Unknown", p.stance==="Champion"?"good":p.stance==="Opposed"?"bad":p.stance==="Supportive"?"info":"")}</td><td class="small">${esc(short(p.owner))}</td><td class="small">${last?fd(last):"—"}</td><td class="small">${fd(p.nextContact)}</td><td>${writable()?`<button class="btn sm bad" data-act="del" data-coll="stakeholders" data-id="${esc(p.id)}">Remove</button>`:""}</td></tr>`; }).join("");
  return `<p class="small muted" style="margin-top:0">Marketing's account plan for ${esc(t.institution)}. ${ppl.some(p => p.stance === "Champion") ? "" : "<b>No champion identified yet.</b>"} Business details only (Data Protection Act, 2019). No contact with evaluators outside official channels.</p>
  <div class="tbl"><table><thead><tr><th>Person</th><th>Role in decision</th><th>Influence</th><th>Stance</th><th>Owner</th><th>Last verified meeting</th><th>Next contact</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="8" class="empty">No stakeholders mapped yet.</td></tr>`}</tbody></table></div>
  <h3 style="margin:16px 0 8px">Add a stakeholder</h3>${form("stakeholder", t.id, [
    {k:"name",l:"Name"},{k:"designation",l:"Designation"},{k:"role",l:"Role in decision",t:"select",o:["Accounting Officer / CEO","User department head","ICT head","Head of procurement","Finance head","Board member","Other"]},
    {k:"influence",l:"Influence",t:"select",o:["High","Medium","Low"]},{k:"stance",l:"Stance",t:"select",o:["Champion","Supportive","Neutral","Opposed","Unknown"]},
    {k:"owner",l:"Relationship owner",t:"select",o:staffOpts()},{k:"nextContact",l:"Next planned contact",t:"date"}], {}, {submit:"Add stakeholder"})}`;
}

/* ----- tender tracker (SOP-15) ----- */
function trackerRows(){
  const q = S.tf.q.toLowerCase();
  return list(S.t).filter(visibleTender).map(t => ({t, s:bidStatus(t)})).filter(({t,s}) => {
    if (q && !(t.id+" "+t.institution+" "+t.project+" "+(t.ref||"")).toLowerCase().includes(q)) return false;
    if (S.tf.status === "open") return OPEN_ST(s) && (s !== "Under Review" || (t.closeDate && days(today(), t.closeDate) >= 0) || t.screen);
    if (S.tf.status === "all") return true;
    return s === S.tf.status;
  }).sort((a,b) => (a.t.closeDate||"9999").localeCompare(b.t.closeDate||"9999"));
}
function vTracker(){
  const all = list(S.t).map(t => ({t, s:bidStatus(t)}));
  const counts = {}; all.forEach(x => counts[x.s] = (counts[x.s]||0)+1);
  const rows = trackerRows();
  const body = rows.map(({t,s}) => { const na = nextActionOf(t), lu = lastUpdated(t), dd = t.closeDate ? days(today(), t.closeDate) : null, tm = bidTeam(t);
    const h = bidHealth(t), wc = OPEN_ST(s) && s !== "No-Bid" ? winChance(t) : null;
    return `<tr class="click" data-go="#tender-${esc(t.id)}" data-from="tracker"><td class="mono">${esc(t.id)}<br><span class="muted">${esc(t.ref||"")}</span></td><td><b>${esc(t.institution)}</b><br><span class="small muted">${esc(t.project)}</span></td><td class="num">${fmt(t.budget)}</td><td class="small">${t.closeDate?fd(t.closeDate):"—"}${dd!=null&&dd>=0&&OPEN_ST(s)&&!(t.bid&&t.bid.submittedAt)?"<br>"+pill(dd+" days", dd<=2?"bad":dd<=7?"warn":""):""}</td><td>${pill(s, stCls(s))}</td><td class="small">${h?`<span title="${esc(h.why.join("; ")||"All milestones on time")}"><span class="dot ${healthCls(h.lvl)}"></span>${esc(h.lvl)}</span><div class="bar" style="margin-top:6px" title="${Math.round(h.progress*100)}% of milestones done"><i style="width:${Math.round(h.progress*100)}%"></i></div>`:`<span class="muted">—</span>`}</td><td class="num small" title="${esc(wc?wc.f.join("; "):"")}">${wc?wc.p+"%":"—"}</td><td class="small">${esc(short(tm.bm))}</td><td class="small">${na?esc(na.text)+(na.due?"<br>"+(na.due<today()?pill(fd(na.due),"bad"):`<span class="muted">${fd(na.due)}</span>`):""):`<span class="muted">—</span>`}</td><td class="small">${fd(lu)}${lu && OPEN_ST(s) && days(lu, today()) > 7 ? "<br>"+pill("stale","warn") : ""}</td></tr>`; }).join("");
  const brief = S.brief || {};
  const briefCard = (brief.busy || brief.text || brief.error) ? `<div class="card brief"><div class="row" style="justify-content:space-between"><h2>${icon("spark")} Weekly brief for the Director</h2><span class="row">${brief.busy?`<button class="btn sm" data-act="brief-stop">Stop</button>`:`<button class="btn sm" data-act="brief-copy">Copy</button><button class="btn sm" data-act="brief-go">Rewrite</button><button class="icon-btn" data-act="brief-close" aria-label="Close">${icon("x",16)}</button>`}</span></div><div id="brief-out" class="ai-draft small">${brief.text?md(brief.text):`<span class="ai-wait">${icon("spark",14)} Claude is writing the brief from the live tracker…</span>`}</div>${brief.error?`<p class="small" style="color:var(--bad)">${esc(brief.error)}</p>`:""}<p class="small muted" style="margin:8px 0 0">Check it before sending. Written from the register as it stands now.</p></div>` : "";
  return `<div class="head"><div><h1>Tender tracker</h1><p class="sub">SOP-15 · the GreenCom Tender Lobbying Tracker. Status updates itself as each SOP step is recorded, so it always matches the Tender Register.</p></div><div class="row">${S.ai&&(isExec()||amBM())?`<button class="btn ai-btn" data-act="brief-go">${icon("spark",16)}Write weekly brief</button>`:""}${S.ai?`<button class="btn ai-btn" data-act="reader-go">${icon("spark",16)}Read a tender</button>`:""}${isExec()||amBM()?`<button class="btn" data-act="dl-weekly">Weekly summary (CSV)</button><button class="btn" data-act="dl-register">Register (CSV)</button>`:""}<button class="btn pri" data-act="new-tender"${writable()?"":" disabled"}>Log a tender</button></div></div>
  ${S.reader.open ? readerCard(null) : ""}${briefCard}
  <div class="row">${["Under Review","Bid","Bid with conditions","In Preparation","In Review","Approved","Submitted","Under Evaluation","Won","Contract Signed – Handed Over","Completed","Lost","No-Bid","Closed"].filter(s => counts[s]).map(s => `<button class="btn sm" data-act="tf" data-v="${esc(s)}">${esc(s)} · ${counts[s]}</button>`).join("")}</div>
  <div class="row"><input id="tf-q" placeholder="Search entity, title, ID or reference" value="${esc(S.tf.q)}" style="max-width:320px" aria-label="Search tracker"><select id="tf-status" aria-label="Status" style="max-width:240px"><option value="open"${S.tf.status==="open"?" selected":""}>Open tenders</option><option value="all"${S.tf.status==="all"?" selected":""}>All tenders</option>${TRACKER.map(s=>`<option${S.tf.status===s?" selected":""}>${esc(s)}</option>`).join("")}</select></div>
  <div class="tbl"><table><thead><tr><th>ID / ref</th><th>Entity · title</th><th class="num">Value KES</th><th>Closing</th><th>Status</th><th>Bid health</th><th class="num">Win est.</th><th>Bid Manager</th><th>Next action</th><th>Last updated</th></tr></thead><tbody id="tr-body">${body || `<tr><td colspan="10" class="empty">No tenders in this view.</td></tr>`}</tbody></table></div>
  <p class="small muted">The tracker is confidential: share it only with the Director and the bid team. All client contact must go through official channels.</p>`;
}

/* ----- KPIs (SOP-14) ----- */
const qOf = d => { const s = dOnly(d); return s ? s.slice(0,4) + "-Q" + (Math.floor((+s.slice(5,7)-1)/3)+1) : ""; };
function qRange(q){ const y = +q.slice(0,4), n = +q.slice(-1); const s = `${y}-${String((n-1)*3+1).padStart(2,"0")}-01`; const e = new Date(Date.UTC(y, n*3, 0)).toISOString().slice(0,10); return [s,e]; }
function bidKpis(q){
  const [s,e] = qRange(q), inQ = d => { d = dOnly(d); return d && d >= s && d <= e; };
  const T = list(S.t), subs = T.filter(t => t.bid && inQ(t.bid.submittedAt));
  const res = T.filter(t => t.bid && inQ(t.bid.letterDate) && ["Won","Lost","Non-responsive"].includes(t.bid.result));
  const won = res.filter(t => t.bid.result === "Won"), val = t => num(t.bid.price || t.budget);
  const compLoss = res.filter(t => t.bid.result === "Non-responsive" || t.bid.lostReason === "Non-responsive document").length;
  const prep = subs.filter(t => t.issueDate || t.logged).map(t => days(t.issueDate || t.logged, t.bid.submittedAt));
  const ot = subs.filter(t => onTime(t) === true).length, otKnown = subs.filter(t => onTime(t) != null).length;
  const margins = subs.map(t => priceInfo(t).margin).filter(m => m != null);
  const completed = T.filter(t => { const c = completion(t); return c && inQ(c.date || c.at); });
  const withLetters = completed.filter(t => lettersOk(t)).length;
  const ev = [];
  T.forEach(t => { const b = t.bid || {}; if (b.submittedAt && b.submittedRecordedAt && inQ(b.submittedAt)) ev.push(wdays(b.submittedAt, b.submittedRecordedAt)); if (b.letterDate && b.resultRecordedAt && inQ(b.letterDate)) ev.push(wdays(b.letterDate, b.resultRecordedAt)); items(t.id,"act").forEach(a => { if (inQ(a.date) && a.createdAt) ev.push(wdays(a.date, a.createdAt)); }); });
  const acc = ev.filter(x => x != null && x <= 1).length;
  return [
    ["Bids submitted", String(subs.length), ""],
    ["Win rate by number", res.length ? pct(won.length/res.length) : "—", `${won.length} won of ${res.length} decided`],
    ["Win rate by value", res.length ? pct(won.reduce((a,t)=>a+val(t),0) / Math.max(1,res.reduce((a,t)=>a+val(t),0))) : "—", `KES ${kes(won.reduce((a,t)=>a+val(t),0))} won`],
    ["Compliance losses", String(compLoss), "lost because of non-compliance"],
    ["Preparation time", prep.length ? Math.round(prep.reduce((a,x)=>a+x,0)/prep.length) + " days" : "—", "average, issue to submission"],
    ["On-time submission", otKnown ? pct(ot/otKnown) : "—", `${ot} of ${otKnown} at least ${S.cfg.submitBufferH} h before closing`],
    ["Margin", margins.length ? pct(margins.reduce((a,x)=>a+x,0)/margins.length,1) : "—", `plan ${pct(S.cfg.targetMargin)}`],
    ["Track record", completed.length ? `${withLetters} / ${completed.length}` : "—", "projects completed with both letters"],
    ["Tracker accuracy", ev.length ? pct(acc/ev.length) : "—", `${acc} of ${ev.length} updates within one working day`]];
}
function vKpis(){
  const qs = [...new Set(list(S.t).flatMap(t => [qOf(t.bid && t.bid.submittedAt), qOf(t.bid && t.bid.letterDate)]).filter(Boolean).concat([qOf(today())]))].sort().reverse();
  const q = S.quarter || qOf(today()), k = bidKpis(q);
  const lost = list(S.t).filter(t => t.bid && t.bid.result === "Lost"); const reasons = {}; lost.forEach(t => { const r = t.bid.lostReason || "No reason logged"; reasons[r] = (reasons[r]||0)+1; });
  return `<div class="head"><div><h1>Bid KPIs</h1><p class="sub">SOP-14 · reported to the Director every quarter, worked out from the Tender Register and tracker</p></div><div class="row"><label for="kpi-q" class="small muted">Quarter</label><select id="kpi-q" style="max-width:140px">${qs.map(x=>`<option${x===q?" selected":""}>${x}</option>`).join("")}</select><button class="btn" data-act="dl-kpis">Download (CSV)</button></div></div>
  <div class="kpis">${k.map(([l,v,s]) => `<div class="kpi"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join("")}</div>
  ${Object.keys(reasons).length?`<div class="card"><h3>Why we lose (all time)</h3><div class="row" style="margin-top:8px">${Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([r,n])=>pill(`${r}: ${n}`,"info")).join("")}</div></div>`:""}`;
}

/* ----- past experience (SOP-13, Appendix E) ----- */
function vExperience(){
  const auto = list(S.t).filter(t => completion(t)).map(t => { const b = t.bid || {}, c = b.completion || {}, d = list(S.d).find(x => x.tender === t.id) || {}, done = completion(t);
    return {client:t.institution, project:t.project, value:d.value || b.price || t.budget, start:d.start||"", end:done.date||"", cert:c.certDate||"", rec:c.recDate||"", link:c.link||"", ok:lettersOk(t), tid:t.id}; });
  const man = list(S.exp).map(x => ({...x, manual:true}));
  const rows = auto.concat(man).sort((a,b) => String(b.end||"").localeCompare(String(a.end||"")));
  const ed = S.editExp ? S.exp[S.editExp] : null;
  return `<div class="head"><div><h1>Past Experience Register</h1><p class="sub">SOP-13 · completed projects with completion certificates and recommendation letters. Use it first when writing the "similar experience" sections of new bids.</p></div><button class="btn" data-act="dl-exp">Download (CSV)</button></div>
  <div class="tbl"><table><thead><tr><th>Client</th><th>Project</th><th class="num">Value KES</th><th>Start</th><th>Completed</th><th>Certificate</th><th>Recommendation</th><th>Letters</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.client)}</b></td><td class="small">${r.tid?`<a href="#tender-${esc(r.tid)}">${esc(r.project)}</a>`:esc(r.project)}</td><td class="num">${fmt(r.value)}</td><td class="small">${fd(r.start)}</td><td class="small">${fd(r.end)}</td><td class="small">${fd(r.cert)}</td><td class="small">${fd(r.rec)}</td><td class="small">${link(r.link,"Open")} ${r.manual?pill("pre-system"):r.ok?pill("checked","good"):pill("awaiting","warn")}</td><td>${r.manual&&writable()?`<button class="btn sm" data-act="exp-edit" data-id="${esc(r.id)}">Edit</button>`:""}</td></tr>`).join("") || `<tr><td colspan="9" class="empty">No completed projects yet. Add earlier projects below.</td></tr>`}</tbody></table></div>
  <div class="card"><h2>${ed?"Edit project":"Add an earlier project"}</h2>${form("exp", S.editExp||"", [{k:"client",l:"Client"},{k:"project",l:"Project",wide:true},{k:"value",l:"Contract value (KES)",t:"number"},{k:"start",l:"Start date",t:"date"},{k:"end",l:"Completion date",t:"date"},{k:"cert",l:"Completion Certificate date",t:"date"},{k:"rec",l:"Recommendation Letter date",t:"date"},{k:"link",l:"Scanned letters link",ph:"https://…"},{k:"scope",l:"Scope delivered",t:"textarea",wide:true}], ed||{}, {submit:ed?"Save":"Add project", cancel:!!ed, note:"Only genuine client documents go into bids."})}</div>`;
}

/* ----- content library ----- */
function vLibrary(){
  const L = list(S.lib).sort((a,b) => (a.category||"").localeCompare(b.category||"") || (a.title||"").localeCompare(b.title||""));
  const ed = S.editLib ? S.lib[S.editLib] : null;
  return `<div class="head"><div><h1>Content library</h1><p class="sub">Approved reusable proposal text, CVs and standard wording. Reuse it, but tailor it: remove other clients' names and out-of-date facts.</p></div></div>
  <div class="tbl"><table><thead><tr><th>Title</th><th>Category</th><th>Owner</th><th>Approved</th><th>Review due</th><th>File</th><th></th></tr></thead><tbody>${L.map(x => { const due = x.approved ? addDays(x.approved, 365) : ""; return `<tr><td><b>${esc(x.title)}</b>${x.text?`<br><span class="small muted">${esc(String(x.text).slice(0,140))}${String(x.text).length>140?"…":""}</span>`:""}</td><td class="small">${esc(x.category)}</td><td class="small">${esc(short(x.owner))}</td><td class="small">${fd(x.approved)}</td><td>${due?(due<today()?pill(fd(due),"warn"):`<span class="small">${fd(due)}</span>`):"—"}</td><td class="small">${link(x.link,"Open")}</td><td><div class="row">${writable()?`<button class="btn sm" data-act="lib-edit" data-id="${esc(x.id)}">Edit</button><button class="btn sm bad" data-act="del" data-coll="library" data-id="${esc(x.id)}">Remove</button>`:""}</div></td></tr>`; }).join("") || `<tr><td colspan="7" class="empty">No approved content yet.</td></tr>`}</tbody></table></div>
  <div class="card"><h2>${ed?"Edit content":"Add content"}</h2>${form("lib", S.editLib||"", [{k:"title",l:"Title"},{k:"category",l:"Category",t:"select",o:["Company profile","Methodology","Solution description","Project plan template","CV","Case study / reference","Standard wording","SLA and support","Form template"]},{k:"owner",l:"Owner",t:"select",o:staffOpts()},{k:"approved",l:"Approved by the Bid Manager on",t:"date"},{k:"link",l:"File link",ph:"https://…"},{k:"text",l:"Text",t:"textarea",wide:true}], ed||{}, {submit:ed?"Save":"Add content", cancel:!!ed})}</div>`;
}

/* ----- procedures reference ----- */
const SOPS = [
  ["SOP-01","Finding and logging tenders","Bid Manager (Junior Associate checks sources daily; Senior Associate quick screen)","Every working day","Tender in the register and tracker; documents in the bid folder","No one works on a tender unless it is in the register and the tracker."],
  ["SOP-02","Bid / No-Bid decision","Bid Manager decides; Senior Associate drafts the scorecard","Within 2 working days of passing the screen","Recorded decision with reasons","An unresolved knock-out item is always a No-Bid. Scores of 3.0–3.9 go to the Director."],
  ["SOP-03","Kick-off and planning","Bid Manager","Straight after a Bid decision","Bid folder, compliance matrix, bid plan, kick-off notes","Milestones run backwards from closing: 60% technical, 65% pricing, 75% Red Team, 85% fixes, 90% approval, 95% assembly."],
  ["SOP-04","Clarifications, site visits, demonstrations","Bid Manager","Until the clarification deadline","Clarification Log, attendance certificates, notes","Never reveal strategy, pricing or solution in a question competitors may see."],
  ["SOP-05","Compliance and mandatory documents","Senior Associate (Bid Manager oversees)","Kick-off to final assembly","Mandatory Documents Checklist signed off, every document valid","Never change the client's forms. Renew anything expiring within 30 days of closing."],
  ["SOP-06","Technical proposal","Senior Associate","Draft at 60% of the time","Complete proposal in the tender's structure","Back every claim with evidence. Answer: what was asked, what, how, who, proof."],
  ["SOP-07","Financial proposal and pricing","Bid Manager","Draft at 65%; approved at 90%","Price schedules, margin analysis, payment plan, approved price","Only the Director may change the price. Two independent arithmetic checks."],
  ["SOP-08","Red Team review","Bid Manager with a Senior Associate who did not write the sections","At 75%","Review Log with every critical and major issue closed","Four passes: compliance, scoring, pricing, editing."],
  ["SOP-09","Approval and sign-off","Director","At 90%","Written approval and signed documents","No bid is submitted without recorded approval."],
  ["SOP-10","Final assembly and submission","Bid Manager","At least 48 hours before closing","Submitted bid, official receipt, archived copy","Late bids are rejected. The Bid Manager is accountable even when an Associate delivers."],
  ["SOP-11","Opening, evaluation and follow-up","Bid Manager","Opening until award or regret","Opening record, responses, result, security released","Contact the client only through official channels; never evaluators. PPARB review within the legal time limit."],
  ["SOP-12","Contract signing and handover","Bid Manager (Director signs)","On award","Signed contract; Handover Pack acknowledged by the technical lead","Once acknowledged, the technical team owns delivery."],
  ["SOP-13","Completion Certificate and Recommendation","Bid Manager","When the technical team confirms completion","Both letters received, checked and filed","Do not wait for final payment. Never alter, backdate or invent a letter."],
  ["SOP-14","Win/loss review","Bid Manager","Within 2 weeks of each result; KPIs quarterly","Lessons learned, updated templates, KPI report","Hold a session for every submitted bid, won or lost."],
  ["SOP-15","Updating the tracker","Bid Manager","Every stage, plus a weekly review","A current tracker that matches the register","Update by the end of the same working day. Weekly summary to the Director; monthly spot-check by the Director."]];
function vSops(){
  return `<div class="head"><div><h1>Bid procedures</h1><p class="sub">Bidding Department Standard Operating Procedures, version 1 · owner Bid Manager · approved by the Director · reviewed once a year</p></div></div>
  <div class="grid g2"><div class="card"><h2>Seven principles</h2><ol class="steps small"><li>Never miss a deadline: submit at least 48 hours before closing.</li><li>Comply first, impress second.</li><li>Use the client's formats exactly.</li><li>One owner, one price.</li><li>Promise only what we can deliver.</li><li>Check before it goes out: Junior → Senior → Bid Manager → Director.</li><li>Record everything, and keep the tracker current.</li></ol></div>
  <div class="card"><h2>Who checks whom</h2><ol class="steps small"><li><b>Prepare:</b> Junior Associate (or Senior Associate).</li><li><b>Check:</b> Senior Associate checks the Junior Associate's work.</li><li><b>Sign off:</b> Bid Manager, before anything goes to a client.</li><li><b>Approve:</b> Director approves the price and the final submission.</li></ol><p class="small muted">Associates never send anything to a client, approve a price or sign bid documents. A Senior Associate acts as Bid Manager only when the Director appoints them in writing.</p></div></div>
  <div class="card">${SOPS.map(s => `<div class="sop"><h3>${esc(s[0])} · ${esc(s[1])}</h3><p class="small" style="margin:4px 0"><b>Lead:</b> ${esc(s[2])} · <b>When:</b> ${esc(s[3])}<br><b>Output:</b> ${esc(s[4])}</p><p class="small muted" style="margin:0"><b>Key rule:</b> ${esc(s[5])}</p></div>`).join("")}</div>
  <div class="card"><h2>Document control</h2><ul class="steps small"><li>File names: [TenderRef]_[Section]_[Description]_v[Number]_[Initials]_[YYYYMMDD]. Older versions go to an Archive sub-folder.</li><li>Keep bid files on the approved shared drive only, never on personal devices or email.</li><li>Keep complete bid records for at least 7 years; completion certificates and recommendation letters permanently.</li><li>Sign NDAs and teaming agreements before sharing tender information with partners.</li></ul></div>`;
}

/* ----- meetings, fees ----- */
function meetingTable(ms, compact){
  if (!ms.length) return `<div class="empty">No meetings logged.</div>`;
  ms = ms.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  return `<div class="tbl"><table><thead><tr><th>ID</th><th>Date</th>${compact?"":"<th>Tender</th>"}<th>Staff</th><th>Contact</th><th>GPS verdict</th><th class="num">In / out m</th><th class="num">Min on site</th><th>Review</th><th>Counts?</th><th></th></tr></thead><tbody>${ms.map(m => { const e = meetingEval(m), g = e.gps;
    const canReview = S.staff && S.staff.name !== m.staff && e.review.v === "Pending";
    const canClear = e.flags.includes("QUIET PERIOD") && myLvl() >= 2;
    const dist = v => has(v) ? fmt(v) : "—";
    return `<tr><td class="mono">${esc(m.ref||m.id)}${m.sample?"<br>"+pill("sample"):""}${m.appKey?"<br>"+pill("app","acc"):""}</td><td class="small">${fd(m.date)}<br><span class="muted">${esc(ftime(g.checkIn))}${g.checkOut?"–"+esc(ftime(g.checkOut)):""}</span></td>${compact?"":`<td class="small"><a href="#tender-${esc(m.tender)}">${esc(m.tender)}</a> ${esc(tLabel(m.tender))}</td>`}<td class="small">${esc(short(m.staff))}</td><td class="small">${esc(m.contact)}<br><span class="muted">${esc(m.designation)}${m.ceoPresent?" · CEO present":""}</span></td><td>${pill(e.verdict, verdictCls(e.verdict))}${e.flags.map(f=>"<br>"+pill(f,"warn")).join("")}</td><td class="num small">${dist(g.distIn)} / ${dist(g.distOut)}</td><td class="num">${e.dwell==null?"—":e.dwell}</td><td class="small">${esc(e.review.v)}${e.review.by?`<br><span class="muted">${esc(short(e.review.by))}</span>`:""}</td><td>${e.valid?pill("Yes","good"):pill("No")}</td><td><div class="row">${canReview?`<button class="btn sm" data-act="review" data-id="${esc(m.id)}" data-v="Approved">Approve</button><button class="btn sm bad" data-act="review" data-id="${esc(m.id)}" data-v="Rejected">Reject</button>`:""}${canClear?`<button class="btn sm" data-act="clear-quiet" data-id="${esc(m.id)}">Clear quiet flag</button>`:""}<button class="btn sm" data-act="edit-meeting" data-id="${esc(m.id)}">Open</button></div></td></tr>`; }).join("")}</tbody></table></div>`;
}
function meetingForm(m){
  const isNew = !m.id, app = !!m.appKey, g = app ? gpsOf(m) : null;
  const fields = [
    {k:"tender",l:"Tender",t:"select",o:tenderOpts(),wide:true,ro:app},{k:"date",l:"Meeting date",t:"date",ro:app},{k:"staff",l:"Green Com staff member",t:"select",o:staffOpts(),ro:app},
    {k:"type",l:"Meeting type",t:"select",o:MTYPES},{k:"contact",l:"Client contact met"},{k:"designation",l:"Contact designation"},
    {k:"ceoPresent",l:"Client CEO / Accounting Officer present",t:"checkbox"},{k:"ceoName",l:"Client CEO name"},{k:"execPresent",l:"Green Com executive present",t:"select",o:staffOpts(2)},
    {k:"purpose",l:"Purpose / agenda",wide:true}];
  if (!app) fields.push({k:"checkIn",l:"Start time (typed)",t:"datetime-local"},{k:"checkOut",l:"End time (typed)",t:"datetime-local"});
  fields.push({k:"evidence",l:"Evidence type",t:"select",o:EVIDENCE},{k:"evidenceRef",l:"Evidence reference"},
    {k:"minutes",l:`Minutes: key discussion points (at least ${S.cfg.minChars} characters)`,t:"textarea",wide:true},{k:"ceoNotes",l:"Client CEO's position and commitments",t:"textarea",wide:true},
    {k:"decisions",l:"Decisions / commitments agreed",wide:true},{k:"nextStep",l:"Next step"},{k:"followUp",l:"Next follow-up date",t:"date"});
  const gpsBox = app ? `<div class="banner" style="margin-bottom:12px">GPS from the GreenCom Check-In app (record ${esc(m.appKey.slice(0,8))}…): ${g.err ? esc(g.err) : `in ${esc(ftime(g.checkIn))} at ${fmt(g.distIn)} m, out ${esc(ftime(g.checkOut))} at ${has(g.distOut)?fmt(g.distOut):"—"} m from the site. Locked; only an Editor's workbook import can change them.`}</div>` : `<p class="small muted" style="margin-top:0">A meeting typed here is a Manual entry: kept on record but never verified. Physical visits count only when checked in and out with the GreenCom Check-In app and imported from the workbook.</p>`;
  return `<div class="card"><h2>${isNew?"Log a meeting":"Meeting "+esc(m.ref||m.id)}</h2>${gpsBox}
  ${form("meeting", m.id||"", fields, isNew ? {type:"Physical visit", date:today(), staff:S.staff?.name||S.emailMatch?.name||"", ...m} : m, {submit:isNew?"Save meeting":"Save changes", cancel:true})}
  ${S.ai ? `<div class="row" style="margin-top:10px"><button class="btn sm ai-btn" data-act="check-min">${icon("spark",14)}Check the minutes with Claude</button><div id="min-check" style="flex:1"></div></div>` : ""}</div>`;
}
function vMeetings(){
  const editing = S.editMeeting;
  return `<div class="head"><div><h1>Meetings</h1><p class="sub">A meeting counts only when it is GPS-verified by the Check-In app, minuted, reviewed by someone else and free of flags</p></div><div class="row"><button class="btn" data-act="dl-meetings">Download CSV</button><button class="btn pri" data-act="log-meeting"${writable()?"":" disabled"}>Log a meeting</button></div></div>
  ${editing ? meetingForm(editing === "new" ? (S.newMeeting||{}) : (S.m[editing]||{})) : ""}
  ${meetingTable(list(S.m).filter(m => seeAllMeetings() || (S.staff && m.staff === S.staff.name)), false)}`;
}
function vFees(){
  const seeAllFees = isExec() || amFinance() || amRole("Marketing Manager");
  const fs = list(S.fee).filter(f => seeAllFees || (S.staff && f.staff === S.staff.name)).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  const cats = (S.cfg.feeCategories||[]).map(c => [c.name, `${c.name} (limit KES ${fmt(c.limit)})`]);
  const rows = fs.map(f => { const e = feeEval(f);
    const acts = [];
    if (S.staff && S.staff.name !== f.staff && !e.status.startsWith("BLOCKED") && f.declaration) {
      for (let i = e.first; i <= e.final; i++) { const d = feeDec(f,"l"+i); if (!d) { if (myLvl() >= i) acts.push(`<button class="btn sm" data-act="fee-dec" data-id="${esc(f.id)}" data-k="l${i}" data-v="Approved">Approve L${i}</button><button class="btn sm bad" data-act="fee-dec" data-id="${esc(f.id)}" data-k="l${i}" data-v="Rejected">Reject</button>`); break; } if (d.v === "Rejected") break; }
      if (e.status === "Pending Finance check" && amFinance()) acts.push(`<button class="btn sm" data-act="fee-dec" data-id="${esc(f.id)}" data-k="finance" data-v="Approved">Finance OK</button><button class="btn sm bad" data-act="fee-dec" data-id="${esc(f.id)}" data-k="finance" data-v="Rejected">Reject</button>`);
    }
    if (amFinance() && (e.status.startsWith("Approved") || e.status.startsWith("Paid"))) acts.push(`<button class="btn sm" data-act="fee-pay" data-id="${esc(f.id)}">Record payment / receipts</button>`);
    return `<tr><td class="mono">${esc(f.ref||f.id)}${f.sample?"<br>"+pill("sample"):""}</td><td class="small">${fd(f.date)}</td><td class="small">${esc(short(f.staff))}</td><td class="small"><a href="#tender-${esc(f.tender)}">${esc(f.tender)}</a> ${esc(tLabel(f.tender))}<br><span class="muted">${esc(f.category)} · ${esc(f.purpose)}</span></td><td class="num">${fmt(f.amount)}</td><td>${pill(e.status, feeCls(e.status))}${e.flags.map(x=>"<br>"+pill(x,"bad")).join("")}</td><td class="num small">${fmt(e.pay.paid)} / ${fmt(e.pay.retired)}</td><td class="num">${e.cost?fmt(e.cost):"—"}</td><td><div class="row">${acts.join("")}</div></td></tr>`; }).join("");
  const payForm = S.feePay ? (() => { const f = S.fee[S.feePay]; if (!f) return ""; const p = feePay(f); return `<div class="card"><h2>Payment and retirement · ${esc(f.ref||f.id)}</h2>${form("fee-pay", f.id, [{k:"paid",l:"Amount paid (KES)",t:"number"},{k:"paidDate",l:"Paid date",t:"date"},{k:"retired",l:"Accounted for with receipts (KES)",t:"number"},{k:"retiredDate",l:"Retirement date",t:"date"}], p, {cancel:true, note:`Saved as your Finance sign-off. Receipts are due within ${S.cfg.retireDays} days of payment.`})}</div>`; })() : "";
  return `<div class="head"><div><h1>Marketing fees</h1><p class="sub">Every shilling is tied to a tender, approved one level above the requester, paid by Finance and retired with receipts. Retired, flag-free spend becomes a deal cost before commission.</p></div><button class="btn" data-act="dl-fees">Download CSV</button></div>
  ${payForm}
  <div class="tbl"><table><thead><tr><th>ID</th><th>Date</th><th>Requested by</th><th>Tender · purpose</th><th class="num">Amount KES</th><th>Status</th><th class="num">Paid / retired</th><th class="num">Deal cost</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="9" class="empty">No fee requests yet.</td></tr>`}</tbody></table></div>
  <div class="card"><h2>New fee request</h2><p class="small muted" style="margin-top:0">Gifts or cash to public officers are never claimable. Hospitality to any public officer above KES ${fmt(S.cfg.hospLimit)} per person is blocked and referred to compliance.</p>
  ${form("fee", "", [{k:"tender",l:"Tender",t:"select",o:tenderOpts(),wide:true},{k:"date",l:"Request date",t:"date"},{k:"staff",l:"Requested by",t:"select",o:staffOpts()},{k:"category",l:"Category",t:"select",o:cats},{k:"amount",l:"Amount requested (KES)",t:"number"},{k:"purpose",l:"Purpose (link the meeting ID)",wide:true},{k:"publicOfficer",l:"Any benefit to a public officer",t:"checkbox"},{k:"perOfficer",l:"Value per public officer (KES)",t:"number"},{k:"recoverable",l:"Recoverable from commission (deal cost)",t:"checkbox"},{k:"declaration",l:"I have signed the anti-bribery declaration",t:"checkbox"}], {date:today(), staff:S.staff?.name||S.emailMatch?.name||"", recoverable:true}, {submit:"Submit request"})}</div>`;
}

/* ----- contracts & commission ----- */
function gatesHTML(c){ return `<div>${c.gates.map((g,i)=>`<div class="gate"><span>Gate ${i+1}: ${esc(g.n)}</span><span class="row">${pill(g.ok?"PASS":"FAIL", g.ok?"good":"bad")}<span class="small muted">${esc(g.why)}</span></span></div>`).join("")}</div>`; }
function vDeals(){
  const D = list(S.d).sort((a,b)=>a.id.localeCompare(b.id));
  const rows = D.map(d => { const c = dealCalc(d), t = S.t[d.tender]||{};
    return `<tr class="click" data-go="#deal-${esc(d.id)}"><td class="mono">${esc(d.id)}${d.sample?"<br>"+pill("sample"):""}</td><td><b>${esc(t.institution||d.tender)}</b><br><span class="small muted">${esc(t.project||"")}</span></td><td class="num">${fmt(d.value)}</td><td class="num">${pct(c.mPct,1)}</td><td class="num">${fmt(c.ent)}</td><td>${c.eligible?pill("ELIGIBLE","good"):pill("ON HOLD","warn")}</td><td class="num">${pct(c.cash)}</td><td class="num">${fmt(c.balance)}</td></tr>`; }).join("");
  return `<div class="head"><div><h1>Contracts</h1><p class="sub">Signed contracts, invoices and cash. Commission is earned only as clients pay. Editors (Director, Finance) maintain contracts and invoices.</p></div></div>
  <div class="tbl"><table><thead><tr><th>Contract</th><th>Client</th><th class="num">Value KES</th><th class="num">Margin</th><th class="num">Entitlement KES</th><th>Gates</th><th class="num">Cash in</th><th class="num">Payable now KES</th></tr></thead><tbody>${rows || `<tr><td colspan="8" class="empty">No contracts yet. Open one from a won tender's Hand over & close tab.</td></tr>`}</tbody></table></div>`;
}
function vDeal(r){
  const d = S.d[r.id];
  if (!d) return `<div class="empty">That contract is not in the register. <a href="#deals">Back to contracts</a></div>`;
  const c = dealCalc(d), t = S.t[d.tender]||{}, cfg = S.cfg, tab = S.tab.deal || "summary";
  const tabs = [["summary","Commission"],["contract","Contract"],["costs","Revenue & costs"],["invoices","Invoices"],["split","Split & approvals"]];
  let body = "";
  if (tab === "summary") body = `<div class="grid g2"><div><div class="row" style="justify-content:space-between"><h3>Waterfall</h3><button class="btn sm" data-act="dl-statement" data-id="${esc(d.id)}">Download statement (CSV)</button></div><table class="wf"><tbody>
    <tr><td>Contract value as signed (${esc(d.vat||"Inclusive")})</td><td class="num">${fmt(d.value)}</td></tr><tr><td>Less VAT</td><td class="num">${fmt(c.vat)}</td></tr><tr class="tot"><td>Net revenue ex-VAT</td><td class="num">${fmt(c.net)}</td></tr>
    ${c.lines.map(l=>`<tr><td>Less ${esc(l[0])}</td><td class="num">${fmt(l[1])}</td></tr>`).join("")}
    <tr class="tot"><td>Net commissionable margin (${pct(c.mPct,1)})</td><td class="num">${fmt(c.margin)}</td></tr>
    <tr><td>Commission rate</td><td class="num">${pct(c.cr,1)}</td></tr><tr class="tot"><td>Entitlement at 100% collected</td><td class="num">${fmt(c.ent)}</td></tr>
    <tr><td>Cash collected (KES ${fmt(c.received)} of ${fmt(c.gross)})</td><td class="num">${pct(c.cash,1)}</td></tr>
    <tr class="tot"><td>Earned to date ${c.eligible?"":"(on hold: gates)"}</td><td class="num">${fmt(c.earned)}</td></tr>
    <tr><td>Retained until close-out (${pct(cfg.retentionPct)})${d.closedOut?" · released":""}</td><td class="num">${fmt(c.retained)}</td></tr>
    <tr><td>Already proposed, approved or paid</td><td class="num">${fmt(c.committed)}</td></tr>
    <tr class="tot"><td>Payable in the next run (gross)</td><td class="num">${fmt(c.balance)}</td></tr>
    ${c.clawback?`<tr><td>${pill("Clawback to offset","bad")}</td><td class="num">${fmt(c.clawback)}</td></tr>`:""}</tbody></table></div>
    <div><h3>Eligibility gates</h3>${gatesHTML(c)}${c.flags.length?`<div style="margin-top:8px">${c.flags.map(f=>pill(f,"bad")).join(" ")}</div>`:""}
    <h3 style="margin-top:16px">Split of payable now</h3>${c.splitOk ? c.splits.map(s=>`<div class="gate"><span>${esc(s.name)} · ${pct(s.share)}</span><span class="mono">${fmt(c.balance*num(s.share))}</span></div>`).join("") : pill(`Shares total ${pct(c.shareSum)}: fix the split`,"bad")}</div></div>
    <div class="sect"><div class="row" style="justify-content:space-between"><h3>Bidding Department commission</h3>${c.bid.gate?pill("Earning: "+c.bid.why,"good"):pill("On hold: "+c.bid.why,"warn")}</div>
    <p class="small muted" style="margin:0 0 8px">${pct(cfg.bidCommBM,2)} to the Bid Manager on every won tender; ${pct(cfg.bidCommSA,2)} to the Senior Associate and ${pct(cfg.bidCommJA,2)} to the Junior Associate named on this tender's bid team. Base: ${esc(cfg.bidCommBase.toLowerCase())} KES ${fmt(c.bid.base)}. Earned as the client pays (${pct(c.cash)} so far), with the same ${pct(cfg.retentionPct)} retention until close-out.</p>
    <div class="tbl"><table><thead><tr><th>Person</th><th>Role</th><th class="num">Rate</th><th class="num">Entitlement</th><th class="num">Earned</th><th class="num">Retained</th><th class="num">Proposed / paid</th><th class="num">Payable next run</th></tr></thead><tbody>${c.bid.lines.map(L => `<tr><td>${esc(L.name)}</td><td class="small">${esc(L.role)}</td><td class="num">${pct(L.rate,2)}</td><td class="num">${fmt(L.ent)}</td><td class="num">${fmt(L.earned)}</td><td class="num">${fmt(L.retained)}</td><td class="num">${fmt(L.committed)}</td><td class="num"><b>${fmt(L.balance)}</b></td></tr>`).join("") || `<tr><td colspan="8" class="empty">No Bid Manager in the staff roster and no Associates on this tender's bid team.</td></tr>`}</tbody></table></div>
    <p class="small muted">Associates are taken from the tender's Plan tab. <a href="#tender-${esc(d.tender)}">Open the tender</a> to set the bid team.</p></div>`;
  if (tab === "contract") body = `<p class="small muted" style="margin-top:0">Gate 1 passes only with a filed signed copy, a Director or MD/CEO as signatory, and signing on or after the ${cfg.standstillDays}-day standstill${c.stEnd?` (ends ${fd(c.stEnd)})`:""}.</p>` + form("deal", d.id, [
    {k:"awardDate",l:"Notification of award date",t:"date"},{k:"awardLink",l:"Award letter link"},{k:"contractNo",l:"Contract number"},{k:"lpo",l:"LPO / LSO number"},
    {k:"signedDate",l:"Contract signed date",t:"date"},{k:"signatory",l:"Green Com signatory",t:"select",o:staffOpts(2)},{k:"signedLink",l:"Signed contract link",ph:"https://…sharepoint…"},
    {k:"start",l:"Contract start",t:"date"},{k:"end",l:"Contract end",t:"date"},{k:"techLead",l:"Technical team lead",t:"select",o:staffOpts()},
    {k:"perfAmount",l:"Performance security (KES)",t:"number"},{k:"perfBank",l:"Security bank"},{k:"perfExpiry",l:"Security expiry",t:"date"},
    {k:"closedOut",l:"Project closed out: actual costs entered, retention released",t:"checkbox"}], d, {admin:true});
  if (tab === "costs") body = form("deal", d.id, [
    {k:"value",l:"Contract value as signed (KES)",t:"number"},{k:"vat",l:"VAT treatment",t:"select",o:["Inclusive","Exclusive","Exempt / zero-rated"],blank:false},
    {k:"costs.licence",l:"Software licence cost (OEM / vendor)",t:"number"},{k:"costs.hardware",l:"Hardware & sub-contractor cost",t:"number"},{k:"costs.delivery",l:"Implementation & delivery cost",t:"number"},
    {k:"costs.brokeragePct",l:"Brokerage fee (fraction, e.g. 0.03)",t:"number"},{k:"costs.brokerageFixed",l:"Brokerage fixed amount",t:"number"},
    {k:"costs.bid",l:"Bid & compliance costs",t:"number"},{k:"costs.security",l:"Performance security & financing cost",t:"number"},{k:"costs.other",l:"Other deductions",t:"number"},{k:"costs.otherNote",l:"Other deductions: describe"},
    {k:"rateOverride",l:"Commission rate override (blank = standard)",t:"number",h:`Standard rate ${pct(cfg.commRate)}`}], d, {admin:true, note:"Marketing fees are added automatically from retired, flag-free fee requests."});
  if (tab === "invoices") { const invs = list(S.inv).filter(i => i.deal === d.id).sort((a,b)=>(a.date||"").localeCompare(b.date||""));
    body = `<div class="tbl"><table><thead><tr><th>Invoice</th><th>Milestone</th><th>Date</th><th>Due</th><th class="num">Amount KES</th><th class="num">Received</th><th class="num">WHT certs</th><th>Bank ref</th><th>Status</th><th></th></tr></thead><tbody>${invs.map(i => { const out = num(i.amount)-num(i.received)-num(i.wht); const od = i.due ? days(i.due, today()) : 0;
      return `<tr><td class="mono">${esc(i.no||i.id)}</td><td class="small">${esc(i.milestone)}</td><td class="small">${fd(i.date)}</td><td class="small">${fd(i.due)}</td><td class="num">${fmt(i.amount)}</td><td class="num">${fmt(i.received)}</td><td class="num">${fmt(i.wht)}</td><td class="small">${esc(i.bankRef)}</td><td>${out<=0?pill("Paid","good"):od>0?pill(od+" days overdue", od>60?"bad":"warn"):pill("Open","info")}${num(i.received)&&!i.bankRef?"<br>"+pill("No bank ref","bad"):""}</td><td>${admin()?`<button class="btn sm" data-act="edit-inv" data-id="${esc(i.id)}">Edit</button>`:""}</td></tr>`; }).join("") || `<tr><td colspan="10" class="empty">No invoices yet.</td></tr>`}</tbody></table></div>
    <h3 style="margin:16px 0 8px">${S.editInv ? "Edit invoice" : "Add an invoice"}</h3>${form("invoice", S.editInv||"", [{k:"no",l:"Invoice number"},{k:"milestone",l:"Milestone"},{k:"date",l:"Invoice date",t:"date"},{k:"due",l:"Due date",t:"date"},{k:"amount",l:"Amount incl. VAT (KES)",t:"number"},{k:"received",l:"Amount received (KES)",t:"number"},{k:"wht",l:"Withholding certificates (KES)",t:"number",h:"Withholding VAT and income tax deducted by the client"},{k:"receiptDate",l:"Receipt date",t:"date"},{k:"bankRef",l:"Bank reference",h:"Every receipt must trace to a bank reference"}], S.editInv ? S.inv[S.editInv] : {date:today()}, {admin:true, submit:S.editInv?"Save invoice":"Add invoice", cancel:!!S.editInv})}`; }
  if (tab === "split") { const sp = d.splits || [], canSplit = admin();
    body = `<form class="f" data-form="split" data-id="${esc(d.id)}">${[0,1,2].map(i => field({k:`splits.${i}.name`,l:`Participant ${i+1}`,t:"select",o:staffOpts(),ro:!canSplit}, {splits:sp}) + field({k:`splits.${i}.sharePct`,l:`Share ${i+1} %`,t:"number",ro:!canSplit}, {splits:sp.map(s=>({...s, sharePct: s && has(s.share) ? Math.round(num(s.share)*1000)/10 : ""}))})).join("")}
      <div class="actions">${canSplit?`<button class="btn pri" type="submit">Save split</button>`:""}<span class="small muted">Shares must total 100%. Fixed at the Bid decision; later changes need the MD/CEO.</span></div></form>
      <h3 style="margin:18px 0 8px">Gate 5 approvals</h3>
      ${["dir","md"].map(k => { const a = k === "dir" ? c.dir : c.md, need = k === "dir" ? 2 : 3, label = k === "dir" ? "Director" : "MD/CEO";
        const can = myLvl() >= need && !c.splits.some(s => s.name === me()?.name);
        return `<div class="gate"><span>${label}</span><span class="row">${a?pill("Approved by "+short(a.by)+" "+fd(a.at),"good"):(can?`<button class="btn sm" data-act="deal-approve" data-id="${esc(d.id)}" data-k="${k}">Approve as ${label}</button>`:pill("Pending","warn"))}</span></div>`; }).join("")}
      <p class="small muted">Approvals are personal sign-offs: nobody can record one for someone else, and nobody approves a deal in which they hold a share.</p>`; }
  return `<div class="head"><div><p class="sub mono"><a href="#deals">Contracts</a> / ${esc(d.id)}</p><h1>${esc(t.institution||d.tender)}</h1><p class="sub">${esc(t.project||"")} · <a href="#tender-${esc(d.tender)}">${esc(d.tender)}</a> · KES ${fmt(d.value)} ${d.sample?pill("sample"):""}</p></div><div>${c.eligible?pill("ELIGIBLE","good"):pill("ON HOLD","warn")}</div></div>
  <div class="kpis"><div class="kpi"><div class="l">Net margin</div><div class="v">${pct(c.mPct,1)}</div><div class="s">KES ${fmt(c.margin)}</div></div><div class="kpi"><div class="l">Entitlement</div><div class="v">${kes(c.ent)}</div><div class="s">at 100% collected</div></div><div class="kpi"><div class="l">Cash collected</div><div class="v">${pct(c.cash)}</div><div class="s">KES ${fmt(c.received)}</div></div><div class="kpi"><div class="l">Payable next run</div><div class="v">${kes(c.balance + c.bid.balance)}</div><div class="s">marketing ${kes(c.balance)} · bidding ${kes(c.bid.balance)}</div></div></div>
  <div class="tabs" role="tablist">${tabs.map(([k,l])=>`<button class="tab ${tab===k?"on":""}" role="tab" aria-selected="${tab===k}" data-act="tab" data-scope="deal" data-tab="${k}">${l}</button>`).join("")}</div>
  <div class="card">${body}</div>`;
}
function vCommission(){
  const cfg = S.cfg, D = list(S.d).map(d => ({d, c:dealCalc(d)}));
  const mkt = x => x.c.eligible ? x.c.balance : 0, bidB = x => x.c.bid.balance, due = x => mkt(x) + bidB(x);
  const ready = D.filter(x => due(x) > 0.5);
  const P = list(S.po).map(p => ({p, st:poState(p)})).sort((a,b)=>(b.p.month||"").localeCompare(a.p.month||"") || a.p.id.localeCompare(b.p.id));
  const rows = P.map(({p, st}) => { const d = S.d[p.deal]; const parts = p.type === "Bidding" ? [p.participant] : (d ? (d.splits||[]).map(s=>s && s.name) : []).concat([p.participant]);
    const mine = S.staff && parts.includes(S.staff.name);
    const acts = [];
    if (st.status === "Proposed" && !st.dir && myLvl() >= 2 && !mine) acts.push(`<button class="btn sm" data-act="po" data-k="dir" data-id="${esc(p.id)}">Director approve</button>`);
    if (st.status === "Proposed" && st.dir && !st.md && myLvl() >= 3 && !mine) acts.push(`<button class="btn sm" data-act="po" data-k="md" data-id="${esc(p.id)}">MD/CEO approve</button>`);
    if (st.status === "Approved" && amFinance()) acts.push(`<input id="ref-${esc(p.id)}" placeholder="Payroll ref" style="width:110px" aria-label="Payroll reference"><button class="btn sm" data-act="po" data-k="paid" data-id="${esc(p.id)}">Mark paid</button>`);
    if ((st.status === "Proposed" || st.status === "Approved") && myLvl() >= 2) acts.push(`<button class="btn sm bad" data-act="po" data-k="rev" data-id="${esc(p.id)}">Reverse</button>`);
    return `<tr><td class="mono">${esc(p.month)}</td><td class="mono"><a href="#deal-${esc(p.deal)}">${esc(p.deal)}</a></td><td>${pill(p.type||"Marketing", p.type==="Bidding"?"org":"acc")}</td><td>${esc(p.participant)}<br><span class="small muted">${esc(p.role||"")}${p.type==="Bidding"&&p.share?" · "+pct(p.share,2):""}</span></td><td class="num">${fmt(p.gross)}</td><td class="num">${fmt(p.tax)}</td><td class="num">${fmt(p.net)}</td><td>${pill(st.status, st.status==="Paid"?"good":st.status==="Reversed"?"bad":st.status==="Approved"?"info":"warn")}<br><span class="small muted">${st.dir?"Dir ✓ ":""}${st.md?"MD ✓ ":""}${st.paid?"· "+esc(st.paid.ref||""):""}</span></td><td><div class="row">${acts.join("")}</div></td></tr>`; }).join("");
  const tot = s => P.filter(x => x.st.status === s).reduce((a,x)=>a+num(x.p.gross),0);
  return `<div class="head"><div><h1>Commission</h1><p class="sub">Marketing earns ${pct(cfg.commRate)} of net margin once all five gates pass. The Bidding Department earns ${pct(cfg.bidCommBM,2)} (Bid Manager, every won tender) and ${pct(cfg.bidCommSA,2)} / ${pct(cfg.bidCommJA,2)} (Senior / Junior Associate, tenders they worked on) of the ${esc(cfg.bidCommBase.toLowerCase())}. All of it is earned as the client pays; ${pct(cfg.retentionPct)} is held until close-out.</p></div><div class="row"><button class="btn" data-act="publish-stmts">Update staff statements</button><button class="btn" data-act="dl-payouts">Download ledger (CSV)</button></div></div>
  <div class="kpis"><div class="kpi"><div class="l">Ready for this run</div><div class="v">KES ${kes(ready.reduce((a,x)=>a+due(x),0))}</div><div class="s">${ready.length} contract(s) · bidding KES ${kes(ready.reduce((a,x)=>a+bidB(x),0))}</div></div><div class="kpi"><div class="l">Awaiting approval</div><div class="v">KES ${kes(tot("Proposed"))}</div></div><div class="kpi"><div class="l">Approved, unpaid</div><div class="v">KES ${kes(tot("Approved"))}</div></div><div class="kpi"><div class="l">Paid to date</div><div class="v">KES ${kes(tot("Paid"))}</div></div><div class="kpi"><div class="l">Retained</div><div class="v">KES ${kes(D.reduce((a,x)=>a+x.c.retained+x.c.bid.retained,0))}</div><div class="s">released at close-out</div></div></div>
  <div class="card"><h2>Monthly run</h2><div class="row" style="margin:8px 0 12px"><label for="run-month" class="small muted">Run month</label><input id="run-month" type="month" value="${esc(S.month)}" style="max-width:170px"><button class="btn pri" data-act="run"${ready.length && admin() ? "" : " disabled"}>Propose payouts for ${ready.length} contract(s)</button>${admin()?"":`<span class="small muted">Proposing needs Editor access.</span>`}</div>
  ${ready.length ? `<div class="tbl"><table><thead><tr><th>Contract</th><th>Client</th><th class="num">Marketing KES</th><th>Marketing split</th><th class="num">Bidding KES</th><th>Bidding team</th></tr></thead><tbody>${ready.map(x=>`<tr><td class="mono">${esc(x.d.id)}</td><td>${esc(tLabel(x.d.tender))}</td><td class="num">${mkt(x)?fmt(mkt(x)):"—"}</td><td class="small">${mkt(x)?(x.c.splitOk?x.c.splits.map(s=>esc(short(s.name))+" "+pct(s.share)).join(", "):pill("Split does not total 100%","bad")):`<span class="muted">${x.c.eligible?"nothing due":"gates not passed"}</span>`}</td><td class="num">${bidB(x)?fmt(bidB(x)):"—"}</td><td class="small">${x.c.bid.lines.filter(L=>L.balance>0.5).map(L=>`${esc(short(L.name))} (${esc(L.role.replace(" Associate",""))}) ${fmt(L.balance)}`).join("<br>")||`<span class="muted">nothing due</span>`}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No contract has commission due.</p>`}
  <p class="small muted">Proposing writes one row per person and type. The Director approves, then the MD/CEO; nobody approves their own payout or a marketing payout on a deal where they hold a share. Finance marks rows paid with the payroll reference. Tax shown is an estimate at ${pct(cfg.whtComm)}; employees are taxed through PAYE.</p></div>
  <div><h2 style="margin-bottom:10px">Payout ledger</h2><div class="tbl"><table><thead><tr><th>Month</th><th>Contract</th><th>Type</th><th>Participant</th><th class="num">Gross KES</th><th class="num">Est. tax</th><th class="num">Net</th><th>Status</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="9" class="empty">No payouts yet. Run the month above to propose the first.</td></tr>`}</tbody></table></div></div>`;
}

/* ----- registers ----- */
function vDocuments(){
  const ds = list(S.docs).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999"));
  const rows = ds.map(d => { const dd = d.expiry ? days(today(), d.expiry) : null;
    return `<tr><td><b>${esc(d.name)}</b></td><td class="small">${fd(d.issued)}</td><td class="small">${fd(d.expiry)}</td><td>${dd==null?pill("No expiry"):dd<0?pill("Expired","bad"):dd<=30?pill(`Expires in ${dd} days`,"warn"):pill("Valid","good")}</td><td class="small">${esc(short(d.owner))}</td><td class="small">${link(d.link,"Open")}</td><td><div class="row">${writable()?`<button class="btn sm" data-act="edit-doc" data-id="${esc(d.id)}">Edit</button><button class="btn sm bad" data-act="del" data-coll="documents" data-id="${esc(d.id)}">Remove</button>`:""}</div></td></tr>`; }).join("");
  const ed = S.editDoc ? S.docs[S.editDoc] : null;
  return `<div class="head"><div><h1>Company documents</h1><p class="sub">SOP-05 source register. Each bid's Mandatory Documents Checklist links here, so expiry is checked against that bid's closing date. Alerts start 30 days before expiry.</p></div></div>
  <div class="tbl"><table><thead><tr><th>Document</th><th>Issued</th><th>Expires</th><th>Status</th><th>Owner</th><th>File</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="7" class="empty">No documents filed. Add the tax compliance certificate, CR12, business permit, PIN, AGPO, audited accounts, ISO/CMMI certificates and OEM letters.</td></tr>`}</tbody></table></div>
  <div class="card"><h2>${ed?"Edit document":"Add a document"}</h2>${form("doc", S.editDoc||"", [{k:"name",l:"Document",t:"select",o:["Tax compliance certificate","CR12","Single business permit","KRA PIN certificate","AGPO certificate","Audited accounts (latest year)","ISO certificate","CMMI certificate","OEM authorisation letter","ICT Authority / professional registration","Reference letter","Certificate of incorporation","Power of attorney","Other"]},{k:"detail",l:"Detail (e.g. which OEM or year)"},{k:"issued",l:"Issue date",t:"date"},{k:"expiry",l:"Expiry date",t:"date"},{k:"owner",l:"Owner",t:"select",o:staffOpts()},{k:"link",l:"SharePoint link",ph:"https://…"}], ed ? {...ed, name:ed.kind||ed.name} : {}, {submit:ed?"Save":"Add document", cancel:!!ed})}</div>`;
}
function vImport(){
  const imp = S.imp;
  const cks = list(S.ck), last = cks.map(c => c.importedAt||"").sort().at(-1);
  let preview = "";
  if (imp && imp.error) preview = `<div class="banner warn">${esc(imp.error)}</div>`;
  else if (imp && imp.plan) { const p = imp.plan;
    preview = `<div class="card"><h2>Ready to import ${esc(imp.name)}</h2><div class="tbl"><table><thead><tr><th>What</th><th class="num">New</th><th class="num">Changed</th><th class="num">Unchanged</th></tr></thead><tbody>
      <tr><td>Tenders (Tender Register)</td><td class="num">${p.tNew}</td><td class="num">${p.tChg}</td><td class="num">${p.tSame}</td></tr>
      <tr><td>App check-ins (Meeting Log, App GPS rows with a record key)</td><td class="num">${p.cNew}</td><td class="num">${p.cChg}</td><td class="num">${p.cSame}</td></tr>
      <tr><td>Meetings created for new check-ins</td><td class="num">${p.mNew}</td><td class="num">${p.mFill}</td><td class="num">—</td></tr></tbody></table></div>
      ${p.skipped ? `<p class="small muted">${p.skipped} Meeting Log row(s) were skipped: typed rows without an app record key never count as GPS evidence.</p>` : ""}
      <div class="row" style="margin-top:12px"><button class="btn pri" data-act="imp-run"${p.writes.length?"":" disabled"}>Import ${p.writes.length} change(s)</button><button class="btn" data-act="imp-clear">Cancel</button><span class="small muted" id="imp-progress"></span></div></div>`; }
  return `<div class="head"><div><h1>Import & export</h1><p class="sub">The Check-In app writes GPS check-ins into the SharePoint workbook. Importing that workbook brings the check-ins and Tender Register changes into this system.</p></div></div>
  <div class="grid g2">
    <div class="card"><h2>Import the workbook</h2>
      <ol class="steps small"><li>Open GreenCom_Marketing_Operations_Control_System.xlsx in SharePoint and choose File, Save as, Download a copy.</li><li>Pick that file below. Nothing is written until you confirm.</li><li>Run it daily, or before every meeting review and commission run.</li></ol>
      <div class="fld" style="margin-top:12px"><label for="imp-file">Workbook (.xlsx)</label><input id="imp-file" type="file" accept=".xlsx"${admin()?"":" disabled"}></div>
      <p class="small muted">${admin() ? "" : "Importing needs Editor access, because it writes the locked GPS evidence. "}${cks.length ? `${cks.length} app check-ins on record; last import ${fd(last)} ${esc(ftime(last))}.` : "No check-ins imported yet."}</p></div>
    <div class="card"><h2>Download</h2><p class="small muted" style="margin-top:0">For the Director, Finance, payroll, audit and board packs.</p><div class="row">
      <button class="btn pri" data-act="dl-xlsx">Full register (.xlsx)</button><button class="btn" data-act="dl-weekly">Weekly tracker summary</button><button class="btn" data-act="dl-register">Tender Register</button><button class="btn" data-act="dl-pipeline">Pipeline</button><button class="btn" data-act="dl-meetings">Meetings</button><button class="btn" data-act="dl-fees">Fees</button><button class="btn" data-act="dl-payouts">Payout ledger</button><button class="btn" data-act="dl-exp">Past experience</button></div></div>
  </div>${preview}`;
}
/* ----- hosted administration: staff accounts, system settings, audit log ----- */
async function admLoad(){
  S.admLoading = true;
  const A = {};
  try { if (S.isOwner) { Object.assign(A, await GC.api("api/admin.php?action=users")); A.settings = await GC.api("api/admin.php?action=settings"); } } catch(e) { A.error = e.message || "Could not load staff accounts."; }
  try { if (isExec() || S.isOwner) A.audit = (await GC.api("api/admin.php?action=audit")).rows; } catch(e) {}
  S.adm = A; S.admLoading = false; schedule();
}
function usersCard(){
  const A = S.adm || {}, users = (A.users || []).concat([{},{},{}]), dom = (A.domains || ["greencom.co.ke"])[0];
  if (!S.adm) return `<div class="card"><h2>Staff accounts</h2><p class="muted">Loading…</p></div>`;
  const fmtT = ms => ms ? new Date(Number(ms)).toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "never";
  return `<div class="card"><h2>${icon("users")} Staff accounts and roles</h2><p class="small muted" style="margin-top:0">Staff sign in with their own Microsoft 365 account; only addresses ending in <b>@${esc(dom)}</b> that are listed here and active can get in. <b>Role</b> decides which pages, tenders and sign-offs each person gets. <b>Level</b>: 0 none, 1 Marketing Manager, 2 Director, 3 MD/CEO. <b>System admin</b> manages these accounts and settings and does not see commission.</p>
  ${A.error ? `<div class="banner warn">${esc(A.error)}</div>` : ""}
  <form data-form="users"><div class="tbl"><table><thead><tr><th>Name (as it appears in reports)</th><th>Company email</th><th>Role</th><th>Level</th><th>Active</th><th>System admin</th><th>Last sign-in</th></tr></thead><tbody>${users.map((s,i)=>`<tr><td><input type="hidden" name="users.${i}.id" value="${esc(s.id||"")}"><input name="users.${i}.name" value="${esc(s.name)}" aria-label="Name ${i+1}"></td><td><input name="users.${i}.email" type="email" value="${esc(s.email)}" placeholder="name@${esc(dom)}" aria-label="Email ${i+1}"></td><td><select name="users.${i}.role" aria-label="Role ${i+1}"><option></option>${(A.roles||ROLES).map(r=>`<option${s.role===r?" selected":""}>${esc(r)}</option>`).join("")}</select></td><td><select name="users.${i}.level" aria-label="Level ${i+1}">${[0,1,2,3].map(n=>`<option${num(s.level)===n?" selected":""}>${n}</option>`).join("")}</select></td><td><input type="checkbox" name="users.${i}.active"${s.id ? (num(s.active)?" checked":"") : " checked"} aria-label="Active ${i+1}"></td><td><input type="checkbox" name="users.${i}.sysadmin"${num(s.sysadmin)?" checked":""} aria-label="System admin ${i+1}"></td><td class="small muted">${s.id ? fmtT(s.last_login) : "new"}</td></tr>`).join("")}</tbody></table></div>
  <div class="actions" style="margin-top:12px"><button class="btn pri" type="submit">Save staff accounts</button><span class="small muted">To remove someone, untick Active. Accounts are never deleted, so the audit trail stays complete.</span></div></form></div>`;
}
function sysCard(){
  const st = (S.adm || {}).settings; if (!st) return "";
  return `<div class="card"><h2>${icon("cog")} System settings</h2>
  <form class="f" data-form="sysset">
    <div class="fld chk wide"><input type="checkbox" id="ss-ai" name="ai_enabled"${st.ai_enabled?" checked":""}><label for="ss-ai">Switch on the Claude AI features (read tender documents, suggest scores, draft answers and briefs, Ask Claude)</label></div>
    <div class="fld"><label for="ss-key">Anthropic API key</label><input id="ss-key" name="ai_key" type="password" autocomplete="off" placeholder="${st.ai_key_set ? "Saved — type a new key to replace it" : "sk-ant-…"}"><span class="hint">Stored on the server only; never sent to browsers. Usage is billed to Green Com's Anthropic account.</span></div>
    <div class="fld"><label for="ss-model">Claude model</label><input id="ss-model" name="ai_model" value="${esc(st.ai_model)}"></div>
    <div class="fld"><label for="ss-lim">AI requests per person per hour</label><input id="ss-lim" name="ai_hourly_limit" type="number" value="${esc(st.ai_hourly_limit)}"></div>
    <div class="fld chk"><input type="checkbox" id="ss-sop" name="sop_public"${st.sop_public?" checked":""}><label for="ss-sop">Show the full SOPs on the public home page (the Bidding SOP is marked Internal – Confidential)</label></div>
    <div class="actions"><button class="btn pri" type="submit">Save settings</button>${st.ai_sdk ? pill("Claude SDK installed","good") : pill("Claude SDK not installed on the server: run composer install in _gc","warn")}${st.m365 ? pill("Microsoft 365 sign-in configured","good") : pill("Microsoft 365 sign-in not configured","warn")}</div>
  </form>
  <form class="f" data-form="emergpw" style="margin-top:16px"><div class="fld"><label for="ss-pw">Your emergency administrator password</label><input id="ss-pw" name="password" type="password" autocomplete="new-password" placeholder="At least 12 characters"><span class="hint">Used only if Microsoft 365 sign-in is unavailable.</span></div><div class="actions"><button class="btn" type="submit">Set my emergency password</button></div></form></div>`;
}
function auditCard(){
  const rows = (S.adm || {}).audit; if (!rows) return "";
  const q = (S.auditQ || "").toLowerCase();
  const show = rows.filter(r => !q || JSON.stringify(r).toLowerCase().includes(q)).slice(0, 150);
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>${icon("list")} Audit log</h2><span class="row"><input id="audit-q" placeholder="Filter by name, record or action" value="${esc(S.auditQ||"")}" style="max-width:260px"><button class="btn sm" data-act="adm-reload">Refresh</button></span></div><p class="small muted" style="margin-top:0">Every sign-in, change, refusal and setting is recorded with who, when and from where. The latest 400 entries are kept here.</p>
  <div class="tbl"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th><th>IP</th></tr></thead><tbody>${show.map(r => `<tr><td class="small mono">${esc(new Date(Number(r.at)).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))}</td><td class="small">${esc(short(r.name||"system"))}</td><td>${pill(r.action, /denied|failed|locked/.test(r.action)?"bad":/delete/.test(r.action)?"warn":"")}</td><td class="small mono">${esc(r.coll)}${r.doc_id?" / "+esc(r.doc_id):""}</td><td class="small muted">${esc(String(r.detail||"").slice(0,120))}</td><td class="small muted">${esc(r.ip)}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">No entries.</td></tr>`}</tbody></table></div></div>`;
}
function vPolicy(){
  const c = S.cfg, ro = !(admin() || S.isOwner); if (!S.adm && !S.admLoading) admLoad();
  const staff = (c.staff||[]).concat([{},{},{}]).slice(0, Math.max(10,(c.staff||[]).length+2));
  const pplOpts = Object.entries(S.ppl).map(([uid, p]) => [uid, `${(S.prof[uid] && S.prof[uid].name) || "Someone"} · ${p.email || "email not shared"}`]);
  const samples = ["m","fee","d","inv"].reduce((n,k)=>n+list(S[k]).filter(x=>x.sample).length,0);
  const W = c.scWeights || DEFAULT_CFG.scWeights, wsum = SC_CRIT.reduce((a,k)=>a+num(W[k.k]),0);
  return `<div class="head"><div><h1>Policy & settings</h1><p class="sub">Staff accounts, the parameters every calculation reads, and who signs off what. ${ro?"Read only at your level.":""}</p></div></div>
  ${S.isOwner ? usersCard() : ""}${S.isOwner ? sysCard() : ""}${(isExec()||S.isOwner) ? auditCard() : ""}
  <div class="card"><h2>Bidding Department</h2>${form("policy","",[
    ...SC_CRIT.map(k => ({k:"scWeights."+k.k, l:`Weight: ${k.l} (%)`, t:"number"})),
    {k:"bidThreshold",l:"Bid at or above (score /5)",t:"number"},{k:"directorThreshold",l:"Director decides from (score /5)",t:"number"},{k:"decisionDays",l:"Working days to decide Bid/No-Bid",t:"number"},
    {k:"submitBufferH",l:"Submit at least this many hours before closing",t:"number"},{k:"clarBufferDays",l:"Send clarifications this many days before the deadline",t:"number"},{k:"targetMargin",l:"Planned bid margin (fraction)",t:"number"},
    {k:"validityAlertDays",l:"Warn this many days before bid validity expires",t:"number"},{k:"followUpDays",l:"Completion letter follow-up every (days)",t:"number"},{k:"escalateDays",l:"Escalate completion letters after (days)",t:"number"},{k:"reviewDays",l:"PPARB review window (days)",t:"number"}], c, {can:!ro, note: wsum !== 100 ? `Weights now total ${wsum}%: make them total 100%.` : "Appendix B lists two different weightings; these defaults are the table's, which total 100%."})}</div>
  ${isExec() ? `<div class="card ai-card"><h2>${icon("wallet")} Commission rules (Director and MD/CEO only)</h2><p class="small muted" style="margin-top:0">Stored separately and readable only by Editors (Director, MD/CEO, Finance). Staff see their own amounts on My commission, never these rules.</p>${form("commpolicy","",[
    {k:"commRate",l:"Marketing commission rate on net margin (fraction)",t:"number"},{k:"commCap",l:"Maximum marketing commission per deal (0 = none)",t:"number"},{k:"minMarginPct",l:"Minimum net margin for commission",t:"number"},{k:"minVerified",l:"Verified meetings needed",t:"number"},
    {k:"bidCommBM",l:"Bid Manager commission (fraction, every won tender)",t:"number",h:"0.01 = 1%"},{k:"bidCommSA",l:"Senior Associate commission (tenders worked on)",t:"number",h:"0.0035 = 0.35%"},{k:"bidCommJA",l:"Junior Associate commission (tenders worked on)",t:"number",h:"0.0035 = 0.35%"},{k:"bidCommBase",l:"Bidding commission is a share of",t:"select",o:["Contract value ex-VAT","Net commissionable margin"],blank:false},
    {k:"retentionPct",l:"Retention until close-out",t:"number"},{k:"whtComm",l:"Estimated tax on commission",t:"number"}], c, {can:isExec()})}</div>` : ""}
  <div class="card"><h2>Marketing and operations</h2>${form("policy","",[
    {k:"vatRate",l:"VAT rate",t:"number"},{k:"standstillDays",l:"Standstill days after award",t:"number"},
    {k:"tier1Min",l:"Tier 1 minimum budget",t:"number"},{k:"tier2Min",l:"Tier 2 minimum budget",t:"number"},
    {k:"geoRadius",l:"Geofence radius (m)",t:"number"},{k:"minDwell",l:"Minimum time on site (min)",t:"number"},{k:"minChars",l:"Minimum minutes length (characters)",t:"number"},{k:"hospLimit",l:"Hospitality limit per public officer (KES)",t:"number"},
    {k:"feeL1Max",l:"Level 1 approval up to (KES)",t:"number"},{k:"feeL2Max",l:"Level 2 approval up to (KES)",t:"number"},{k:"feeCapPct",l:"Fee cap per tender (fraction of budget)",t:"number"},{k:"retireDays",l:"Days to retire an advance",t:"number"},
    {k:"reportStart",l:"Reporting window start",t:"date"},{k:"reportEnd",l:"Reporting window end",t:"date"}], c, {can:!ro})}</div>
  <div class="card"><h2>Fee categories</h2><form data-form="cats"><div class="tbl"><table><thead><tr><th>Category</th><th class="num">Per-request limit KES</th></tr></thead><tbody>${(c.feeCategories||[]).concat([{}]).map((x,i)=>`<tr><td><input name="cats.${i}.name" value="${esc(x.name)}" aria-label="Category ${i+1}"${ro?" disabled":""}></td><td><input name="cats.${i}.limit" type="number" value="${esc(x.limit)}" aria-label="Limit ${i+1}"${ro?" disabled":""}></td></tr>`).join("")}</tbody></table></div><div class="actions" style="margin-top:12px">${ro?"":`<button class="btn pri" type="submit">Save categories</button>`}</div></form></div>
  ${S.isOwner ? `<div class="card"><h2>Go-live</h2><p class="small muted" style="margin-top:0">${samples ? `${samples} sample record(s) copied from the workbook are in the register. Remove them before real work starts.` : "No sample records remain."}</p>${samples?`<button class="btn bad" data-act="clear-samples">Remove ${samples} sample record(s)</button>`:""}</div>` : ""}`;
}
function vGuide(){
  return `<div class="head"><div><h1>How it works</h1><p class="sub">One system for Marketing, the Bidding Department, Contracts and Commission</p></div></div>
  <div class="grid g2">
    <div class="card"><h2>What you see</h2><ul class="steps small"><li>Everyone sees only the pages, tenders and tabs that belong to their role. Your pages are listed in the sidebar.</li><li>Your commission appears on <b>My commission</b>; nobody else's is shown to you.</li><li>Every approval is a sign-off under your own account; nobody can sign for you.</li>${isExec() ? `<li><b>Director view:</b> Contributors are marketing staff and Associates; Editors are the Director, MD/CEO and Finance. Commission rules, contracts, invoices and payouts are readable by Editors only.</li>` : ""}</ul></div>
    <div class="card"><h2>One tender, end to end</h2><ol class="steps small"><li><b>Marketing</b> logs it, maps stakeholders and lobbies before the advert with GPS-verified meetings.</li><li><b>Bidding Department</b> screens, scores and decides, then plans, clarifies, complies, prices, reviews, gets approval and submits (SOP-01 to SOP-10).</li><li>Evaluation and result (SOP-11); on a win, contract and handover (SOP-12).</li><li><b>Finance</b> records invoices and receipts.</li><li>Completion letters go to the Past Experience Register (SOP-13); lessons learned close the tender (SOP-14).</li></ol></div>
    <div class="card"><h2>Every day</h2><ol class="steps small"><li>Junior Associate checks sources and logs new tenders.</li><li>Senior Associate screens them within 24 hours.</li><li>Staff check in and out of client meetings with the Check-In app.</li><li>Everyone records stage changes the same working day.</li></ol></div>
    <div class="card"><h2>Every week and month</h2><ol class="steps small"><li>Weekly: Bid Manager reviews the tracker and sends the weekly summary to the Director.</li><li>Monthly: Finance updates invoices and pays approved commission through payroll.</li><li>Monthly: Director spot-checks the tracker.</li><li>Quarterly: Bid KPIs to the Director.</li></ol></div>
  </div>`;
}

/* ================= FILES ================= */
function loadXlsx(){ return new Promise((res, rej) => { if (window.XLSX) return res(window.XLSX); const s = document.createElement("script"); s.src = XLSX_URL; s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error("The spreadsheet reader did not load. Check your connection and try again.")); document.head.appendChild(s); }); }
async function saveFile(filename, data){
  if (!S.dl) { toast("Downloads are not available in this view."); return; }
  try { await S.dl.save({filename, data}); } catch(e){ if (e && e.code !== "declined") toast("Download failed: " + (e.message || e.code)); }
}
const csvCell = v => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g,'""') + '"' : v; };
const toCsv = rows => rows.map(r => r.map(csvCell).join(",")).join("\r\n");
function tablePipeline(){ return [["ID","Institution","Project","Budget KES","Tier","Lead","Stage","Tracker status","Bid score /5","Decision","Closing","Valid meetings"]].concat(list(S.t).sort((a,b)=>a.id.localeCompare(b.id)).map(t => { const s = tenderStage(t); return [t.id,t.institution,t.project,num(t.budget),tierOf(t.budget),t.lead,s.s+" "+STAGES[s.s-1],bidStatus(t),scoreOf(t).total??"",s.dec?.v||"",t.closeDate||"",s.valid]; })); }
function tableRegister(){ return [["ID","Reference","Type","Category","Entity","Title","Estimated value","Issue date","Clarification deadline","Closing","Source","Status","Bid Manager","Decision","Decision date","Bid price","Submitted","Method","On time","Result","Result date","Reason","Contract value","Contract no.","Start","End","Technical lead","Certificate","Recommendation","Lessons"]].concat(list(S.t).sort((a,b)=>a.id.localeCompare(b.id)).map(t => { const b = t.bid||{}, d = list(S.d).find(x=>x.tender===t.id)||{}, dec = decisionOf(t), c = b.completion||{}, ot = onTime(t);
  return [t.id,t.ref,t.ttype,t.category,t.institution,t.project,num(t.budget),t.issueDate,t.clarDeadline,t.closeDate,t.source,bidStatus(t),bidTeam(t).bm,dec?.v||"",dOnly(dec?.at),num(b.price)||"",b.submittedAt||"",b.method||"",ot==null?"":ot?"Yes":"No",b.result||"",b.letterDate||"",b.lostReason||b.resultReason||"",num(d.value)||"",d.contractNo||"",d.start||"",d.end||"",d.techLead||bidTeam(t).tech,c.certDate||"",c.recDate||"",(b.lessons||{}).date||""]; })); }
function tableWeekly(){ return [["ID","Entity","Title","Value KES","Status","Closing","Days to close","Next action","Due","Overdue","Bid Manager","Last updated","Help needed from the Director"]].concat(list(S.t).map(t => ({t, s:bidStatus(t)})).filter(x => OPEN_ST(x.s) && (x.s !== "Under Review" || (x.t.closeDate && days(today(), x.t.closeDate) >= 0))).sort((a,b)=>(a.t.closeDate||"9999").localeCompare(b.t.closeDate||"9999")).map(({t,s}) => { const na = nextActionOf(t); return [t.id,t.institution,t.project,num(t.budget),s,t.closeDate||"",t.closeDate?days(today(),t.closeDate):"",na?.text||"",na?.due||"",na&&na.due&&na.due<today()?"Yes":"",bidTeam(t).bm,dOnly(lastUpdated(t)),t.directorHelp||""]; })); }
function tableMeetings(){ return [["ID","Date","Tender","Institution","Staff","Contact","Type","Source","Check-in","Check-out","Distance in m","Distance out m","Minutes on site","Verdict","Flags","Review","Reviewer","Counts","Minutes"]].concat(list(S.m).sort((a,b)=>(a.date||"").localeCompare(b.date||"")).map(m => { const e = meetingEval(m), g = e.gps; return [m.ref||m.id,m.date,m.tender,tLabel(m.tender),m.staff,m.contact,m.type,g.source||"",g.checkIn||"",g.checkOut||"",g.distIn??"",g.distOut??"",e.dwell??"",e.verdict,e.flags.join("; "),e.review.v,e.review.by,e.valid?"Yes":"No",m.minutes||""]; })); }
function tableFees(){ return [["ID","Date","Requested by","Tender","Category","Purpose","Amount KES","Status","Flags","Paid","Retired","Deal cost"]].concat(list(S.fee).sort((a,b)=>(a.date||"").localeCompare(b.date||"")).map(f => { const e = feeEval(f); return [f.ref||f.id,f.date,f.staff,f.tender,f.category,f.purpose,num(f.amount),e.status,e.flags.join("; "),num(e.pay.paid),num(e.pay.retired),e.cost]; })); }
function tablePayouts(){ return [["Payout","Month","Contract","Client","Type","Participant","Role","Share / rate","Gross KES","Est. tax","Net KES","Status","Director","MD/CEO","Payroll ref"]].concat(list(S.po).sort((a,b)=>(a.month||"").localeCompare(b.month||"")).map(p => { const s = poState(p); return [p.id,p.month,p.deal,tLabel(S.d[p.deal]?.tender),p.type||"Marketing",p.participant,p.role||"",num(p.share),num(p.gross),num(p.tax),num(p.net),s.status,s.dir?.name||"",s.md?.name||"",s.paid?.ref||""]; })); }
function tableDeals(){ return [["Contract","Tender","Client","Value KES","Net revenue","Deductions","Margin","Margin %","Entitlement","Cash %","Earned","Retained","Committed","Paid","Payable now","Eligible","Gate 1","Gate 2","Gate 3","Gate 4","Gate 5"]].concat(list(S.d).sort((a,b)=>a.id.localeCompare(b.id)).map(d => { const c = dealCalc(d); return [d.id,d.tender,tLabel(d.tender),num(d.value),c.net,c.ded,c.margin,c.mPct,c.ent,c.cash,c.earned,c.retained,c.committed,c.paid,c.balance,c.eligible?"Yes":"No"].concat(c.gates.map(g => (g.ok?"PASS":"FAIL")+" – "+g.why)); })); }
function tableInvoices(){ return [["Invoice","Contract","Milestone","Date","Due","Amount KES","Received","WHT certificates","Receipt date","Bank ref"]].concat(list(S.inv).map(i => [i.no||i.id,i.deal,i.milestone,i.date,i.due,num(i.amount),num(i.received),num(i.wht),i.receiptDate,i.bankRef])); }
function tableItems(kind){ const cols = ITEM[kind].cols.filter(c => !c[0].startsWith("_")); return [["Tender","Entity"].concat(cols.map(c=>c[1]))].concat(list(S.bi).filter(x=>x.kind===kind).sort((a,b)=>(a.tender||"").localeCompare(b.tender||"")).map(x => [x.tender, tLabel(x.tender)].concat(cols.map(c => typeof x[c[0]] === "boolean" ? (x[c[0]]?"Yes":"No") : x[c[0]] ?? "")))); }
function tableExp(){ const auto = list(S.t).filter(t => completion(t)).map(t => { const b = t.bid||{}, c = b.completion||{}, d = list(S.d).find(x=>x.tender===t.id)||{}; return [t.institution,t.project,num(d.value||b.price||t.budget),d.start||"",completion(t).date||"",c.certDate||"",c.recDate||"",c.link||""]; }); return [["Client","Project","Value KES","Start","Completed","Certificate","Recommendation","Link"]].concat(auto, list(S.exp).map(x => [x.client,x.project,num(x.value),x.start,x.end,x.cert,x.rec,x.link])); }
function tableDocs(){ return [["Document","Issued","Expires","Owner","Link"]].concat(list(S.docs).map(d => [d.name,d.issued,d.expiry,d.owner,d.link])); }
function tableStakeholders(){ return [["Institution","Name","Designation","Role","Influence","Stance","Owner","Next contact"]].concat(list(S.sh).map(p => [p.institution,p.name,p.designation,p.role,p.influence,p.stance,p.owner,p.nextContact])); }
function statementRows(d){ const c = dealCalc(d), t = S.t[d.tender]||{};
  return [["GREEN COM ENTERPRISE SOLUTIONS LIMITED — COMMISSION STATEMENT"],["Contract",d.id],["Client",t.institution||""],["Tender",d.tender+" "+(t.project||"")],["Prepared",today()],[],["Line","KES"],["Contract value as signed ("+(d.vat||"Inclusive")+")",num(d.value)],["Less VAT",c.vat],["Net revenue ex-VAT",c.net]]
  .concat(c.lines.map(l => ["Less "+l[0], l[1]])).concat([["Net commissionable margin",c.margin],["Margin %",c.mPct],["Commission rate",c.cr],["Entitlement at 100% collected",c.ent],["Cash collected %",c.cash],["Earned to date",c.earned],["Retained until close-out",c.retained],["Already proposed/approved/paid",c.committed],["Payable in next run (gross)",c.balance],[],["Gate","Result"]])
  .concat(c.gates.map((g,i) => ["Gate "+(i+1)+": "+g.n, (g.ok?"PASS":"FAIL")+" – "+g.why])).concat([[],["Marketing participant","Share","Payable now (gross)"]]).concat(c.splits.map(s => [s.name, num(s.share), c.balance*num(s.share)]))
  .concat([[],["BIDDING DEPARTMENT COMMISSION — base: "+S.cfg.bidCommBase, c.bid.base],["Status", c.bid.why],["Person","Role","Rate","Entitlement","Earned","Retained","Proposed/paid","Payable now"]]).concat(c.bid.lines.map(L => [L.name, L.role, L.rate, L.ent, L.earned, L.retained, L.committed, L.balance])); }

/* ================= IMPORT ================= */
const serialIso = v => { if (typeof v === "number" && v > 20000) return new Date(Date.UTC(1899,11,30) + Math.round(v*864e5)).toISOString().slice(0,16); if (v instanceof Date) return v.toISOString().slice(0,16); return String(v||"").trim(); };
const codeOf = label => String(label||"").split("|")[0].trim();
async function planImport(file){
  const X = await loadXlsx();
  const wb = X.read(await file.arrayBuffer(), {type:"array"});
  const tr = wb.Sheets["Tender Register"], ml = wb.Sheets["Meeting Log"];
  if (!tr || !ml) throw new Error("This file has no Tender Register or Meeting Log sheet. Pick the Green Com Marketing Operations Control System workbook.");
  const cv = (ws, a) => { const c = ws[a]; return c ? c.v : ""; };
  const writes = []; const p = {tNew:0,tChg:0,tSame:0,cNew:0,cChg:0,cSame:0,mNew:0,mFill:0,skipped:0,writes};
  for (let r = 6; r <= 1005; r++) {
    const inst = String(cv(tr,"C"+r)||"").trim(); if (!inst) continue;
    const code = "T-" + String(r-5).padStart(3,"0");
    const row = {code, institution:inst, project:String(cv(tr,"D"+r)||"").trim(), budget:num(cv(tr,"E"+r)), lead:String(cv(tr,"F"+r)||"").trim(), lobbyStage:String(cv(tr,"G"+r)||"").trim(), status:String(cv(tr,"H"+r)||"").trim()};
    const cur = S.t[code];
    if (!cur) { p.tNew++; writes.push({coll:"tenders", id:code, data:{...row, logged:today()}, whole:true}); }
    else if (["institution","project","budget","lead","lobbyStage","status"].some(k => String(cur[k]??"") !== String(row[k]??""))) { p.tChg++; writes.push({coll:"tenders", id:code, data:row}); }
    else p.tSame++;
  }
  for (let r = 6; r <= 1005; r++) {
    const staff = String(cv(ml,"C"+r)||"").trim(); if (!staff) continue;
    const key = String(cv(ml,"AS"+r)||"").trim(), src = String(cv(ml,"T"+r)||"").trim();
    if (!key || src !== "App GPS") { if (src === "App GPS" && !String(cv(ml,"P"+r)).startsWith("SAMPLE")) p.skipped++; continue; }
    if (!/^[A-Za-z0-9_\-.~:@+]{1,180}$/.test(key)) { p.skipped++; continue; }
    const dist = v => v === "" || v == null ? null : num(v);
    const ck = {key, staff, tender:codeOf(cv(ml,"D"+r)), date:serialIso(cv(ml,"B"+r)).slice(0,10), checkIn:serialIso(cv(ml,"Q"+r)), checkOut:serialIso(cv(ml,"U"+r)), inLat:num(cv(ml,"R"+r)), inLon:num(cv(ml,"S"+r)), outLat:cv(ml,"V"+r)===""?null:num(cv(ml,"V"+r)), outLon:cv(ml,"W"+r)===""?null:num(cv(ml,"W"+r)), distIn:dist(cv(ml,"X"+r)), distOut:dist(cv(ml,"Y"+r)), radius:num(cv(ml,"H"+r))||S.cfg.geoRadius, workbookId:String(cv(ml,"A"+r)||""), syncLog:String(cv(ml,"AT"+r)||"")};
    const cur = S.ck[key];
    const same = cur && ["staff","tender","date","checkIn","checkOut","distIn","distOut","radius"].every(k => String(cur[k]??"") === String(ck[k]??""));
    if (!cur) { p.cNew++; writes.push({coll:"checkins", id:key, data:{...ck, importedAt:nowIso()}, whole:true}); }
    else if (!same) { p.cChg++; writes.push({coll:"checkins", id:key, data:{...ck, importedAt:nowIso()}, whole:true}); }
    else p.cSame++;
    const mid = "app-" + key, m = S.m[mid];
    const txt = c => String(cv(ml,c+r)||"").trim();
    const fromWb = {contact:txt("I"), designation:txt("J"), ceoPresent:txt("K")==="Yes", ceoName:txt("L"), execPresent:txt("M"), type:txt("O")||"Physical visit", purpose:txt("P"), evidence:txt("AB"), evidenceRef:txt("AC"), minutes:txt("AD"), ceoNotes:txt("AE"), decisions:txt("AF"), nextStep:txt("AG"), followUp:serialIso(cv(ml,"AH"+r)).slice(0,10)};
    if (!m) { p.mNew++; writes.push({coll:"meetings", id:mid, data:{ref:ck.workbookId||mid, appKey:key, tender:ck.tender, date:ck.date, staff, source:"App GPS", ...fromWb}, whole:true}); }
    else { const fill = {}; Object.entries(fromWb).forEach(([k,v]) => { if (v && !m[k]) fill[k] = v; }); if (Object.keys(fill).length) { p.mFill++; writes.push({coll:"meetings", id:mid, data:fill}); } }
  }
  return p;
}

/* ================= FORM SUBMITS ================= */
const SUBMIT = {
  async tender(v, id){ if (await save("tenders", id, v)) toast("Register entry saved"); },
  async "ai-chat"(){ const i = document.getElementById("ai-in"); const q = i ? i.value : ""; if (i) i.value = ""; aiSend(q); },
  async "new-tender"(v){ if (!v.institution) return toast("Enter the procuring entity.");
    const dup = similarTender(v.ref, v.institution, v.project); const key = (v.ref||"") + "|" + v.institution + "|" + v.project;
    if (dup && S.dupAck !== key) { S.dupAck = key; S.dirty = "new-tender"; toast(`Possible duplicate: ${dup.t.id} ${dup.t.institution} has the ${dup.why}. Press Log tender again to log it anyway.`); throw "dup"; }
    const id = nextId("T-","t",3); if (await save("tenders", id, {...v, code:id, logged:v.logged||today()}, true)) { toast("Tender "+id+" logged: status Under Review"); S.from = "tracker"; S.tab.tender = "decide"; location.hash = "tender-"+id; } },
  async screen(v, id){ if (await save("tenders", id, {screen:v.screen})) toast(screenOf({screen:v.screen}).pass ? "Screen passed: complete the scorecard" : "Screen saved"); },
  async sc(v, id){ const sc = v.sc || {}; const crit = {}; SC_CRIT.forEach(k => { const x = sc.crit && sc.crit[k.k]; if (has(x)) crit[k.k] = Number(x); }); sc.crit = crit; if (await save("tenders", id, {sc})) { const s = scoreOf({sc}); toast(`Scorecard saved: ${s.total==null?"not complete":s.total.toFixed(2)+" · "+s.band}`); } },
  async bidpart(v, id){ const t = S.t[id], old = t.bid || {}, nb = v.bid || {};
    if (has(nb.submittedAt) && nb.submittedAt && !safeUrl(nb.receipt ?? old.receipt)) return toast("Add the official receipt link (https://…) before recording the bid as submitted.");
    if (nb.result === "Lost" && !(nb.lostReason || old.lostReason)) return toast("A lost bid needs a reason.");
    if (has(nb.price) && num(nb.price) !== num(old.price) && approvalOf(t)) toast("Price changed: the Director's approval and both arithmetic checks are now void.");
    if (nb.submittedAt && !old.submittedAt) nb.submittedRecordedAt = nowIso();
    if (nb.result && !old.result) nb.resultRecordedAt = nowIso();
    const patch = {bid:nb};
    if (nb.result === "Won") patch.lobbyStage = "Tender Awarded"; else if (nb.result === "Lost") patch.lobbyStage = "Tender Lost";
    if (await save("tenders", id, patch)) toast("Saved"); },
  async final(v, id){ if (await save("tenders", id, {bid:{final:(v.bid||{}).final||{}}})) toast("Checklist saved"); },
  async handover(v, id){ if (await save("tenders", id, {bid:{handover:(v.bid||{}).handover||{}}})) toast("Handover saved"); },
  async item(v, ref){ const [kind, tid, iid] = ref.split("|"); const id = iid || ("B-" + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
    if (kind === "doc" && !v.name) return toast("Name the document.");
    if (await save("biditems", id, iid ? v : {...v, kind, tender:tid, createdAt:nowIso(), createdBy:S.uid||""}, !iid)) { toast(iid ? "Entry saved" : "Entry added"); S.editItem = null; } },
  async stakeholder(v, tid){ const t = S.t[tid]; if (!t) return; if (!v.name) return toast("Enter the person's name."); const id = "P-" + Date.now().toString(36); if (await save("stakeholders", id, {...v, institution:t.institution}, true)) toast("Stakeholder added"); },
  async meeting(v, id){
    const isNew = !id, cur = id ? S.m[id] : null;
    if (cur && cur.appKey) { delete v.tender; delete v.date; delete v.staff; }
    else if (!v.tender || !v.date || !v.staff) return toast("Tender, date and staff member are required.");
    const newId = isNew ? nextId("M-","m",4) : id;
    if (await save("meetings", newId, isNew ? {ref:newId, source:"Manual entry", ...v} : v, isNew)) { toast(isNew ? "Meeting "+newId+" logged as a manual entry" : "Meeting saved"); S.editMeeting = null; S.newMeeting = null; }
  },
  async fee(v){ if (!v.tender || !num(v.amount) || !v.category) return toast("Tender, category and amount are required."); const id = nextId("FR-","fee",4); if (await save("fees", id, {...v, ref:id}, true)) toast("Fee request "+id+" submitted"); },
  async "fee-pay"(v, id){ if (!amFinance()) return toast("Only Finance records payments."); if (await signoff(`fee:${id}:pay`, {paid:num(v.paid), paidDate:v.paidDate||"", retired:num(v.retired), retiredDate:v.retiredDate||""})) { toast("Payment details signed off"); S.feePay = null; } },
  async deal(v, id){ if (await save("deals", id, v)) toast("Contract saved"); },
  async split(v, id){ const splits = (v.splits||[]).map(s => s && s.name ? {name:s.name, share:num(s.sharePct)/100} : null).filter(Boolean); if (await save("deals", id, {splits})) toast("Split saved"); },
  async invoice(v, id){ const d = route().id; if (!v.amount) return toast("Enter the invoice amount."); if (num(v.received) > 0 && !v.bankRef) return toast("A receipt needs a bank reference."); const nid = id || ("I-" + Date.now().toString(36)); if (await save("invoices", nid, id ? v : {...v, deal:d}, !id)) { toast("Invoice saved"); S.editInv = null; setTimeout(() => publishStatements(), 1500); } },
  async doc(v, id){ if (!v.name) return toast("Choose the document."); const nid = id || ("DOC-" + Date.now().toString(36)); const kind = v.name; const nm = v.detail ? kind + " – " + v.detail : kind; if (await save("documents", nid, {...v, kind, name:nm}, !id)) { toast("Document saved"); S.editDoc = null; } },
  async exp(v, id){ if (!v.client || !v.project) return toast("Client and project are required."); const nid = id || ("X-" + Date.now().toString(36)); if (await save("experience", nid, v, !id)) { toast("Project saved"); S.editExp = null; } },
  async lib(v, id){ if (!v.title) return toast("Give the content a title."); const nid = id || ("L-" + Date.now().toString(36)); if (await save("library", nid, v, !id)) { toast("Content saved"); S.editLib = null; } },
  async policy(v){ if (!admin() && !S.isOwner) return; const cfg = {...S.main, ...v}; if (v.scWeights) cfg.scWeights = {...(S.main.scWeights||S.cfg.scWeights||{}), ...v.scWeights}; await cfgSave(cfg) && toast("Policy saved"); },
  async commpolicy(v){ if (!isExec()) return; const body = {}; COMM_KEYS.forEach(k => { if (k in v) body[k] = v[k]; }); try { await S.db.doc("secure/commission").set({...S.secure, ...body, updatedAt:nowIso()}); toast("Commission rules saved"); } catch(e){ toast("Only Editors can change commission rules."); } },
  async staff(v){ if (!admin()) return; const staff = (v.staff||[]).filter(s => s && s.name).map(s => ({name:s.name, email:(s.email||"").toLowerCase(), level:Number(s.level)||0, role:s.role||"", uid:s.uid||""}));
    const uids = staff.map(s => s.uid).filter(Boolean); if (new Set(uids).size !== uids.length) return toast("One account is linked to two staff rows. Each person can be linked once.");
    await cfgSave({...S.cfg, staff}) && toast("Staff saved"); },
  async users(v){ if (!S.isOwner) return; const users = (v.users||[]).filter(u => u && (u.email || u.name)).map(u => ({id:Number(u.id)||0, name:u.name, email:u.email, role:u.role, level:Number(u.level)||0, active:!!u.active, sysadmin:!!u.sysadmin}));
    try { const r = await GC.api("api/admin.php?action=save_users", {method:"POST", body:JSON.stringify({users})}); toast(r.errors && r.errors.length ? `Saved ${r.saved}. Not saved: ${r.errors.join("; ")}` : `${r.saved} account(s) saved`); S.adm = null; GC.sync(); } catch(e) { toast(e.message || "Could not save staff accounts."); } },
  async sysset(v){ if (!S.isOwner) return; const body = {ai_enabled:!!v.ai_enabled, ai_model:v.ai_model, ai_hourly_limit:v.ai_hourly_limit, sop_public:!!v.sop_public}; if (v.ai_key) body.ai_key = v.ai_key;
    try { await GC.api("api/admin.php?action=save_settings", {method:"POST", body:JSON.stringify(body)}); toast("Settings saved. Reload the page to apply AI changes."); S.adm = null; } catch(e) { toast(e.message || "Could not save settings."); } },
  async emergpw(v){ try { await GC.api("api/admin.php?action=set_password", {method:"POST", body:JSON.stringify({password:v.password})}); toast("Emergency password set"); } catch(e) { toast(e.message || "Could not set the password."); } },
  async cats(v){ if (!admin() && !S.isOwner) return; const cats = (v.cats||[]).filter(c => c && c.name).map(c => ({name:c.name, limit:num(c.limit)})); await cfgSave({...S.cfg, feeCategories:cats}) && toast("Categories saved"); }
};
async function cfgSave(cfg){ if (!S.db) return false; const body = clone(cfg); COMM_KEYS.forEach(k => delete body[k]); delete body.id; try { await S.db.doc("config/main").set({...body, updatedAt:nowIso()}); return true; } catch(e){ toast("Only the owner and editors can change policy."); return false; } }

/* ================= CLICK ACTIONS ================= */
const ACT = {
  tab(el){ S.tab[el.dataset.scope] = el.dataset.tab; S.editInv = null; S.editItem = null; S.dirty = null; render(); },
  cancel(){ S.dirty = null; S.editMeeting = null; S.feePay = null; S.editInv = null; S.editDoc = null; S.editItem = null; S.editExp = null; S.editLib = null; render(); },
  tf(el){ S.tf.status = el.dataset.v; render(); },
  "new-tender"(){ if (document.getElementById("new-tender-card")) return; document.getElementById("view").insertAdjacentHTML("afterbegin", `<div class="card" id="new-tender-card"><h2>Log a tender (SOP-01)</h2>${form("new-tender","",[{k:"ref",l:"Tender reference number"},{k:"ttype",l:"Type",t:"select",o:TTYPES},{k:"category",l:"Category",t:"select",o:CATEGORIES},{k:"institution",l:"Procuring entity"},{k:"project",l:"Title",wide:true},{k:"budget",l:"Estimated value (KES)",t:"number"},{k:"issueDate",l:"Issue date",t:"date"},{k:"clarDeadline",l:"Clarification deadline",t:"date"},{k:"closeDate",l:"Closing date and time",t:"datetime-local"},{k:"source",l:"Source",t:"select",o:SOURCES},{k:"sourceLink",l:"Source link",ph:"https://…"},{k:"lead",l:"Marketing lead",t:"select",o:staffOpts()}],{},{submit:"Log tender",cancel:true})}</div>`); S.dirty = "new-tender"; },
  "log-meeting"(el){ S.editMeeting = "new"; S.newMeeting = el.dataset.tender ? {tender:el.dataset.tender} : {}; if (route().name !== "meetings") location.hash = "meetings"; else render(); window.scrollTo({top:0}); },
  "edit-meeting"(el){ S.editMeeting = el.dataset.id; if (route().name !== "meetings") location.hash = "meetings"; else render(); window.scrollTo({top:0}); },
  "item-edit"(el){ S.editItem = el.dataset.id; render(); },
  async "add-typical"(el){ const tid = el.dataset.id; S.busy = true; let n = 0; for (const name of TYPICAL_DOCS) { const id = "B-" + Date.now().toString(36) + Math.random().toString(36).slice(2,6); const cd = list(S.docs).find(d => d.name.toLowerCase().startsWith(name.toLowerCase().split(" ")[0]) && name.split(" ")[0].length > 3); if (await save("biditems", id, {kind:"doc", tender:tid, name, companyDoc:cd?cd.id:"", status:"Missing", signed:false, createdAt:nowIso(), createdBy:S.uid||""}, true)) n++; } S.busy = false; toast(`${n} documents added: remove any the tender does not ask for`); render(); },
  async review(el){ const m = S.m[el.dataset.id]; if (!S.staff || S.staff.name === m.staff) return toast("You cannot review your own meeting."); if (await signoff("mtg:"+m.id, {v:el.dataset.v})) toast("Meeting " + el.dataset.v.toLowerCase()); },
  async "clear-quiet"(el){ if (myLvl() < 2) return; if (await signoff("quiet:"+el.dataset.id, {v:"Cleared"})) toast("Quiet-period flag cleared"); },
  async decide(el){ const t = S.t[el.dataset.id], s = scoreOf(t); const note = (document.getElementById("dec-note")||{}).value || "", conditions = (document.getElementById("dec-cond")||{}).value || "";
    if (myLvl() < 2 && !(amBM() && !borderline(s.total) && !s.mand && s.total != null)) return toast("Borderline or failed scorecards go to the Director.");
    if (el.dataset.v !== "No-Bid" && s.knock) return toast("An unresolved knock-out item is always a No-Bid.");
    if (el.dataset.v === "Bid with conditions" && !conditions.trim()) return toast("State the conditions.");
    if (await signoff("dec:"+t.id, {v:el.dataset.v, note, conditions, score:s.total, mand:s.mand})) toast(el.dataset.v + " recorded"); },
  async "doc-sign"(el){ if (!amBM()) return; if (await signoff(`docs:${el.dataset.id}:${el.dataset.k}`, {v:"Signed off"})) toast("Checklist signed off"); },
  async arith(el){ const t = S.t[el.dataset.id], k = el.dataset.k; if (k === "bm" ? !amBM() : !amRole("Senior Associate")) return; if (await signoff(`arith:${t.id}:${k}`, {v:"Checked", price:num(t.bid && t.bid.price)})) toast("Arithmetic check recorded"); },
  async legal(el){ if (!amRole("Legal Reviewer")) return; if (await signoff("legal:"+el.dataset.id, {v:"Reviewed"})) toast("Legal review recorded"); },
  async "approve-bid"(el){ const t = S.t[el.dataset.id]; if (myLvl() < 2) return; if (!approvalPrereqs(t).every(p => p[1])) return toast("Complete every prerequisite first."); const sig = (document.getElementById("appr-sig")||{}).value || ""; if (await signoff("appr:"+t.id, {v:"Approved", price:num(t.bid && t.bid.price), signatory:sig})) toast("Bid approved"); },
  async "final-sign"(el){ if (!amBM()) return; if (await signoff("final:"+el.dataset.id, {v:"Signed off"})) toast("Final checklist signed off"); },
  async "tech-ack"(el){ if (!amRole("Technical Lead")) return; if (await signoff("hand:"+el.dataset.id, {v:"Acknowledged"})) toast("Handover acknowledged: the technical team now owns delivery"); },
  async "tech-done"(el){ if (!amRole("Technical Lead")) return; const date = (document.getElementById("comp-date")||{}).value || today(), scope = (document.getElementById("comp-scope")||{}).value || ""; if (!scope.trim()) return toast("Describe the scope delivered and the acceptance evidence."); if (await signoff("done:"+el.dataset.id, {v:"Complete", date, scope})) toast("Completion confirmed"); },
  async letters(el){ if (!amRole("Senior Associate")) return; if (await signoff("letters:"+el.dataset.id, {v:"Checked"})) toast("Letters checked"); },
  async "new-deal"(el){ const tid = el.dataset.tender, t = S.t[tid]; if (list(S.d).some(d => d.tender === tid)) return toast("This tender already has a contract."); const id = nextId("D-","d",3);
    if (await save("deals", id, {tender:tid, value:num(t.bid && t.bid.price) ? Math.round(num(t.bid.price)*(1+S.cfg.vatRate)) : num(t.budget), vat:"Inclusive", awardDate:(t.bid && t.bid.letterDate)||"", techLead:bidTeam(t).tech, costs:{}, splits:[]}, true)) { toast("Contract "+id+" opened"); location.hash = "deal-"+id; } },
  async "deal-approve"(el){ const d = S.d[el.dataset.id], k = el.dataset.k; if (myLvl() < (k === "md" ? 3 : 2)) return; if ((d.splits||[]).some(s => s && s.name === S.staff.name)) return toast("You hold a share in this deal, so you cannot approve it.");
    if (await signoff(`deal:${d.id}:${k}`, {v:"Approved"})) toast("Approval recorded"); },
  "edit-inv"(el){ S.editInv = el.dataset.id; render(); },
  "edit-doc"(el){ S.editDoc = el.dataset.id; render(); },
  "exp-edit"(el){ S.editExp = el.dataset.id; render(); },
  "lib-edit"(el){ S.editLib = el.dataset.id; render(); },
  async del(el){ if (el.dataset.confirm !== "1") { el.dataset.confirm = "1"; el.textContent = "Confirm remove"; setTimeout(()=>{ if (el.isConnected) { el.dataset.confirm=""; el.textContent="Remove"; } }, 4000); return; } try { await S.db.collection(el.dataset.coll).doc(el.dataset.id).delete(); toast("Removed"); } catch(e){ toast("Could not remove: " + (e.message||"")); } },
  async "fee-dec"(el){ const f = S.fee[el.dataset.id]; if (!S.staff || S.staff.name === f.staff) return toast("You cannot approve your own request."); if (await signoff(`fee:${f.id}:${el.dataset.k}`, {v:el.dataset.v})) toast("Decision recorded"); },
  "fee-pay"(el){ S.feePay = el.dataset.id; render(); window.scrollTo({top:0}); },
  async run(){ if (!admin()) return; const month = (document.getElementById("run-month")||{}).value || S.month; S.month = month; const cfg = S.cfg; let n = 0; S.busy = true;
    const row = (d, id, extra, gross) => save("payouts", id, {deal:d.id, month, gross, tax:Math.round(gross*cfg.whtComm*100)/100, net:Math.round(gross*(1-cfg.whtComm)*100)/100, proposedBy:S.staff?.name||"", proposedAt:today(), ...extra}, true);
    for (const d of list(S.d)) { const c = dealCalc(d);
      if (c.eligible && c.balance > 0.5) { if (!c.splitOk) toast(d.id + " marketing split does not total 100%: skipped");
        else for (let i = 0; i < c.splits.length; i++) { const s = c.splits[i], id = `${d.id}_${month}_${i+1}`; if (S.po[id]) continue; if (await row(d, id, {type:"Marketing", participant:s.name, role:"Marketing share", share:num(s.share)}, Math.round(c.balance*num(s.share)*100)/100)) n++; } }
      for (let j = 0; j < c.bid.lines.length; j++) { const L = c.bid.lines[j], id = `${d.id}_${month}_B${j+1}`; if (L.balance <= 0.5 || S.po[id]) continue; if (await row(d, id, {type:"Bidding", participant:L.name, role:L.role, share:L.rate}, Math.round(L.balance*100)/100)) n++; } }
    S.busy = false; toast(n ? `${n} payout row(s) proposed for ${month}` : "Nothing new to propose for " + month); await publishStatements(); render(); },
  async po(el){ const k = el.dataset.k, id = el.dataset.id;
    if (k === "rev" && el.dataset.confirm !== "1") { el.dataset.confirm = "1"; el.textContent = "Confirm reverse"; return; }
    let val = {v:"Approved"};
    if (k === "paid") { const ref = (document.getElementById("ref-"+id)||{}).value || ""; if (!ref.trim()) return toast("Enter the payroll reference first."); val = {v:"Paid", ref:ref.trim()}; }
    if (k === "rev") val = {v:"Reversed"};
    if (await signoff(`po:${id}:${k}`, val)) { toast({dir:"Director approval recorded", md:"Approved for payroll", paid:"Marked paid", rev:"Payout reversed"}[k]); setTimeout(() => publishStatements(), 1500); } },
  "auto-link"(){ const sel = document.querySelectorAll('select[name$=".uid"]'); let n = 0;
    sel.forEach(s => { const i = s.name.split(".")[1]; const em = (document.querySelector(`input[name="staff.${i}.email"]`)||{}).value; if (!em || s.value) return; const hit = Object.entries(S.ppl).find(([,p]) => (p.email||"").toLowerCase() === em.toLowerCase()); if (hit) { s.value = hit[0]; n++; } });
    S.dirty = "staff"; toast(n ? `${n} suggested link(s). Check the names, then Save staff.` : "No matches. People appear here after they open this page once."); },
  async "clear-samples"(el){ if (!S.isOwner) return; if (el.dataset.confirm !== "1") { el.dataset.confirm = "1"; el.textContent = "Confirm: remove all sample records"; return; }
    S.busy = true; let n = 0;
    for (const [coll, key] of [["invoices","inv"],["deals","d"],["fees","fee"],["meetings","m"]]) for (const x of list(S[key]).filter(x => x.sample)) { try { await S.db.collection(coll).doc(x.id).delete(); n++; } catch(e){} }
    S.busy = false; toast(`${n} sample record(s) removed`); render(); },
  async "imp-run"(el){ const p = S.imp && S.imp.plan; if (!p || !admin()) return; el.disabled = true; S.busy = true; const prog = document.getElementById("imp-progress"); let ok = 0, bad = 0;
    for (const w of p.writes) { if (await save(w.coll, w.id, w.data, w.whole)) ok++; else bad++; if (prog) prog.textContent = `${ok+bad} of ${p.writes.length}…`; }
    S.busy = false; S.imp = null; toast(`Import finished: ${ok} written${bad?`, ${bad} failed`:""}`); render(); },
  "imp-clear"(){ S.imp = null; render(); },
  palette(){ S.pal = true; S.palIdx = 0; renderPalette(); setTimeout(() => { const i = document.getElementById("pal-q"); if (i) i.focus(); }, 20); },
  "pal-pick"(el){ palPick(+el.dataset.i); },
  "ai-open"(){ aiOpen(); },
  "ai-close"(){ S.aiOpen = false; renderAi(); },
  "ai-clear"(){ if (S.chatCtl) S.chatCtl.abort(); S.chat = []; S.chatBusy = false; renderAi(); },
  "ai-stop"(){ if (S.chatCtl) S.chatCtl.abort(); },
  "ai-sugg"(el){ aiSend(el.dataset.q); },
  "new-tender-go"(){ if (route().name !== "tracker") { location.hash = "tracker"; setTimeout(() => ACT["new-tender"](), 60); } else ACT["new-tender"](); },
  "reader-go"(el){ const tid = el.dataset && el.dataset.id || null; S.reader = {open:true, tid}; if (tid) { S.tab.tender = "overview"; if (route().id !== tid) location.hash = "tender-" + tid; else render(); } else if (route().name !== "tracker") location.hash = "tracker"; else render(); window.scrollTo({top:0}); },
  "reader-run"(){ readTender(); },
  "reader-stop"(){ if (S.reader.ctl) S.reader.ctl.abort(); },
  "reader-close"(){ S.reader = {open:false}; render(); },
  "reader-reset"(){ S.reader = {open:true, tid:S.reader.tid}; render(); },
  "reader-apply"(el){ applyReader(el.dataset.id || S.reader.tid || null); },
  advise(el){ adviseScore(el.dataset.id); },
  "ai-stop-sc"(el){ const A = S.aiSc[el.dataset.id]; if (A && A.ctl) A.ctl.abort(); },
  "use-advice"(el){ const r = (S.aiSc[el.dataset.id]||{}).result; if (!r) return; const set = (name, v) => { const f = document.querySelector(`[name="${name}"]`); if (f && v != null) f.value = String(v); };
    set("sc.p1Elig", r.p1Elig); set("sc.p1Tech", r.p1Tech); SC_CRIT.forEach(c => set("sc.crit."+c.k, r.scores && r.scores[c.k] && r.scores[c.k].score));
    if ((r.knockouts||[]).length) { const k = document.querySelector('[name="sc.knockouts"]'); if (k && !k.value.trim()) k.value = r.knockouts.join("; "); }
    S.dirty = "sc"; toast("Scorecard filled from Claude's suggestion. Review it, then Save scorecard."); },
  "draft-clar"(el){ draftClar(el.dataset.id); },
  async "add-clar"(el){ const tid = el.dataset.id, A = S.aiClar[tid]; if (!A || !A.result) return; const picks = [...document.querySelectorAll(".clar-pick:checked")].map(c => A.result[+c.dataset.i]).filter(Boolean); S.busy = true; let n = items(tid,"clar").length, added = 0;
    for (const q of picks) { n++; if (await save("biditems", "B-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), {kind:"clar", tender:tid, no:String(n), clause:String(q.clause||""), question:String(q.question||""), createdAt:nowIso(), createdBy:S.uid||"", ai:true}, true)) added++; }
    S.busy = false; S.aiClar[tid] = {}; toast(`${added} question(s) added to the Clarification Log`); render(); },
  "draft-ans"(el){ draftAnswer(el.dataset.id); },
  "draft-stop"(el){ const A = S.aiDraft[el.dataset.id]; if (A && A.ctl) A.ctl.abort(); },
  "draft-close"(el){ delete S.aiDraft[el.dataset.id]; render(); },
  "draft-copy"(el){ copyText((S.aiDraft[el.dataset.id]||{}).text || ""); },
  "brief-go"(){ if (route().name !== "tracker") location.hash = "tracker"; writeBrief(); },
  "brief-stop"(){ if (S.brief.ctl) S.brief.ctl.abort(); },
  "brief-copy"(){ copyText(S.brief.text || ""); },
  "brief-close"(){ S.brief = {}; render(); },
  "check-min"(){ checkMinutes(); },
  "adm-reload"(){ S.adm = null; render(); },
  async "publish-stmts"(){ if (!admin()) return; const n = await publishStatements(); toast(n ? `${n} staff statement(s) updated` : "Staff statements are already up to date"); },
  "dl-pipeline"(){ saveFile(`GreenCom_Pipeline_${today()}.csv`, toCsv(tablePipeline())); },
  "dl-register"(){ saveFile(`GreenCom_Tender_Register_${today()}.csv`, toCsv(tableRegister())); },
  "dl-weekly"(){ saveFile(`GreenCom_Tracker_Weekly_Summary_${today()}.csv`, toCsv(tableWeekly())); },
  "dl-kpis"(){ const q = S.quarter || qOf(today()); saveFile(`GreenCom_Bid_KPIs_${q}.csv`, toCsv([["KPI","Value","Detail"]].concat(bidKpis(q)))); },
  "dl-exp"(){ saveFile(`GreenCom_Past_Experience_${today()}.csv`, toCsv(tableExp())); },
  "dl-meetings"(){ saveFile(`GreenCom_Meetings_${today()}.csv`, toCsv(tableMeetings())); },
  "dl-fees"(){ saveFile(`GreenCom_Fees_${today()}.csv`, toCsv(tableFees())); },
  "dl-payouts"(){ saveFile(`GreenCom_Payouts_${today()}.csv`, toCsv(tablePayouts())); },
  "dl-statement"(el){ const d = S.d[el.dataset.id]; if (d) saveFile(`GreenCom_Commission_Statement_${d.id}_${today()}.csv`, toCsv(statementRows(d))); },
  async "dl-xlsx"(){ try { const X = await loadXlsx(); const wb = X.utils.book_new();
      [["Tender Register",tableRegister()],["Tracker (open)",tableWeekly()],["Pipeline",tablePipeline()],["Compliance matrix",tableItems("req")],["Mandatory documents",tableItems("doc")],["Clarification Log",tableItems("clar")],["Client contact log",tableItems("act")],["Review Log",tableItems("rev")],["Cost models",tableItems("cost")],["Past experience",tableExp()],["Meetings",tableMeetings()],["Fees",tableFees()],["Contracts",tableDeals()],["Invoices",tableInvoices()],["Payouts",tablePayouts()],["Documents",tableDocs()],["Stakeholders",tableStakeholders()]].forEach(([n, rows]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), n));
      const out = X.write(wb, {bookType:"xlsx", type:"array"}); await saveFile(`GreenCom_Register_${today()}.xlsx`, out); } catch(e){ toast(e.message || "Could not build the workbook."); } }
};

document.addEventListener("click", e => {
  const wl = e.target.closest("a[data-worktab]"); if (wl && wl.dataset.worktab && wl.dataset.worktab !== "meetings") { S.tab.tender = wl.dataset.worktab; S.from = "tracker"; }
  const a = e.target.closest("[data-act]");
  if (a) { e.preventDefault(); const f = ACT[a.dataset.act]; if (f) f(a); return; }
  const row = e.target.closest("tr[data-go]");
  if (row && !e.target.closest("a,button,input,select")) { if (row.dataset.from) S.from = row.dataset.from; else if (route().name === "pipeline") S.from = "pipeline"; if (row.dataset.tab) S.tab.tender = row.dataset.tab; location.hash = row.dataset.go.slice(1); }
});
document.addEventListener("submit", async e => {
  const fm = e.target.closest("form[data-form]"); if (!fm) return; e.preventDefault();
  const h = SUBMIT[fm.dataset.form]; if (!h) return;
  const btn = fm.querySelector("button[type=submit]"); if (btn) btn.disabled = true;
  try { await h(readForm(fm), fm.dataset.id || ""); } catch(err) { if (err === "dup") { if (btn && btn.isConnected) btn.disabled = false; return; } throw err; } finally { if (btn && btn.isConnected) btn.disabled = false; }
  S.dirty = null; render();
});
function copyText(txt){ if (!txt) return; try { navigator.clipboard.writeText(txt).then(() => toast("Copied"), () => toast("Copy blocked: select the text and copy it manually.")); } catch(e) { toast("Copy blocked: select the text and copy it manually."); } }
document.addEventListener("keydown", e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "");
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); S.pal ? (S.pal = false, renderPalette()) : ACT.palette(); return; }
  if (e.key === "/" && !typing && !S.pal) { e.preventDefault(); ACT.palette(); return; }
  if (S.pal) {
    if (e.key === "Escape") { S.pal = false; renderPalette(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); S.palIdx = Math.min((S.palRes||[]).length-1, (S.palIdx||0)+1); renderPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); S.palIdx = Math.max(0, (S.palIdx||0)-1); renderPalette(); }
    else if (e.key === "Enter") { e.preventDefault(); palPick(S.palIdx||0); }
    return;
  }
  if (e.key === "Escape" && S.aiOpen) { S.aiOpen = false; renderAi(); }
});
document.addEventListener("input", e => { if (e.target.id === "pal-q") { S.palIdx = 0; renderPalette(); } }, true);
document.addEventListener("input", e => {
  const id = e.target.id;
  if (id === "flt-q" || id === "flt-stage" || id === "flt-lead" || id === "flt-tier") { S.filter[id.slice(4)] = e.target.value; const b = document.getElementById("pipe-body"); if (b) b.innerHTML = pipeRows(); return; }
  if (id === "tf-q") { S.tf.q = e.target.value; const b = document.getElementById("tr-body"); if (b) { const tmp = document.createElement("div"); tmp.innerHTML = vTracker(); const nb = tmp.querySelector("#tr-body"); if (nb) b.innerHTML = nb.innerHTML; } return; }
  if (id === "tf-status") { S.tf.status = e.target.value; render(); return; }
  if (id === "kpi-q") { S.quarter = e.target.value; render(); return; }
  if (id === "run-month") { S.month = e.target.value; return; }
  if (id === "dec-note" || id === "dec-cond" || id === "comp-scope" || id === "comp-date") { S.dirty = "inline"; return; }
  const fm = e.target.closest("form[data-form]"); if (fm) S.dirty = fm.dataset.form;
});
document.addEventListener("change", e => { if (e.target.id === "audit-q") { S.auditQ = e.target.value; render(); } });
document.addEventListener("change", async e => {
  if (e.target.id !== "imp-file" || !e.target.files || !e.target.files[0]) return;
  const file = e.target.files[0];
  S.imp = {name:file.name}; toast("Reading " + file.name + "…");
  try { S.imp.plan = await planImport(file); } catch(err){ S.imp.error = err.message || String(err); }
  render();
});
window.addEventListener("hashchange", () => { S.dirty = null; S.editInv = null; S.editDoc = null; S.feePay = null; S.editItem = null; S.editExp = null; S.editLib = null; const r = route().name; if (r !== "meetings") S.editMeeting = null; if (r === "tracker" || r === "pipeline") S.from = r; render(); window.scrollTo({top:0}); });

/* ================= BOOT ================= */
async function boot(){
  render();
  if (!window.claude || !window.claude.use) { S.dbState = "off"; render(); return; }
  const timer = setTimeout(() => { if (S.dbState === "loading") { S.dbState = "slow"; schedule(); } }, 10000);
  const [db, user, dl, ai] = await Promise.all([window.claude.use("db"), window.claude.use("user"), window.claude.use("downloads"), window.claude.use("sample")]);
  S.user = user; S.dl = dl; S.ai = ai || null;
  if (user) { try { const m = await user.me(); S.uid = m.id; S.email = (m.email||"").toLowerCase() || null; S.canEdit = !!m.canEdit; S.isOwner = !!m.isOwner; } catch(e) {} }
  if (!db) { clearTimeout(timer); S.dbState = "off"; render(); return; }
  S.db = db;
  const need = Object.keys(COLLS).length + 2;
  const mark = (name, snap) => { if (!snap.metadata.fromCache) { S.loaded.add(name); if (S.loaded.size >= need) { clearTimeout(timer); S.dbState = "ok"; } } };
  const compose = () => { const d = S.main || {}; const pub = {...d}; COMM_KEYS.forEach(k => delete pub[k]); S.cfg = {...DEFAULT_CFG, ...pub, ...(S.secure||{}), scWeights:{...DEFAULT_CFG.scWeights, ...(d.scWeights||{})}}; resolveStaff(); };
  db.doc("config/main").onSnapshot(snap => { S.main = snap.exists ? snap.data() : {}; compose(); schedule(); }, () => {});
  db.doc("secure/commission").onSnapshot(snap => { S.secure = snap.exists ? snap.data() : {}; compose(); schedule(); }, () => {});
  db.collection("mycomm").onSnapshot(snap => { const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); S.mycommAll = o; S.mycomm = S.uid ? o[S.uid] || null : null; schedule(); }, () => {});
  if (S.canEdit) setTimeout(async () => { if (S.dbState === "ok" && S.staff && admin()) { const n = await publishStatements(); if (n) schedule(); } }, 8000);
  Object.entries(COLLS).forEach(([coll, key]) => {
    db.collection(coll).onSnapshot(snap => { const o = {}; snap.docs.forEach(d => { o[d.id] = {...d.data(), id:d.id}; }); S[key] = o; mark(coll, snap); schedule(); },
      err => { if (err && (err.code === "revoked" || err.code === "not_granted")) S.dbState = "off"; schedule(); });
  });
  db.collection("signoffs").onSnapshot(snap => { const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); S.so = o; mark("signoffs", snap); schedule(); }, () => {});
  let registered = false;
  db.collection("people").onSnapshot(snap => {
    const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); S.ppl = o; mark("people", snap);
    if (S.user && Object.keys(o).length) S.user.profiles(Object.keys(o)).then(ps => { S.prof = ps || {}; schedule(); });
    if (!snap.metadata.fromCache && !registered && S.uid) { registered = true; const cur = o[S.uid]; if (!cur || cur.email !== (S.email||"")) db.doc("people/" + S.uid).set({email:S.email||"", firstSeen:(cur && cur.firstSeen) || today()}).catch(() => {}); }
    schedule();
  }, () => {});
}
boot();
