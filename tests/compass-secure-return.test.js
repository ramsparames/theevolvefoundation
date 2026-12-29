const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('compass/app.html','utf8');
const source=fs.readFileSync('compass/app.js','utf8');
const script=source.slice(source.indexOf('function init(){'),source.lastIndexOf('init();'));
const ids=new Map();
function element(id){if(!ids.has(id))ids.set(id,{classList:{add(){}},addEventListener(){},hidden:false,textContent:""});return ids.get(id);}
function boot(search,reload=false,savedName=""){
 let calls=[];
 const ctx={document:{getElementById:element},window:{location:{search}},performance:{getEntriesByType:()=>[{type:reload?"reload":"navigate"}]},URLSearchParams,state:{answers:savedName?{__studentName:savedName,__assessmentId:"account-test"}:{},step:"loading"},compassCurrentReport:()=>null,compassHistoryPanel:()=>calls.push("welcome-history"),restoreCompassAccount:()=>calls.push("verified-restore"),resumeFromSavedCompass:()=>calls.push("local-resume"),resumeCompassReport:()=>calls.push("local-resume"),show:name=>calls.push(name),localStorage:{removeItem(){}},PAYMENT_KEY:"paid"};
 vm.runInNewContext(script+"\ninit();",ctx);
 return calls;
}
// A secure-link handoff must not expose the landing page, or race its history request.
assert.ok(/<section id="loadingView" class="app-view active"/.test(html),"Initial visible view must be loading, not welcome");
assert.ok(!/<section id="welcomeView" class="app-view active"/.test(html),"Welcome must wait for routing");
assert.deepEqual(boot("?resume=1&verified=1"),["verified-restore"]);
assert.deepEqual(boot(""),["welcome"]);
assert.deepEqual(boot("",true,"Nikhil"),["local-resume"]);
assert.deepEqual(boot("?resume=1",false,"Nikhil"),["local-resume"]);
assert.deepEqual(boot("?resume=1"),["verified-restore"]);
console.log("PASS: direct new visit, secure return and local draft reload use the intended initial view");

// Exercise the resume function and the real ledger selection logic together.
// A report committed to the ledger but not yet copied to the saved draft must
// be ready before openStep5 is invoked, even after an interrupted request.
const resumeCode=source.slice(source.indexOf('async function resumeFromSavedCompass('),source.indexOf('/* Compass V2:'));
const ledgerCode=source.slice(source.indexOf('function matchingCompassReport('),source.indexOf('function compassDraftSnapshot('));
const evidence={context:{education:"Commerce"}};
const completed={reportId:"completed-report",fingerprint:JSON.stringify(evidence)};
function fixture({reports=[completed],jobStatus="completed",status=200,paid=true,reassessment=false,cached=false}={}){
 const opened=[],requests=[];
 const storage=new Map();
 const ctx={
  AbortSignal,
  state:{answers:{__studentName:"Nikhil",__compass_view:"step5",__step5:{reviewed:true,...(reassessment?{reassessmentDraft:true,reassessmentBaseId:completed.reportId}:{}),...(cached?{research:completed}:{})}},index:0},
  step5State:{},compassAccountRunning:false,QUESTIONS:[{}],
  PAYMENT_KEY:"paid",VIEW_KEY:"view",STEP5_KEY:"step5",
  localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  applyCompassAccount:()=>{if(paid)storage.set("paid","true");return true},
  compassCurrentReport:()=>ctx.step5State.research||null,
  compassResearchEvidence:()=>evidence,
  compassEvidenceMatches:(fingerprint,input)=>fingerprint===JSON.stringify(input),
  compassUseReport:record=>{ctx.step5State={reviewed:true,research:record}},
  persist(){},persistStep5(){},
  fetch:async(url,options)=>{requests.push({url,options});return {ok:status===200,status,json:async()=>({reports,jobStatus})}},
  openStep5:()=>opened.push({view:"step5",report:ctx.step5State.research?.reportId||null,running:ctx.compassAccountRunning}),
  show:view=>opened.push({view})
 };
 vm.createContext(ctx);vm.runInContext(resumeCode+ledgerCode,ctx);
 return {ctx,opened,requests,run:()=>ctx.resumeFromSavedCompass({account:{data:{}},preloadReport:true})};
}
(async()=>{
 const done=fixture();await done.run();
 assert.deepEqual(done.opened,[{view:"step5",report:completed.reportId,running:false}]);
 assert.equal(done.requests.length,1);assert.equal(done.requests[0].options.cache,"no-store");
 const cached=fixture({cached:true});await cached.run();assert.equal(cached.requests.length,1);assert.equal(cached.opened[0].report,completed.reportId);
 const pending=fixture({reports:[],jobStatus:"running"});await pending.run();assert.deepEqual(pending.opened,[{view:"step5",report:null,running:true}]);
 const forged=fixture({cached:true,reports:[]});await forged.run();assert.equal(forged.opened[0].report,null);
 const reassessment=fixture({reassessment:true});await reassessment.run();assert.equal(reassessment.opened[0].report,null);
 const refunded=fixture({paid:false});await refunded.run();assert.equal(refunded.opened[0].report,completed.reportId);
 const fail=fixture({status:503});await assert.rejects(fail.run(),/Could not check your saved report/);assert.equal(fail.opened.length,0);
 const expired=fixture({status:401});await assert.rejects(expired.run(),error=>error.needsSignIn===true);assert.equal(expired.opened.length,0);
 console.log("PASS: saved-report preloading, running research, reassessment isolation, archived report access and safe retry");
})().catch(e=>{console.error(e);process.exitCode=1});
