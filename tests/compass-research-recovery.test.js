const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const headings=["RECOMMENDED DIRECTION","WHY THIS FITS YOU","ALTERNATIVE PATHWAY","COURSES AND COLLEGES","YOUR ACTION PLAN","BEFORE YOU COMMIT","PARENT SUMMARY"];
const account={id:"session-test",name:"Nikhil",email:"nikhil@example.test",data:{__studentName:"Nikhil"}};
let finishProvider, pending=[], jobStatus="idle", reports=[], providerCalls=0, sent=0, draft;
const sql=async(strings,...values)=>{const q=strings.join('?');if(q.includes("SET data=")&&q.includes("status='in_progress'")){draft=JSON.parse(values[0]);assert.equal(draft.__step5.pendingJobId,"job-test");return [];}if(q.includes("jsonb_set"))return [];throw Error("Unexpected SQL "+q)};
const research={
 ledger:async()=>({}),state:()=>({ok:true,jobStatus,reports,remaining:2-reports.length}),
 claim:async()=>{if(jobStatus==="running")return {status:202,body:{ok:false,code:"RESEARCH_RUNNING"}};jobStatus="running";return {jobId:"job-test",id:account.id,hash:"hash-test"}},
 complete:async(_,job,record,copy)=>{assert.equal(job.jobId,"job-test");assert.equal(copy.email,account.email);jobStatus="completed";reports.push({...record,reportId:job.jobId});return reports[0];},
 fail:async()=>{jobStatus="failed";}
};
const moduleMock={exports:{}};
const fetch=async()=>{providerCalls++;return new Promise(resolve=>{finishProvider=resolve})};
vm.runInNewContext(fs.readFileSync('api/compass/recommend.js','utf8'),{module:moduleMock,require:n=>n==='node:crypto'?require(n):n==='./_lib'?{getSql:()=>sql,parseBody:async req=>req.body,json:(res,status,body)=>Object.assign(res,{status,body})}:n==='./_research'?research:n==='./_owner-report'?{consent:x=>x.ownerReportConsent===true,deliverOne:async(_,args)=>{if(args.reportId)sent++;}}:n==='./_auth'?{authenticate:async()=>account,sameOrigin:()=>true}:n==='@vercel/functions'?{waitUntil:promise=>pending.push(promise)}:require(n),process:{env:{OPENAI_API_KEY:'mock'}},fetch,AbortSignal,Date,console,Buffer});
const handler=moduleMock.exports;
const body={assessmentId:account.id,studentName:"Nikhil",consent:true,ownerReportConsent:true,evidence:{context:{education:"Commerce"}},answers:{__studentName:"Nikhil"}};
async function request(method,body){const res={};await handler({method,body},res);return res;}
(async()=>{
 const first=await Promise.race([request('POST',body),new Promise(resolve=>setTimeout(()=>resolve({status:"blocked-until-provider-finishes"}),80))]);
 assert.equal(first.status,202,"Report request must acknowledge before the research provider finishes");
 assert.equal(jobStatus,"running");assert.equal(draft.__studentName,"Nikhil");assert.equal(providerCalls,1);assert.equal(pending.length,1);
 const duplicate=await request('POST',body);assert.equal(duplicate.status,202);assert.equal(providerCalls,1);
 const progress=await request('GET');assert.equal(progress.body.jobStatus,"running");assert.equal(progress.body.remaining,2);
 const text=headings.map(h=>"## "+h+"\nExample "+h).join("\n");
 finishProvider({ok:true,status:200,json:async()=>({status:"completed",output:[{type:"message",content:[{type:"output_text",text,annotations:[{type:"url_citation",url:"https://example.org/course",title:"Official course",end_index:text.length}]}]}]})});
 await Promise.all(pending);
 const done=await request('GET');assert.equal(done.body.jobStatus,"completed");assert.equal(done.body.reports.length,1);assert.equal(done.body.remaining,1);assert.equal(sent,1);
 console.log("PASS: quick acceptance, browser-independent research, duplicate request, persisted report, allowance and consented email");
})().catch(e=>{console.error(e);process.exitCode=1});

// Exercise the actual recommendation click handler with a transport interruption.
// A small DOM double supplies only the view elements; the handler is unchanged.
(async()=>{
 const source=fs.readFileSync('compass/app.js','utf8');
 const fragment=source.slice(source.indexOf('function renderCompassRecommendation(grid)'),source.indexOf('async function signOutCompass()'));
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.listeners={};this.checked=false;this.disabled=false;}
  append(...children){this.children.push(...children);}
  appendChild(child){this.append(child);}
  setAttribute(){}
  addEventListener(key,fn){this.listeners[key]=fn;}
  querySelector(){return null;}
 }
 const root=new Element('root'),find=(root,id)=>root.id===id?root:root.children.filter(x=>x instanceof Element).map(x=>find(x,id)).find(Boolean);
 let renderCount=0;
 const ctx={document:{createElement:tag=>new Element(tag),createTextNode:text=>text},compassCurrentReport:()=>null,compassResearchEvidence:()=>({test:true}),compassDraftSnapshot:()=>({__studentName:"Nikhil"}),compassFirstName:()=>"Nikhil",compassReportBody:v=>v,state:{step:"step5",answers:{}},step5State:{},compassResearchBusy:false,compassAccountRunning:false,compassArchiveSelection:null,fetch:async()=>{throw new TypeError("Load failed")},renderStep5:()=>{renderCount++}};
 vm.createContext(ctx);vm.runInContext(fragment+"\nrenderCompassRecommendation(grid);",Object.assign(ctx,{grid:root}));
 const consent=find(root,"compassResearchConsent");consent.checked=true;consent.listeners.change();
 const generate=find(root,"compassGenerateBtn");assert.equal(generate.disabled,false);
 await generate.listeners.click();
 assert.equal(ctx.compassAccountRunning,true,"An ambiguous submission must trigger status reconciliation, not another generation");
 assert.equal(renderCount,1);
 assert.equal(ctx.compassResearchBusy,false);
 console.log("PASS: browser transport failure triggers report status recovery")
})().catch(e=>{console.error(e);process.exitCode=1});
