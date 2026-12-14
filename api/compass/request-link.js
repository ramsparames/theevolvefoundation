const crypto=require("node:crypto");
const {getSql,json,parseBody,normalizeEmail,token,hash}=require("./_lib");
const {ledger,state}=require("./_research");
let schemaPromise;
function ensureAccounts(sql){
  if(!schemaPromise)schemaPromise=sql`CREATE TABLE IF NOT EXISTS compass_account_identity(
    email text PRIMARY KEY, session_id text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
  )`.catch(e=>{schemaPromise=null;throw e;});
  return schemaPromise;
}
function currentSession(req){
  const match=(req.headers.cookie||"").match(/(?:^|;\s*)compass_session=([^;]+)/);
  return match?decodeURIComponent(match[1]):"";
}
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  try{
    const body=await parseBody(req);
    const email=normalizeEmail(body.email);
    const name=String(body.name||"").trim().slice(0,120);
    const answers=body.answers;
    const index=Math.max(0,Number(body.index)||0);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json(res,400,{ok:false,message:"Please enter a valid email address."});
    if(!answers||typeof answers!=="object"||Array.isArray(answers)||JSON.stringify(answers).length>200000)return json(res,400,{ok:false,message:"Your Compass answers could not be saved."});
    if(!process.env.RESEND_API_KEY)return json(res,503,{ok:false,message:"Email delivery is temporarily unavailable."});
    // The local registration marker is never stored in a verified account draft.
    const {__needsRegistration,...accountAnswers}=answers;
    const registering=body.register===true&&!body.recoverOnly;
    const initialAnswers=registering?{...accountAnswers,__paid:false,__compass_view:"payment"}:accountAnswers;
    const sql=getSql();
    await ensureAccounts(sql);
    const current=currentSession(req);
    let accounts=await sql`SELECT session_id FROM compass_account_identity WHERE email=${email}`;
    if(!accounts.length){
      const legacy=await sql`SELECT id FROM compass_sessions WHERE lower(email)=${email}
        ORDER BY (id::text=${current}) DESC,updated_at DESC LIMIT 1`;
      if(!legacy.length&&body.recoverOnly===true)return json(res,200,{ok:true});
      let candidate=legacy.length?String(legacy[0].id):crypto.randomUUID();
      if(!legacy.length){
        await sql`INSERT INTO compass_sessions(id,email,name,data,status,magic_token_hash,magic_expires_at,created_at,updated_at)
          VALUES(${candidate},${email},${name||null},${JSON.stringify({...initialAnswers,__compass_index:index})}::jsonb,'in_progress',NULL,NULL,now(),now())`;
      }
      await sql`INSERT INTO compass_account_identity(email,session_id) VALUES(${email},${candidate}) ON CONFLICT(email) DO NOTHING`;
      accounts=await sql`SELECT session_id FROM compass_account_identity WHERE email=${email}`;
    }
    const sessionId=String(accounts[0].session_id);
    // An unverified email request never replaces a returning student's saved answers.
    if(current===sessionId&&body.recoverOnly!==true&&body.register!==true){
      const rows=await sql`SELECT id,name,data FROM compass_sessions WHERE id=${sessionId} LIMIT 1`;
      if(rows.length){
        const info=state(await ledger(sql,rows[0]));
        const student=String(answers.__studentName||name).trim();
        if(info.jobStatus!=="running"&&(!info.studentName||info.studentName.toLowerCase()===student.toLowerCase())){
          await sql`UPDATE compass_sessions SET data=${JSON.stringify({...accountAnswers,__compass_index:index})}::jsonb,updated_at=now()
            WHERE id=${sessionId} AND NOT EXISTS(SELECT 1 FROM compass_research_ledger WHERE session_id=${sessionId} AND job_status='running' AND lease_until>now())`;
        }
      }
    }
    const rawToken=token(),tokenHash=hash(rawToken),expires=new Date(Date.now()+30*60*1000);
    const issued=await sql`UPDATE compass_sessions SET magic_token_hash=${tokenHash},magic_expires_at=${expires}
      WHERE id=${sessionId} AND (magic_expires_at IS NULL OR magic_expires_at<now()+interval '29 minutes') RETURNING id`;
    if(!issued.length)return json(res,200,{ok:true});
    const origin=process.env.APP_ORIGIN||"https://"+req.headers.host;
    const link=origin+"/compass/continue.html?token="+encodeURIComponent(rawToken);
    const mailTitle=registering?"Verify your Compass account":"Continue your Compass";
    const mailCopy=registering?"Verify your email to continue to Compass access options. If you already have an account, your saved progress and reports will be recovered.":"Use this secure link to return to your Compass account and saved progress.";
    const mailButton=registering?"Verify email and continue →":"Continue Compass →";
    let response;
    try{
      response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify({
        from:process.env.MAIL_FROM||"The Evolve Foundation <enquire@theevolvefoundation.com>",to:[email],subject:mailTitle,
        html:'<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:32px;color:#17201d"><p style="letter-spacing:.14em;font-size:11px">THE EVOLVE FOUNDATION · COMPASS</p><h1 style="font-family:Georgia,serif;font-size:34px;font-weight:500">'+mailTitle+'</h1><p>'+mailCopy+'</p><p style="margin:28px 0"><a href="'+link+'" style="display:inline-block;background:#17201d;color:#fff;text-decoration:none;padding:14px 20px">'+mailButton+'</a></p><p style="font-size:12px;color:#7a847f">This link expires in 30 minutes.</p></div>'
      })});
    }catch(e){console.error("Compass link email failed",e.name);}
    if(!response?.ok){
      await sql`UPDATE compass_sessions SET magic_token_hash=NULL,magic_expires_at=NULL WHERE id=${sessionId} AND magic_token_hash=${tokenHash}`;
      return json(res,502,{ok:false,message:"Could not send your secure link. Please try again."});
    }
    // The session cookie is issued only after the one-time link is verified.
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass link request failed",e.name);return json(res,500,{ok:false,message:"Unable to send your Compass link. Please try again."});}
};