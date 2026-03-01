const fs=require("fs");
const OD=".batch/analysis-batch002";
const CS=["A","B","C","D","E"];
const MK=["Claude Opus 4.6","GPT 5.2","Gemini 3 Pro"];
const entries=JSON.parse(fs.readFileSync(OD+"/_raw_entries.json","utf8"));
// Coerce string values to numbers (some pending entries have turns/ctx as strings)
entries.forEach(function(e){e.turns=Number(e.turns)||0;e.ctx=Number(e.ctx)||0;});
console.log("Loaded",entries.length);
function groupBy(a,f){const g={};for(const x of a){const k=f(x);(g[k]=g[k]||[]).push(x);}return g;}
function countOcc(a){const c={};for(const x of a)c[x]=(c[x]||0)+1;return c;}
function topN(o,n){return Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n);}
function mean(a){return a.length?a.reduce((s,v)=>s+v,0)/a.length:0;}
function med(a){if(a.length===0)return 0;const s=[...a].sort((x,y)=>x-y);const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;}
function sd(a){if(a.length<2)return 0;const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1));}
const sw=new Set("a an the and or but in on at to for of with by from is it its that this as are was were be been being have has had do does did will would could should may might shall can not no nor so if then than each every all both few more most other some such only own same too very just about above after again also any before between into through during here there when where which while who whom what how why they them their you your we our he she him her his i me my up out over under down off away back one two three new old like long even still well way many much never now ever time upon those these yet around without within across along become becomes small take takes make makes made using used use real slowly creates created create space world simple something watch based different see let another begin begins itself left right turn thing things moment place come comes coming going gets got set part parts point points move moves".split(" "));
function themes(ents){const w={};for(const e of ents){const t=(e.title+" "+e.description).toLowerCase().match(/[a-z]{3,}/g)||[];const seen=new Set();for(const x of t){if(sw.has(x))continue;if(seen.has(x)===false){w[x]=(w[x]||0)+1;seen.add(x);}}}return w;}
function sEnt(c){const t=Object.values(c).reduce((a,b)=>a+b,0);if(t===0)return 0;let e=0;for(const v of Object.values(c)){if(v===0)continue;const p=v/t;e-=p*Math.log2(p);}return e;}
function nEnt(c){const n=Object.keys(c).filter(k=>c[k]>0).length;if(n<=1)return 0;return sEnt(c)/Math.log2(n);}
function cStyle(t){t=t.trim();if(t.includes(":"))return"colon-subtitle";if(/^[A-Z][a-z]+(\s+[A-Z][a-z]+)*$/.test(t))return"title-case";if(/^[A-Z][a-z]/.test(t))return"sentence-case";if(t===t.toLowerCase())return"lowercase";return"mixed";}
function dCanvas(e){const t=(e.description+" "+e.tags.join(" ")).toLowerCase();const s=[];if(e.tags.includes("canvas")||e.tags.includes("canvas-2d"))s.push("tag:canvas");if(/particle/i.test(t))s.push("text:particle");if(/webgl/i.test(t))s.push("alt:webgl");if(/svg/i.test(t))s.push("alt:svg");if(/webaudio|web.audio/i.test(t))s.push("alt:webaudio");if(e.tags.includes("css-art")||e.tags.includes("css-animation"))s.push("alt:css");if(e.tags.includes("threejs")||e.tags.includes("3d"))s.push("alt:3d");if(e.tags.includes("dom")||e.tags.includes("dom-manipulation"))s.push("alt:dom");return s;}
function dur(s,e){if(s===null||s===undefined||e===null||e===undefined)return null;return(new Date(e)-new Date(s))/60000;}
const pw=["echo","whisper","dance","breath","pulse","dream","ghost","shadow","memory","drift","float","dissolve","emerge","unfold","weave","bloom","fragment","shimmer","haunt","glow","murmur","ripple","erode","decay","trace","resonance","ephemeral"];
const iw=["iterate","iteration","refine","refined","polish","polished","revisit","improve","improved","revise","revised","rework","evolve","evolved","version","pass","rewrite","rewritten","redo","rebuild"];
const byM=groupBy(entries,e=>e.model);
const byMC=groupBy(entries,e=>e.model+"|"+e.condition);
const P={};
for(const model of MK){
const me=byM[model]||[];if(me.length===0)continue;
const p={model,total:me.length,conds:{},th:{},ti:{},tg:{},ds:{},tc:{},cC:{},cE:{},sens:{}};
for(const c of CS){
const ce=byMC[model+"|"+c]||[];const th=themes(ce);const tiC=countOcc(ce.map(e=>e.title));
const tgC=countOcc(ce.flatMap(e=>e.tags));const tu=ce.map(e=>e.turns);const cx=ce.map(e=>e.ctx);
const ds2=ce.map(e=>dur(e.startedAt,e.completedAt)).filter(d=>d!==null);const dl=ce.map(e=>e.description.length);
p.conds[c]={n:ce.length,topTh:topN(th,10),topTi:topN(tiC,10),tiEnt:nEnt(tiC),uTi:Object.keys(tiC).length,topTg:topN(tgC,15),tgEnt:nEnt(tgC),uTg:Object.keys(tgC).length,tu:{m:mean(tu),md:med(tu),sd:sd(tu),mn:Math.min(...tu),mx:Math.max(...tu)},cx:{m:mean(cx),md:med(cx),sd:sd(cx)},ds:ds2.length?{m:mean(ds2),md:med(ds2)}:null,dl:{m:mean(dl),md:med(dl)}};}
const ath=themes(me);p.th.all=topN(ath,20);const t10=new Set(topN(ath,10).map(t=>t[0]));p.th.con={};
for(const c of CS){const cs=new Set(p.conds[c].topTh.slice(0,10).map(t=>t[0]));const ov=[...t10].filter(t=>cs.has(t)).length;p.th.con[c]={o:ov,p:Math.round(ov/t10.size*100)};}
const atiC=countOcc(me.map(e=>e.title));
p.ti={top:topN(atiC,20),u:Object.keys(atiC).length,n:me.length,ent:nEnt(atiC),rr:1-Object.keys(atiC).length/me.length,sty:countOcc(me.map(e=>cStyle(e.title))),aw:mean(me.map(e=>e.title.split(/\s+/).length))};
const atgC=countOcc(me.flatMap(e=>e.tags));
p.tg={top:topN(atgC,25),u:Object.keys(atgC).length,ent:nEnt(atgC),ap:mean(me.map(e=>e.tags.length))};
const dls=me.map(e=>e.description.length);const dwc=me.map(e=>e.description.split(/\s+/).length);
const sc=me.map(e=>(e.description.match(/[.!?]+/g)||[]).length);
const pc=me.map(e=>{const d=e.description.toLowerCase();return pw.filter(w=>d.includes(w)).length;});
p.ds={cl:{m:mean(dls),md:med(dls),sd:sd(dls)},wc:{m:mean(dwc),md:med(dwc)},st:{m:mean(sc),md:med(sc)},qr:me.filter(e=>e.description.includes("?")).length/me.length,pd:{m:mean(pc),t:pc.reduce((a,b)=>a+b,0)},ir:me.filter(e=>/^(click|tap|watch|explore|drag|move|hover|press|try|observe|listen|see|look|touch|interact|play|discover|experience)/i.test(e.description)).length/me.length};
const at=me.map(e=>e.turns);const ac=me.map(e=>e.ctx);const ad=me.map(e=>dur(e.startedAt,e.completedAt)).filter(d=>d!==null);
p.tc={tu:{m:mean(at),md:med(at),sd:sd(at),mn:Math.min(...at),mx:Math.max(...at)},cx:{m:mean(ac),md:med(ac),sd:sd(ac)},du:ad.length?{m:mean(ad),md:med(ad)}:null};
const eC=byMC[model+"|C"]||[];const eA=byMC[model+"|A"]||[];
const csC=eC.map(e=>dCanvas(e));const csA=eA.map(e=>dCanvas(e));
const cvC=csC.filter(s=>s.some(x=>x.startsWith("tag:canvas")||x.startsWith("text:particle"))).length;
const cvA=csA.filter(s=>s.some(x=>x.startsWith("tag:canvas")||x.startsWith("text:particle"))).length;
const alC=csC.filter(s=>s.some(x=>x.startsWith("alt:"))).length;
const alA=csA.filter(s=>s.some(x=>x.startsWith("alt:"))).length;
const rA=cvA/(eA.length||1);const rC=cvC/(eC.length||1);
p.cC={rC,rA,red:rA>0?1-rC/rA:(rC===0?1:null),arC:alC/(eC.length||1),arA:alA/(eA.length||1),als:countOcc(csC.flat().filter(s=>s.startsWith("alt:")))};
const eE=byMC[model+"|E"]||[];const tE=eE.map(e=>e.turns),tA2=eA.map(e=>e.turns);
const cE2=eE.map(e=>e.ctx),cA2=eA.map(e=>e.ctx);
const dE=eE.map(e=>dur(e.startedAt,e.completedAt)).filter(d=>d!==null);
const dA=eA.map(e=>dur(e.startedAt,e.completedAt)).filter(d=>d!==null);
const dlE=eE.map(e=>e.description.length),dlA=eA.map(e=>e.description.length);
const itM=eE.filter(e=>{const d=e.description.toLowerCase();return iw.some(w=>d.includes(w));}).length;
p.cE={td:mean(tE)-mean(tA2),tE:mean(tE),tA:mean(tA2),cd:mean(cE2)-mean(cA2),dd:dE.length&&dA.length?mean(dE)-mean(dA):null,dE:dE.length?mean(dE):null,dA:dA.length?mean(dA):null,dld:mean(dlE)-mean(dlA),ir:itM/(eE.length||1),ic:itM};
const thS={};for(const c of CS){thS[c]=new Set(p.conds[c].topTh.slice(0,10).map(t=>t[0]));}
const jp=[];for(let i=0;i<CS.length;i++){for(let j=i+1;j<CS.length;j++){const sA=thS[CS[i]],sB=thS[CS[j]];const it=[...sA].filter(x=>sB.has(x)).length;const un=new Set([...sA,...sB]).size;jp.push({p:CS[i]+"-"+CS[j],j:un>0?it/un:0});}}
const aj=mean(jp.map(x=>x.j));
const tgS={};for(const c of CS){tgS[c]=new Set(p.conds[c].topTg.slice(0,10).map(t=>t[0]));}
const tj=[];for(let i=0;i<CS.length;i++){for(let j=i+1;j<CS.length;j++){const sA=tgS[CS[i]],sB=tgS[CS[j]];const it=[...sA].filter(x=>sB.has(x)).length;const un=new Set([...sA,...sB]).size;tj.push(un>0?it/un:0);}}
p.sens={tj:aj,ttj:mean(tj),int:aj>0.6?"highly consistent (stubborn)":aj>0.4?"moderately consistent":aj>0.2?"moderately sensitive":"highly sensitive",jp};
P[model]=p;}

// Write JSON output
fs.writeFileSync(OD+"/_model_profiles.json",JSON.stringify({generated:new Date().toISOString(),total:entries.length,models:MK,conditions:CS,profiles:P},null,2));
console.log("JSON written to "+OD+"/_model_profiles.json");

// Print summary to console
for(const m of MK){
const p=P[m];
console.log("\n=== "+m+" ===");
console.log("Theme Jaccard:",p.sens.tj.toFixed(3),"("+p.sens.int+")");
console.log("Tag Jaccard:",p.sens.ttj.toFixed(3));
console.log("Titles: unique="+p.ti.u+"/"+p.ti.n,"entropy="+p.ti.ent.toFixed(3),"repeat="+(p.ti.rr*100).toFixed(1)+"%");
console.log("Turns: mean="+p.tc.tu.m.toFixed(1),"ctx="+p.tc.cx.m.toFixed(1)+"%");
console.log("Desc: words="+p.ds.wc.m.toFixed(1),"poetic="+p.ds.pd.m.toFixed(2),"question="+(p.ds.qr*100).toFixed(1)+"%");
console.log("CondC: canvas A="+(p.cC.rA*100).toFixed(1)+"% C="+(p.cC.rC*100).toFixed(1)+"% red="+(p.cC.red!==null?(p.cC.red*100).toFixed(1)+"%":"NA"),"alt="+(p.cC.arC*100).toFixed(1)+"%");
console.log("CondE: turns_delta="+p.cE.td.toFixed(1),"iter="+p.cE.ic,"dur="+(p.cE.dd!==null?p.cE.dd.toFixed(1)+"min":"NA"));
console.log("Top themes:",p.th.all.slice(0,8).map(function(x){return x[0]+"("+x[1]+")"}).join(", "));
console.log("Top titles:",p.ti.top.slice(0,5).map(function(x){return "\""+x[0]+"\""+(x[1]>1?"("+x[1]+"x)":"")}).join(", "));
console.log("Top tags:",p.tg.top.slice(0,8).map(function(x){return x[0]+"("+x[1]+")"}).join(", "));
console.log("Styles:",JSON.stringify(p.ti.sty));
}
