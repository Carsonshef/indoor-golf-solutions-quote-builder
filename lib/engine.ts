import { Configuration, Feasibility, Intake, Product, RuleResult } from "./types";

const n=(value:unknown)=>typeof value==="number"?value:Number(value);
const byName=(catalog:Product[],part:string)=>catalog.find(p=>p.displayName.toLowerCase().includes(part.toLowerCase()))?.id;
const priced=(catalog:Product[],ids:(string|undefined)[])=>ids.reduce((sum,id)=>sum+(catalog.find(p=>p.id===id)?.priceCents||0),0);

export function launchMonitorPriority(intake:Intake) {
  const handicap=n(intake.handicap), legacyScore=n(intake.playingAbility);
  const abilityScore=Number.isFinite(handicap)&&handicap>=0?handicap<=5?20:handicap<=10?17:handicap<=19?12:handicap<=29?6:0:legacyScore<75?20:legacyScore<=80?17:legacyScore<=89?12:legacyScore<=99?6:0;
  const purpose=String(intake.purpose||""), purposeScore=purpose==="improvement"?25:purpose==="mixed"?15:0;
  const accuracy=(Math.max(1,n(intake.ballAccuracy)||1)-1)*5+(Math.max(1,n(intake.clubAccuracy)||1)-1)*5;
  const development=intake.development==="strong"?5:intake.development==="moderate"?3:0, outcome=intake.outcome==="handicap"?10:0;
  const score=abilityScore+purposeScore+accuracy+development+outcome;
  return {score,band:score>=80?"very high":score>=60?"high":score>=40?"moderate":"lower",factors:{abilityScore,purposeScore,accuracy,development,outcome}};
}

export function recommend(intake:Intake,catalog:Product[]):Configuration[] {
  const height=n(intake.clearHeightInches),width=n(intake.widthInches),depth=n(intake.depthInches),handedness=String(intake.handedness||"");
  const bothHands=["both","left","left_occasional","left_flexible"].includes(handedness), rules:RuleResult[]=[];
  if(!height)rules.push({id:"HEIGHT_UNKNOWN",outcome:"review",title:"Clear height needed",detail:"Measure clear height from the finished floor across the swing and mounting areas.",needed:["finished-floor clear height"]});
  else if(height<108)rules.push({id:"LM_HEIGHT_001",outcome:"exclude",title:"Below standard overhead threshold",detail:String(height)+" in clear height is below 108 in; exclude standard overhead monitors."});
  else rules.push({id:"LM_HEIGHT_001",outcome:"pass",title:"Standard overhead threshold",detail:String(height)+" in meets the inclusive 108 in screening threshold."});
  if(intake.heightReference==="unfinished_floor"||intake.heightReference==="not_sure")rules.push({id:"FINISHED_FLOOR_HEIGHT",outcome:"review",title:"Finished-floor height needs verification",detail:"Do not deduct floor buildup twice. Confirm finished-floor clearance before approving fit.",needed:["finished-floor clear height"]});
  if(!depth)rules.push({id:"DEPTH_UNKNOWN",outcome:"review",title:"Depth needs review",detail:"Do not infer swing clearance or projector throw from a photo.",needed:["room depth","swing clearance","mount positions"]});
  if(bothHands&&width&&width<180)rules.push({id:"HANDEDNESS_WIDTH",outcome:"review",title:"Narrow left-handed accommodation",detail:String(width)+" in width needs model-specific two-zone evidence; any both-hands-capable or manual-switching setup remains conditional."});
  if(handedness==="left_occasional")rules.push({id:"OCCASIONAL_LEFT",outcome:"review",title:"Occasional left-handed play",detail:"A manual switching setup can be considered only after both hitting positions and safe clearance are verified."});
  if(handedness==="left_flexible")rules.push({id:"FUTURE_LEFT",outcome:"review",title:"Future left-handed flexibility",detail:"Show the tradeoff and a both-hands-capable option where the room evidence supports it."});
  if(intake.courseLibrary)rules.push({id:"COURSE_LIBRARY",outcome:"review",title:"Course library to verify",detail:"Confirm the requested library band, software edition, subscription, course count, and compatibility."});
  if(intake.multisportGames&&intake.multisportGames!=="not_needed")rules.push({id:"MULTISPORT",outcome:"review",title:"Multisport compatibility to verify",detail:"Confirm non-golf game availability for the selected monitor and software."});
  if(n(intake.noiseReduction)>=4)rules.push({id:"NOISE_TRANSMISSION",outcome:"review",title:"Noise transmission review",detail:"Review acoustic treatment and adjoining-wall details. Panels may reduce echo but do not promise isolation."});
  if(intake.additionalDisplays==="yes")rules.push({id:"ADDITIONAL_DISPLAYS",outcome:"review",title:"Additional display scope",detail:String(n(intake.additionalDisplayCount)||0)+" additional display(s) require mounting, cabling, and signal review."});
  const turfWidth=n(intake.turfWidthInches),turfDepth=n(intake.turfDepthInches);
  if((turfWidth&&width&&turfWidth>width)||(turfDepth&&depth&&turfDepth>depth))rules.push({id:"TURF_DIMENSIONS",outcome:"review",title:"Turf dimensions exceed usable room",detail:"Confirm usable room dimensions and the desired surface before pricing or scope."});
  else if(turfWidth||turfDepth)rules.push({id:"TURF_DIMENSIONS",outcome:"review",title:"Turf dimensions to scope",detail:"Use requested surface dimensions only after catalog units and pricing policy are confirmed."});
  if(intake.sunlight==="yes"&&intake.sunlightBlockable!=="yes")rules.push({id:"SUNLIGHT_CONTROL",outcome:"review",title:"Light-control planning needed",detail:"Uncontrolled or uncertain sunlight needs a plan such as blackout shades; a brighter projector is not a substitute."});
  if(intake.indoorLight==="bright")rules.push({id:"BRIGHT_INDOOR_LIGHT",outcome:"review",title:"Projector brightness review",detail:"Verify projector and screen evidence for bright indoor lighting."});
  const excluded=rules.some(r=>r.outcome==="exclude"), feasibility:Feasibility=excluded?"excluded":rules.some(r=>r.outcome==="review")?"needs_review":"verified";
  const install=intake.installation==="professional"?"E — Complete professional installation":intake.installation==="diy"&&!rules.some(r=>r.outcome==="review")?"A — Full DIY (review task-level safety)":"D — Partial professional installation";
  const monitor=excluded?byName(catalog,"GC3"):height&&height>=114?byName(catalog,"GCFalcon"):byName(catalog,"GC3");
  const pc=byName(catalog,String(intake.resolution||"").includes("4K")?"4K Gaming PC NVIDIA 5070":"Gaming PC NVIDIA 5060TI"),projector=byName(catalog,String(intake.resolution||"").includes("4K")?"BenQ AK700ST":"Panasonic PT"),cage=byName(catalog,intake.roomType==="garage"?"Pro Cage":"DIY Cage"),screen=byName(catalog,"Premium Impact Screen"),touchscreen=byName(catalog,"Touchscreen");
  const ids=[monitor,pc,projector,cage,screen].filter((x):x is string=>Boolean(x)),priority=launchMonitorPriority(intake);
  const handicap=Number.isFinite(n(intake.handicap))?"Handicap "+String(n(intake.handicap))+" contributed "+String(priority.factors.abilityScore)+"/20.":"Handicap not yet supplied; the priority profile is provisional.";
  const yardage=intake.yardageImportance?" Accurate-yardage preference: "+String(intake.yardageImportance)+"/5; verify model-specific evidence separately.":"";
  const pending=[...rules.filter(r=>r.outcome==="review").map(r=>r.title),"Screen/cage formulas require measured dimensions","Software compatibility and recurring price require verified evidence"];
  const primary:Configuration={id:"primary",name:"Balanced simulator",feasibility,reason:"Launch-monitor upgrade priority: "+priority.band+" ("+String(priority.score)+"/100 provisional profile). "+handicap+yardage+" "+install,productIds:ids,optionalIds:touchscreen?[touchscreen]:[],knownTotalCents:priced(catalog,ids),pending,rules,installation:install};
  const valueMonitor=byName(catalog,"EYE MINI Lite")||byName(catalog,"GC3"),value={...primary,id:"value",name:"Value-focused floor monitor",reason:"Preserves core practice use while carrying required protection and installation review.",productIds:[valueMonitor,pc,projector,cage].filter((x):x is string=>Boolean(x)),knownTotalCents:priced(catalog,[valueMonitor,pc,projector,cage])};
  const premiumMonitor=byName(catalog,"Trackman IO-Pro")||monitor,premium={...primary,id:"premium",name:"Premium accuracy configuration",reason:"Higher accuracy/upgrade path; only recommend after model-specific fit and software evidence are confirmed.",productIds:[premiumMonitor,pc,projector,cage,screen].filter((x):x is string=>Boolean(x)),knownTotalCents:priced(catalog,[premiumMonitor,pc,projector,cage,screen]),feasibility:feasibility==="verified"?"needs_review":feasibility};
  return [primary,value,premium];
}
