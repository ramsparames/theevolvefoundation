const {token,hash,cookie}=require("./_lib");
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const OPAQUE=/^[A-Za-z0-9_-]{43}$/;
const TTL=60*60*24*30;
const escape=value=>String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function scope(env=process.env){return env.VERCEL_ENV==="production"?"production":env.VERCEL_ENV==="preview"?"preview":"development";}
function origin(req,env=process.env){
  if(scope(env)==="production")return "https://www.theevolvefoundation.com";
  const urls=[env.VERCEL_BRANCH_URL,env.VERCEL_URL,env.APP_ORIGIN].filter(Boolean).map(x=>{try{return new URL(x.startsWith("https://")?x:"https://"+x)}catch{return null}}).filter(x=>x&&x.protocol==="https:"&&x.hostname.endsWith(".vercel.app")&&!x.username&&!x.password&&x.port==="");
  const match=urls.find(x=>x.host===req.headers.host);
  return (match||urls[0])?.origin||null;
}
function sameOrigin(req,env=process.env){
  const site=req.headers["sec-fetch-site"];
  if(site&&site!=="same-origin"&&site!=="none")return false;
  const supplied=req.headers.origin;
  if(!supplied)return true;
  const expected=origin(req,env);
  return Boolean(expected&&supplied===expected);
}
function rawCookie(req){
  const m=(req.headers.cookie||"").match(/(?:^|;\s*)compass_session=([^;]+)/);
  return m&&OPAQUE.test(m[1])?m[1]:null;
}
let schema;
function ensureAuth(sql){
  if(!schema)schema=(async()=>{
    await sql`ALTER TABLE compass_sessions ADD COLUMN IF NOT EXISTS verified_at timestamptz, ADD COLUMN IF NOT EXISTS magic_scope text, ADD COLUMN IF NOT EXISTS assessment_scope text, ADD COLUMN IF NOT EXISTS privacy_consent_version text, ADD COLUMN IF NOT EXISTS privacy_consented_at timestamptz`;
    await sql`CREATE TABLE IF NOT EXISTS compass_auth_sessions (token_hash text PRIMARY KEY, assessment_id uuid NOT NULL REFERENCES compass_sessions(id) ON DELETE CASCADE, scope text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE INDEX IF NOT EXISTS compass_auth_assessment_idx ON compass_auth_sessions(assessment_id)`;
    await sql`CREATE TABLE IF NOT EXISTS compass_rate_limits (key text NOT NULL, bucket bigint NOT NULL, hits integer NOT NULL, PRIMARY KEY(key,bucket))`;
  })().catch(e=>{schema=null;throw e;});
  return schema;
}
async function rateLimit(sql,req,action,identity,identityMax=5,ipMax=30){
  await ensureAuth(sql);
  const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim().slice(0,100);
  const hits=async(key,max)=>{
    const rows=await sql`INSERT INTO compass_rate_limits(key,bucket,hits) VALUES(${hash(scope()+":"+action+":"+key)},floor(extract(epoch from now())/3600)::bigint,1)
      ON CONFLICT(key,bucket) DO UPDATE SET hits=compass_rate_limits.hits+1 WHERE compass_rate_limits.hits<${max} RETURNING hits`;
    return rows.length>0;
  };
  if(!await hits("ip:"+ip,ipMax))return false;
  return hits("identity:"+identity,identityMax);
}
async function authenticate(sql,req){
  const raw=rawCookie(req);if(!raw)return null;
  await ensureAuth(sql);
  const rows=await sql`SELECT s.* FROM compass_auth_sessions a JOIN compass_sessions s ON s.id=a.assessment_id
    WHERE a.token_hash=${hash(raw)} AND a.scope=${scope()} AND a.expires_at>now() AND a.revoked_at IS NULL AND s.verified_at IS NOT NULL AND s.assessment_scope=a.scope
    AND (a.scope<>'production' OR (s.privacy_consent_version='compass-adult-pilot-v1' AND s.privacy_consented_at IS NOT NULL)) LIMIT 1`;
  return rows[0]||null;
}
async function consume(sql,raw){
  if(!OPAQUE.test(raw))return null;
  await ensureAuth(sql);
  const bearer=token();
  const rows=await sql`WITH verified AS (
    UPDATE compass_sessions SET magic_token_hash=NULL,magic_expires_at=NULL,magic_scope=NULL,verified_at=coalesce(verified_at,now()),assessment_scope=coalesce(assessment_scope,${scope()}),updated_at=now()
    WHERE magic_token_hash=${hash(raw)} AND magic_expires_at>now() AND magic_scope=${scope()} AND (assessment_scope=${scope()} OR (assessment_scope IS NULL AND ${scope()==="preview"}))
      AND (${scope()!=="production"} OR (privacy_consent_version='compass-adult-pilot-v1' AND privacy_consented_at IS NOT NULL)) RETURNING *
  ), issued AS (
    INSERT INTO compass_auth_sessions(token_hash,assessment_id,scope,expires_at)
    SELECT ${hash(bearer)},id,${scope()},now()+interval '30 days' FROM verified RETURNING assessment_id
  ) SELECT verified.* FROM verified JOIN issued ON verified.id=issued.assessment_id`;
  return rows.length?{session:rows[0],bearer}:null;
}
async function revoke(sql,req){
  const raw=rawCookie(req);if(!raw)return;
  await ensureAuth(sql);
  await sql`UPDATE compass_auth_sessions SET revoked_at=now() WHERE token_hash=${hash(raw)} AND scope=${scope()} AND revoked_at IS NULL`;
}
function authCookie(value){return cookie("compass_session",value,value?TTL:0);}
async function sendLinks(sql,req,email,sessions){
  const base=origin(req);if(!base||!process.env.RESEND_API_KEY)throw Error("Secure email delivery is not configured.");
  await ensureAuth(sql);
  const issued=[];
  for(const session of sessions){
    if(!UUID.test(String(session.id)))continue;
    const raw=token(),digest=hash(raw);
    const rows=await sql`UPDATE compass_sessions SET magic_token_hash=${digest},magic_expires_at=now()+interval '30 minutes',magic_scope=${scope()}
      WHERE id=${session.id} AND (assessment_scope=${scope()} OR (assessment_scope IS NULL AND ${scope()==="preview"})) AND (magic_expires_at IS NULL OR magic_expires_at<now()+interval '29 minutes') RETURNING id`;
    if(rows.length)issued.push({id:session.id,digest,raw,name:session.name,date:String(new Date(session.created_at||Date.now()).toISOString()).slice(0,10)});
  }
  if(!issued.length)return true;
  const links=issued.map(s=>'<p><a href="'+escape(base+"/compass/continue.html#token="+encodeURIComponent(s.raw))+'">'+escape(issued.length===1?"Verify and open My Compass →":(s.name||"Compass")+" · "+s.date+" →")+'</a></p>').join("");
  let response;
  try{response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(12000),body:JSON.stringify({from:process.env.MAIL_FROM||"The Evolve Foundation <enquire@theevolvefoundation.com>",to:[email],subject:"Verify your email and open My Compass",html:'<div style="font:16px/1.6 Arial,sans-serif;max-width:640px;margin:auto;color:#17201d"><h1>Open My Compass</h1><p>Use your secure link to verify your email and continue your saved assessment.'+(issued.length>1?" Choose the assessment you want to open.":"")+'</p>'+links+'<p>Each link expires in 30 minutes and can be used once. If you did not request it, ignore this email.</p></div>'})});}
  catch(e){console.error("Compass secure email delivery failed",e.name);}
  if(!response?.ok){for(const s of issued)await sql`UPDATE compass_sessions SET magic_token_hash=NULL,magic_expires_at=NULL,magic_scope=NULL WHERE id=${s.id} AND magic_token_hash=${s.digest}`;return false;}
  return true;
}
module.exports={scope,origin,sameOrigin,rawCookie,ensureAuth,rateLimit,authenticate,consume,revoke,authCookie,sendLinks};
