const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const env={VERCEL_ENV:'preview',VERCEL_BRANCH_URL:'compass-release.vercel.app',VERCEL_URL:'compass-123.vercel.app',APP_ORIGIN:'https://www.theevolvefoundation.com',RESEND_API_KEY:'mock'};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),token=()=>crypto.randomBytes(32).toString('base64url');
const cookie=(name,v,age)=>name+'='+v+'; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
const account={id:'12345678-1234-1234-1234-123456789abc',name:'Test',email:'synthetic@example.test',data:{},assessment_scope:'preview',verified_at:new Date()};
function load(name,requires={},extras={}){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync('api/compass/'+name+'.js','utf8'),{module,require:n=>requires[n]||require(n),process:{env},Buffer,Date,URL,AbortSignal,console,...extras});
 return module.exports;
}
(async()=>{
 const auth=load('_auth',{'./_lib':{hash,token,cookie}});
 const req={headers:{host:'compass-release.vercel.app',origin:'https://compass-release.vercel.app','sec-fetch-site':'same-origin'}};
 assert.equal(auth.origin(req,env),'https://compass-release.vercel.app');
 assert.equal(auth.origin({headers:{host:'evil.vercel.app'}},env),'https://compass-release.vercel.app');
 assert.equal(auth.origin(req,{VERCEL_ENV:'production'}),'https://www.theevolvefoundation.com');
 assert.ok(auth.sameOrigin(req,env));
 assert.equal(auth.sameOrigin({headers:{...req.headers,origin:'https://evil.example'}},env),false);
 assert.equal(auth.sameOrigin({headers:{...req.headers,'sec-fetch-site':'cross-site'}},env),false);
 assert.equal(auth.rawCookie({headers:{cookie:'compass_session='+account.id}}),null,'old assessment ID is no longer a credential');
 const bearer=token();assert.equal(auth.rawCookie({headers:{cookie:'compass_session='+bearer}}),bearer);
 assert.match(auth.authCookie(bearer),/HttpOnly; Secure; SameSite=Lax/);
 assert.match(auth.authCookie(''),/Max-Age=0/);
 let used=false,revoked=false,hitCount=0;const writes=[];
 const sql=async(strings,...values)=>{
  const q=strings.join('?');writes.push({q,values});
  if(q.includes('WITH verified AS')){if(used)return [];used=true;return [account];}
  if(q.includes('SELECT s.* FROM compass_auth_sessions'))return revoked?[]:[account];
  if(q.includes('SET revoked_at=now()')){revoked=true;return [];}
  if(q.includes('INSERT INTO compass_rate_limits'))return ++hitCount<=2?[{hits:1}]:[];
  return [];
 };
 const raw=token(),verified=await auth.consume(sql,raw);
 assert.ok(verified.bearer&&verified.bearer!==raw&&verified.bearer!==account.id);
 assert.equal(await auth.consume(sql,raw),null,'one-time link cannot be reused');
 const consumeWrite=writes.find(x=>x.q.includes('WITH verified AS'));
 assert.ok(consumeWrite.values.includes(hash(raw)));
 assert.ok(consumeWrite.values.includes(hash(verified.bearer)));
 assert.ok(!consumeWrite.values.includes(raw));
 assert.ok(!consumeWrite.values.includes(verified.bearer));
 assert.match(consumeWrite.q,/magic_expires_at>now\(\)/);
 assert.match(consumeWrite.q,/magic_scope=/);
 const authed={headers:{cookie:'compass_session='+verified.bearer}};
 assert.equal((await auth.authenticate(sql,authed)).id,account.id);
 await auth.revoke(sql,authed);assert.equal(await auth.authenticate(sql,authed),null);
 assert.equal(await auth.rateLimit(sql,req,'register','test',1,1),true);
 assert.equal(await auth.rateLimit(sql,req,'register','test',1,1),false);
 // Exercise registration handler without actual email or database.
 let sent=false,revokedOld=false;const response={headers:{}};
 const fakeSql=async()=>[];
 const start=load('start-session',{'./_lib':{getSql:()=>fakeSql,json:(res,status,body)=>{Object.assign(res,{status,body});},parseBody:async()=>({name:'Test',email:'synthetic@example.test',answers:{interests:[1]},adultConsent:true,privacyConsentVersion:'compass-adult-pilot-v1'}),normalizeEmail:v=>v},'./_auth':{sameOrigin:()=>true,rateLimit:async()=>true,ensureAuth:async()=>{},sendLinks:async()=>{sent=true;return true},scope:()=> 'preview',revoke:async()=>{revokedOld=true},authCookie:()=> 'compass_session=; Max-Age=0'}});response.setHeader=(k,v)=>response.headers[k]=v;
 await start({method:'POST'},response);
 assert.equal(response.status,201);assert.equal(response.body.verificationRequired,true);assert.ok(sent&&revokedOld);assert.match(response.headers['Set-Cookie'],/Max-Age=0/);
 const client=fs.readFileSync('compass/continue.js','utf8');
 assert.match(client,/history.replaceState/);assert.match(client,/button.addEventListener\("click"/);assert.match(client,/method:"POST"/);
 assert.doesNotMatch(client,/verify\?token=/);
 console.log('PASS: email verification before checkout, safe link origins, one-time opaque credentials, revocation, rate limit and explicit confirmation click');
})().catch(e=>{console.error(e);process.exitCode=1});
