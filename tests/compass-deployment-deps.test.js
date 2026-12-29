const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const account={id:'test-id',name:'Nikhil',email:'nikhil@example.test',data:{__studentName:'Nikhil'}};
let claims=0;
const mocks={
 './_lib':{getSql:()=>()=>[],json:(res,status,body)=>Object.assign(res,{status,body}),parseBody:async req=>req.body},
 './_auth':{authenticate:async()=>account,sameOrigin:()=>true},
 './_research':{ledger:async()=>({}),state:()=>({ok:true,reports:[],remaining:2,jobStatus:'idle'}),claim:async()=>{claims++;throw Error('Unconfigured research must not claim a report');}},
 './_owner-report':{consent:()=>false,deliverOne:async()=>{}}
};
(async()=>{
 // Reproduce runtime packaging failure: @vercel/functions cannot be resolved.
 const mod={exports:{}};
 vm.runInNewContext(fs.readFileSync('api/compass/recommend.js','utf8'),{module:mod,require:n=>{if(n==='@vercel/functions')throw Object.assign(Error("Cannot find module '@vercel/functions'"),{code:'MODULE_NOT_FOUND'});return mocks[n]||require(n)},process:{env:{OPENAI_API_KEY:'mock'}},console,Buffer,Date});
 const res={};await mod.exports({method:'GET'},res);
 assert.equal(res.status,200,'Saved report access should survive a missing research dependency');
 const requested={};await mod.exports({method:'POST',body:{assessmentId:account.id,studentName:'Nikhil',consent:true,evidence:{test:true},answers:{__studentName:'Nikhil'}}},requested);
 assert.equal(requested.status,503);assert.equal(requested.body.ok,false);
 assert.equal(claims,0,'Do not start or reserve research if the worker is unavailable');
 // Both manifests can be selected by build tooling. Require the exact same declaration.
 const root=JSON.parse(fs.readFileSync('package.json','utf8')),api=JSON.parse(fs.readFileSync('api/package.json','utf8'));
 assert.ok(api.dependencies['@vercel/functions'],'API package manifest must declare the runtime dependency');
 assert.equal(api.dependencies['@vercel/functions'],root.dependencies['@vercel/functions']);
 console.log('PASS: API dependency declaration and graceful report startup failure');
})().catch(e=>{console.error(e);process.exitCode=1});
