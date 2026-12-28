const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const crypto=require('node:crypto');
const owner=require('../api/compass/_owner-report');
const {CONSENT_VERSION,OWNER_INBOX}=owner;
const env={VERCEL_ENV:'preview',COMPASS_OWNER_REPORT_EMAIL_ENABLED:'true',RESEND_API_KEY:'mock-key'};
const headers=["RECOMMENDED DIRECTION","WHY THIS FITS YOU","ALTERNATIVE PATHWAY","COURSES AND COLLEGES","YOUR ACTION PLAN","BEFORE YOU COMMIT","PARENT SUMMARY"];
const record={reportId:'report-123',firstName:'Test Student',researchedAt:'2026-12-28T10:00:00.000Z',sections:Object.fromEntries(headers.map(h=>[h,h+' example <script>unsafe</script>'])),sources:[{title:'Official source',url:'https://example.org/course'}],assessment:{rawAnswer:'PRIVATE_RAW_ANSWER'},receipt:'PRIVATE_RECEIPT'};
const baseRow={report_id:record.reportId,session_id:'session-123',report_number:1,account_email:'student@example.test',consent_version:CONSENT_VERSION,consented_at:'2026-12-28T09:00:00.000Z',delivery_environment:'preview',status:'pending',attempts:0};
function db(row){
  const calls=[];
  const sql=async(strings,...values)=>{
    const q=strings.join('?');calls.push({q,values});
    if(q.includes("SET status='sending'")){
      if(!row||row.status!=='pending')return [];
      const [lease,scope,sessionNull,session,reportNull,report]=values;
      if(scope!==row.delivery_environment||(sessionNull!==null&&session!==row.session_id)||(reportNull!==null&&report!==row.report_id))return [];
      row={...row,status:'sending',lease_token:lease,attempts:row.attempts+1};return [row];
    }
    if(q.includes("SELECT reports FROM"))return [{reports:[record]}];
    if(q.includes("SET status='accepted'")){row={...row,status:'accepted',provider_id:values[0]};return [];}
    if(q.includes("SET status=CASE")){row={...row,status:row.attempts>=6?'needs_review':'pending'};return [];}
    throw Error("Unexpected SQL");
  };
  return {sql,calls,read:()=>row};
}
function loadResearch(){
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync('api/compass/_research.js','utf8'),{module,require:n=>n==='node:crypto'?crypto:n==='./_owner-report'?owner:require(n),process:{env},Buffer,Date,console});
  return module.exports;
}
function loadRetry(){
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync('api/compass/report-delivery.js','utf8'),{module,require:n=>n==='node:crypto'?crypto:n==='./_lib'?{}:n==='./_owner-report'?owner:require(n),process:{env},Buffer,console});
  return module.exports;
}
(async()=>{
  for(const body of [{},{ownerReportConsent:false,ownerReportConsentVersion:CONSENT_VERSION},{ownerReportConsent:'true',ownerReportConsentVersion:CONSENT_VERSION},{ownerReportConsent:true,ownerReportConsentVersion:'wrong'}])assert.equal(owner.consent(body),false);
  assert.equal(owner.consent({ownerReportConsent:true,ownerReportConsentVersion:CONSENT_VERSION}),true);
  const settings=owner.config(env);
  assert.equal(owner.config({...env,COMPASS_OWNER_REPORT_EMAIL_ENABLED:'false'}),null);
  assert.equal(owner.config({...env,RESEND_API_KEY:''}),null);
  assert.ok(owner.config({VERCEL_ENV:'preview',RESEND_API_KEY:'mock'}));
  assert.equal(owner.config({VERCEL_ENV:'production',RESEND_API_KEY:'mock'}),null);
  const p=owner.payload(record,baseRow,settings);
  assert.deepEqual(p.to,[OWNER_INBOX]);
  assert.match(p.subject,/^\[TEST\] New Compass report/);
  assert.match(owner.payload(record,{...baseRow,report_number:2},settings).subject,/reassessment/);
  assert.match(p.text,/student@example\.test/);
  assert.match(p.text,/Test Student/);
  for(const h of headers)assert.ok(p.text.includes(h));
  assert.ok(p.text.includes('https://example.org/course'));
  assert.ok(p.html.includes('&lt;script&gt;'));
  assert.ok(!p.html.includes('<script>'));
  assert.ok(!p.text.includes('PRIVATE_RAW_ANSWER'));
  assert.ok(!p.text.includes('PRIVATE_RECEIPT'));
  assert.throws(()=>owner.payload(record,{...baseRow,consented_at:null},settings));
  assert.throws(()=>owner.payload(record,{...baseRow,consent_version:'wrong'},settings));
  assert.throws(()=>owner.payload(record,{...baseRow,report_id:'different'},settings));
  const fake=db({...baseRow});let attempts=0;const calls=[];
  const send=async(url,req)=>{attempts++;calls.push({url,req});if(attempts===1)return {ok:false};return {ok:true,json:async()=>({id:'accepted-mock'})};};
  assert.equal((await owner.deliverOne(fake.sql,{env,send,sessionId:'other'})).status,'none');
  assert.equal((await owner.deliverOne(fake.sql,{env:{...env,VERCEL_ENV:'production'},send})).status,'none');
  assert.equal(attempts,0);
  assert.equal((await owner.deliverOne(fake.sql,{env,send,reportId:record.reportId})).status,'pending');
  assert.equal(fake.read().status,'pending');
  assert.equal((await owner.deliverOne(fake.sql,{env,send,reportId:record.reportId})).status,'accepted');
  assert.equal(fake.read().status,'accepted');
  assert.equal(calls[0].req.headers['Idempotency-Key'],calls[1].req.headers['Idempotency-Key']);
  assert.equal(calls[0].req.body,calls[1].req.body);
  assert.equal((await owner.deliverOne(fake.sql,{env,send,reportId:record.reportId})).status,'none');
  assert.equal(attempts,2);
  assert.equal((await owner.deliverOne(fake.sql,{env:{...env,COMPASS_OWNER_REPORT_EMAIL_ENABLED:'false'},send})).status,'disabled');
  const exhausted=db({...baseRow,attempts:5});
  assert.equal((await owner.deliverOne(exhausted.sql,{env,send:async()=>{throw Error('timeout')}})).status,'pending');
  assert.equal(exhausted.read().status,'needs_review');
  // Check the completion operation queues a reference and consent atomically (one SQL statement).
  const research=loadResearch(),writes=[];
  const sql=async(strings,...values)=>{writes.push({query:strings.join('?'),values});return [{session_id:'session-123'}];};
  await research.complete(sql,{id:'session-123',jobId:'report-123',hash:'abc'},record,null);
  assert.equal(writes.length,1);assert.match(writes[0].query,/WITH completed AS/);assert.match(writes[0].query,/INSERT INTO compass_owner_report_outbox/);assert.equal(writes[0].values.includes(false),true);
  await research.complete(sql,{id:'session-123',jobId:'report-123',hash:'abc'},record,{email:'student@example.test',consentedAt:'2026-12-28T09:00:00.000Z'});
  assert.equal(writes.length,2);assert.ok(writes[1].values.includes('student@example.test'));assert.ok(writes[1].values.includes(true));
  const retry=loadRetry(),secret='a'.repeat(32);
  assert.equal(retry.authorized({headers:{}},{CRON_SECRET:secret}),false);
  assert.equal(retry.authorized({headers:{authorization:'Bearer wrong'}},{CRON_SECRET:secret}),false);
  assert.equal(retry.authorized({headers:{authorization:'Bearer '+secret}},{CRON_SECRET:secret}),true);
  console.log('PASS: explicit consent, complete report copy, fixed destination, HTML safety, environment separation, failed delivery retry, deduplication, completion SQL and protected retry.');
})().catch(e=>{console.error(e);process.exitCode=1});
