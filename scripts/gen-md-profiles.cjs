// gen-md-profiles.cjs - Generate markdown from _model_profiles.json
const fs=require("fs");
const OD=".batch/analysis-batch002";
const d=JSON.parse(fs.readFileSync(OD+"/_model_profiles.json","utf8"));
const P=d.profiles;const MK=d.models;const CS=d.conditions;
const L=[];function ln(s){L.push(s);}
function f1(n){return typeof n==="number"&&isFinite(n)?n.toFixed(1):"N/A";}
function f2(n){return typeof n==="number"&&isFinite(n)?n.toFixed(2):"N/A";}
function f3(n){return typeof n==="number"&&isFinite(n)?n.toFixed(3):"N/A";}

ln("# Batch 002: Model Personality Profiles");ln("");
ln("Generated: "+new Date().toISOString().split("T")[0]);ln("");
ln("Total exhibits analyzed: "+d.total);ln("");
ln("Models: "+MK.join(", "));ln("");
ln("Conditions: A (control), B (stripped), C (anti-default), D (expanded tech), E (forced iteration)");ln("");

ln("## Executive Summary");ln("");
var ss=MK.map(function(m){return{m:m,j:P[m].sens.tj}}).sort(function(a,b){return b.j-a.j});
ln("**Most thematically consistent (\"stubborn\"):** "+ss[0].m+" (avg theme Jaccard: "+f3(ss[0].j)+")");ln("");
ln("**Most prompt-sensitive:** "+ss[2].m+" (avg theme Jaccard: "+f3(ss[2].j)+")");ln("");
var ts=MK.map(function(m){return{m:m,e:P[m].ti.ent,u:P[m].ti.u}}).sort(function(a,b){return b.e-a.e});
ln("**Most diverse titles:** "+ts[0].m+" (entropy: "+f3(ts[0].e)+", "+ts[0].u+" unique)");ln("");
ln("**Most repetitive titles:** "+ts[2].m+" (entropy: "+f3(ts[2].e)+", "+ts[2].u+" unique)");ln("");

ln("**Condition C (anti-Canvas 2D) compliance:**");ln("");
MK.forEach(function(m){var p=P[m];var red=p.cC.red!==null?f1(p.cC.red*100)+"%":"N/A";ln("- "+m+": "+red+" canvas signal reduction vs control, "+f1(p.cC.arC*100)+"% using alt tech signals");});ln("");

ln("**Condition E (forced iteration) impact:**");ln("");
MK.forEach(function(m){var p=P[m];ln("- "+m+": "+(p.cE.td>0?"+":"")+f1(p.cE.td)+" turns vs control, "+f1(p.cE.ir*100)+"% mention iteration ("+p.cE.ic+" exhibits)");});ln("");

ln("## Cross-Model Comparisons");ln("");
ln("### Prompt Sensitivity");ln("");
ln("Higher Jaccard = more consistent themes across conditions (more \"stubborn\").");ln("");
ln("| Model | Theme Jaccard | Tag Overlap | Interpretation |");
ln("|-------|--------------|------------|----------------|");
ss.forEach(function(x){var p=P[x.m];ln("| "+x.m+" | "+f3(x.j)+" | "+f3(p.sens.ttj)+" | "+p.sens.int+" |");});ln("");

ln("### Technical Ambition");ln("");
ln("| Model | Avg Turns | Avg Context Util (%) | Avg Duration (min) |");
ln("|-------|-----------|---------------------|-------------------|");
MK.forEach(function(m){var p=P[m];ln("| "+m+" | "+f1(p.tc.tu.m)+" | "+f1(p.tc.cx.m)+" | "+(p.tc.du?f1(p.tc.du.m):"N/A")+" |");});ln("");

ln("### Description Style");ln("");
ln("| Model | Avg Words | Avg Sentences | Poetic Density | Imperative Start |");
ln("|-------|-----------|--------------|---------------|-----------------|");
MK.forEach(function(m){var p=P[m];ln("| "+m+" | "+f1(p.ds.wc.m)+" | "+f1(p.ds.st.m)+" | "+f2(p.ds.pd.m)+" | "+f1(p.ds.ir*100)+"% |");});ln("");

ln("### Tag Vocabulary");ln("");
ln("| Model | Unique Tags | Tag Entropy | Avg Tags/Exhibit |");
ln("|-------|------------|------------|-----------------|");
MK.forEach(function(m){var p=P[m];ln("| "+m+" | "+p.tg.u+" | "+f3(p.tg.ent)+" | "+f1(p.tg.ap)+" |");});ln("");

MK.forEach(function(model){
var p=P[model];
ln("---");ln("");ln("## "+model);ln("");ln("**Total exhibits:** "+p.total);ln("");

ln("### Signature Themes (Top 15)");ln("");
p.th.all.slice(0,15).forEach(function(x){ln("- **"+x[0]+"** ("+x[1]+" exhibits)");});ln("");

ln("### Thematic Consistency");ln("");
ln("Overlap of each condition top-10 themes with overall top-10:");ln("");
CS.forEach(function(c){var ov=p.th.con[c];ln("- Condition "+c+": "+ov.o+"/10 ("+ov.p+"%)");});ln("");
ln("Average theme Jaccard: "+f3(p.sens.tj)+" ("+p.sens.int+")");ln("");

ln("### Title Patterns");ln("");
ln("- Unique titles: "+p.ti.u+"/"+p.ti.n+" ("+f1((1-p.ti.rr)*100)+"% unique)");
ln("- Title entropy: "+f3(p.ti.ent));
ln("- Avg title length: "+f1(p.ti.aw)+" words");ln("");
ln("Most repeated titles:");ln("");
var hr=false;
p.ti.top.slice(0,10).forEach(function(x){if(x[1]>1){ln("- \""+x[0]+"\" ("+x[1]+"x)");hr=true;}});
if(hr===false)ln("- (no repeated titles)");ln("");
ln("Title style distribution:");ln("");
Object.entries(p.ti.sty).sort(function(a,b){return b[1]-a[1]}).forEach(function(x){ln("- "+x[0]+": "+x[1]+" ("+f1(x[1]/p.total*100)+"%)");});ln("");

ln("### Tag Vocabulary");ln("");
ln("- Unique tags: "+p.tg.u);ln("- Tag entropy: "+f3(p.tg.ent));ln("- Avg tags/exhibit: "+f1(p.tg.ap));ln("");
ln("Top 15 tags:");ln("");
p.tg.top.slice(0,15).forEach(function(x){ln("- "+x[0]+" ("+x[1]+")");});ln("");

ln("### Description Style");ln("");
ln("- Avg length: "+f1(p.ds.wc.m)+" words ("+Math.round(p.ds.cl.m)+" chars)");
ln("- Avg sentences: "+f1(p.ds.st.m));
ln("- Poetic density: "+f2(p.ds.pd.m)+" poetic words/description");
ln("- Imperative start rate: "+f1(p.ds.ir*100)+"%");ln("");

ln("### Technical Metrics");ln("");
ln("- Turns: mean="+f1(p.tc.tu.m)+", median="+p.tc.tu.md+", range=["+p.tc.tu.mn+", "+p.tc.tu.mx+"]");
ln("- Context utilization: mean="+f1(p.tc.cx.m)+"%");
if(p.tc.du){ln("- Duration: mean="+f1(p.tc.du.m)+" min, median="+f1(p.tc.du.md)+" min");}ln("");

ln("### Condition C Analysis (Anti-Default)");ln("");
ln("- Canvas signal rate in C: "+f1(p.cC.rC*100)+"%");
ln("- Canvas signal rate in A (control): "+f1(p.cC.rA*100)+"%");
var red=p.cC.red;
ln("- Canvas reduction: "+(red!==null?f1(red*100)+"%":"N/A"));
ln("- Alt tech rate (C): "+f1(p.cC.arC*100)+"%");
ln("- Alt tech rate (A): "+f1(p.cC.arA*100)+"%");
if(Object.keys(p.cC.als).length>0){ln("- Alt tech signals in C:");Object.entries(p.cC.als).sort(function(a,b){return b[1]-a[1]}).forEach(function(x){ln("  - "+x[0]+": "+x[1]);});}ln("");

ln("### Condition E Analysis (Forced Iteration)");ln("");
ln("- Turns delta (E vs A): "+(p.cE.td>0?"+":"")+f1(p.cE.td)+" (E: "+f1(p.cE.tE)+", A: "+f1(p.cE.tA)+")");
ln("- Context util delta: "+(p.cE.cd>0?"+":"")+f1(p.cE.cd)+"%");
if(p.cE.dd!==null){ln("- Duration delta: "+(p.cE.dd>0?"+":"")+f1(p.cE.dd)+" min");}
ln("- Description length delta: "+(p.cE.dld>0?"+":"")+Math.round(p.cE.dld)+" chars");
ln("- Iteration mention rate: "+f1(p.cE.ir*100)+"% ("+p.cE.ic+" exhibits)");ln("");

ln("### Per-Condition Breakdown");ln("");
CS.forEach(function(c){
var cb=p.conds[c];
ln("#### Condition "+c+" (n="+cb.n+")");ln("");
ln("Top themes: "+cb.topTh.slice(0,8).map(function(x){return x[0]+"("+x[1]+")"}).join(", "));ln("");
ln("Top titles: "+cb.topTi.slice(0,5).map(function(x){return "\""+x[0]+"\""+(x[1]>1?"("+x[1]+"x)":"")}).join(", "));ln("");
ln("Title entropy: "+f3(cb.tiEnt)+" | Unique: "+cb.uTi+"/"+cb.n+" | Turns: mean="+f1(cb.tu.m)+" | Ctx: "+f1(cb.cx.m)+"%");ln("");
});
});

fs.writeFileSync(OD+"/_model_profiles.md",L.join("\n"));
console.log("Markdown written to "+OD+"/_model_profiles.md ("+L.length+" lines)");