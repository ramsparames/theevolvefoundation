const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={VERCEL_ENV:'preview',CRON_SECRET:'x'.repeat(40)};
const counts=[{pending:1,needs_review:2}],jobs=[{running:1,interrupted:1,failed:2,paid_failed_or_stuck:1}],payments=[{needs_review:1}];
let leases=0,reads=0;const sql=async(strings,...params)=>{
 const q=strings.join('?');reads++;
 if(q.includes('FROM compass_owner_report_outbox')){assert.ok(params.includes('preview'));return counts;}
 if(q.includes('FROM compass_research_ledger')){assert.ok(params.includes('preview')&&params.includes('test'));return jobs;}
 if(q.includes('FROM compass_payment_orders')){assert.ok(params.includes('preview')&&params.includes('test'));return payments;}
 throw Error('Unexpected SQL');
};
const moduleMock={exports:{}};
vm.runInNewContext(fs.readFileSync('api/compass/report-delivery.js','utf8'),{module:moduleMock,require:n=>n==='./_lib'?{getSql:()=>sql,json:(res,status,body)=>Object.assign(res,{status,body})}:n==='./_owner-report'?{deliverOne:async()=>({status:++leases===1?'accepted':'none'}),ensureOwnerSchema:async()=>{},config:()=>({}),environment:()=>env.VERCEL_ENV}:require(n),process:{env},Buffer,console});
async function run(auth){const res={};await moduleMock.exports({method:'GET',headers:{authorization:auth}},res);return res;}
(async()=>{assert.equal((await run('Bearer wrong')).status,401);assert.equal(reads,0);
const r=await run('Bearer '+env.CRON_SECRET);assert.equal(r.status,200);assert.equal(r.body.accepted,1);assert.equal(r.body.needsAttention,true);
assert.equal(r.body.research.paid_failed_or_stuck,1);assert.equal(r.body.outstanding.needs_review,2);assert.equal(r.body.payment.needs_review,1);
assert.equal(reads,3);
console.log('PASS: secret-protected operations retry, scoped aggregate payment, research and notification status');
})().catch(e=>{console.error(e);process.exitCode=1});
