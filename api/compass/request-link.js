const {getSql,json,parseBody,normalizeEmail,token,hash}=require("./_lib");
const escape=value=>String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  try{
    const body=await parseBody(req),email=normalizeEmail(body.email);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json(res,400,{ok:false,message:"Please enter a valid email address."});
    if(!process.env.RESEND_API_KEY)return json(res,503,{ok:false,message:"Email delivery is temporarily unavailable."});
    const sql=getSql();
    // A recovery email is the only path from an email address to an existing
    // assessment. Include distinct sessions rather than overwriting or merging them.
    const sessions=await sql`SELECT id,name,created_at FROM compass_sessions WHERE lower(email)=${email} ORDER BY updated_at DESC LIMIT 20`;
    if(!sessions.length)return json(res,200,{ok:true});
    const origin=process.env.APP_ORIGIN||"https://"+req.headers.host;
    const issued=[];
    for(const session of sessions){
      const raw=token(),digest=hash(raw),expires=new Date(Date.now()+30*60*1000);
      const rows=await sql`UPDATE compass_sessions SET magic_token_hash=${digest},magic_expires_at=${expires}
        WHERE id=${session.id} AND (magic_expires_at IS NULL OR magic_expires_at<now()+interval '29 minutes') RETURNING id`;
      if(rows.length)issued.push({id:session.id,digest,raw,name:session.name,date:String(new Date(session.created_at).toISOString()).slice(0,10)});
    }
    if(!issued.length)return json(res,200,{ok:true});
    const links=issued.map(s=>'<p style="margin:18px 0"><a href="'+escape(origin+"/compass/continue.html?token="+encodeURIComponent(s.raw))+'" style="display:inline-block;background:#17201d;color:#fff;text-decoration:none;padding:14px 20px">'+escape(issued.length===1?"Open My Compass →":(s.name||"Compass")+" · "+s.date+" →")+'</a></p>').join("");
    let response;
    try{
      response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify({
        from:process.env.MAIL_FROM||"The Evolve Foundation <enquire@theevolvefoundation.com>",to:[email],subject:"Sign in to My Compass",
        html:'<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:32px;color:#17201d"><p style="letter-spacing:.14em;font-size:11px">THE EVOLVE FOUNDATION · COMPASS</p><h1 style="font-family:Georgia,serif;font-size:34px;font-weight:500">Sign in to My Compass</h1><p>Open the secure link to return to your saved assessment and reports.'+(issued.length>1?' Choose the assessment you want to continue.':'')+'</p>'+links+'<p style="font-size:12px;color:#7a847f">Each link expires in 30 minutes and can only be used once. If you did not request this email, you can ignore it.</p></div>'
      })});
    }catch(e){console.error("Compass link email failed",e.name);}
    if(!response?.ok){
      for(const s of issued)await sql`UPDATE compass_sessions SET magic_token_hash=NULL,magic_expires_at=NULL WHERE id=${s.id} AND magic_token_hash=${s.digest}`;
      return json(res,502,{ok:false,message:"Could not send your secure link. Please try again."});
    }
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass recovery failed",e.name);return json(res,500,{ok:false,message:"Unable to send your Compass link. Please try again."});}
};