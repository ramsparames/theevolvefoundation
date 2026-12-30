// A completion copy is an optional, consented service-quality notification.
// Never accept a recipient, report content or account email from the browser.
const {randomUUID}=require("node:crypto");
const OWNER_INBOX="enquire@theevolvefoundation.com";
const CONSENT_VERSION="compass-owner-report-v1";
const HEADINGS=["RECOMMENDED DIRECTION","WHY THIS FITS YOU","ALTERNATIVE PATHWAY","COURSES AND COLLEGES","YOUR ACTION PLAN","BEFORE YOU COMMIT","PARENT SUMMARY"];

function environment(env=process.env){
  return ["preview","production"].includes(env.VERCEL_ENV)?env.VERCEL_ENV:"development";
}
function config(env=process.env){
  // Preview is available to consented test participants; production still needs
  // a deliberate launch-time enablement. No mail is sent from local development.
  const mode=environment(env);
  const enabled=mode==="preview"?env.COMPASS_OWNER_REPORT_EMAIL_ENABLED!=="false":mode==="production"&&env.COMPASS_OWNER_REPORT_EMAIL_ENABLED==="true";
  if(!enabled||!env.RESEND_API_KEY)return null;
  return {key:env.RESEND_API_KEY,from:env.MAIL_FROM||"The Evolve Foundation <enquire@theevolvefoundation.com>",environment:environment(env)};
}
function consent(body){
  return body?.ownerReportConsent===true && body?.ownerReportConsentVersion===CONSENT_VERSION;
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function payload(record,row,settings){
  if(!record||record.reportId!==row.report_id||!HEADINGS.every(h=>typeof record.sections?.[h]==="string"&&record.sections[h].trim()))throw Error("Invalid stored report");
  if(!row.account_email||!row.consented_at||row.consent_version!==CONSENT_VERSION)throw Error("Missing recorded consent");
  const title=Number(row.report_number)===1?"New Compass report":"Compass reassessment";
  const name=String(record.firstName||"").trim();
  const summary=title+"\nStudent first name: "+name+"\nAccount email: "+row.account_email+"\nReport reference: "+row.report_id+"\nCompleted: "+record.researchedAt+"\nSharing consent: "+new Date(row.consented_at).toISOString()+" ("+row.consent_version+")";
  const sourceList=(Array.isArray(record.sources)?record.sources:[]).filter(s=>/^https?:\/\//i.test(s.url||"")).map((s,i)=>"["+(i+1)+"] "+String(s.title||s.url)+": "+s.url).join("\n");
  const sections=HEADINGS.map(h=>h+"\n"+record.sections[h]).join("\n\n");
  const prefix=settings.environment==="production"?"":"[TEST] ";
  const text=summary+"\n\n"+sections+"\n\nRESEARCH SOURCES\n"+sourceList+"\n\nPrivate: shared with The Evolve Foundation for service-quality review with explicit consent. Do not forward or use for marketing.";
  const html='<div style="font:15px/1.6 Arial,sans-serif;max-width:720px;margin:0 auto;color:#18251f"><p style="font-size:12px;letter-spacing:.12em">THE EVOLVE FOUNDATION · COMPASS</p><h1>'+escapeHtml(prefix+title)+'</h1><p style="white-space:pre-wrap">'+escapeHtml(summary)+'</p>'+HEADINGS.map(h=>'<h2 style="font-size:18px;margin:28px 0 8px">'+escapeHtml(h)+'</h2><p style="white-space:pre-wrap">'+escapeHtml(record.sections[h])+'</p>').join("")+'<h2 style="font-size:18px">RESEARCH SOURCES</h2><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(sourceList)+'</p><p style="font-size:12px;color:#58655e">Private: shared with The Evolve Foundation for service-quality review with explicit consent. Do not forward or use for marketing.</p></div>';
  return {from:settings.from,to:[OWNER_INBOX],subject:prefix+title+" · "+(name.replace(/[\r\n]/g," ").slice(0,60)||"Student"),text,html};
}

async function ensureOwnerSchema(sql){
  await sql`CREATE TABLE IF NOT EXISTS compass_owner_report_outbox (
    report_id text PRIMARY KEY, session_id text NOT NULL, report_number integer NOT NULL,
    account_email text NOT NULL, consent_version text NOT NULL, consented_at timestamptz NOT NULL,
    delivery_environment text NOT NULL, status text NOT NULL DEFAULT 'pending',
    attempts integer NOT NULL DEFAULT 0, first_attempt_at timestamptz,
    next_attempt_at timestamptz NOT NULL DEFAULT now(), lease_token text, lease_until timestamptz,
    provider_id text, accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS compass_owner_report_pending_idx ON compass_owner_report_outbox(delivery_environment,status,next_attempt_at)`;
}

// A leased outbox row and the provider idempotency key prevent duplicate sends
// across refreshes, concurrent requests and ambiguous network responses.
// Do not retry an ambiguous send past the provider's 24-hour deduplication window.
async function deliverOne(sql,{sessionId=null,reportId=null,env=process.env,send=fetch}={}){
  const settings=config(env);
  if(!settings)return {status:"disabled"};
  const lease=randomUUID();
  const rows=await sql`UPDATE compass_owner_report_outbox SET status='sending',attempts=attempts+1,
      first_attempt_at=coalesce(first_attempt_at,now()),lease_token=${lease},lease_until=now()+interval '30 seconds'
    WHERE report_id=(SELECT report_id FROM compass_owner_report_outbox
      WHERE delivery_environment=${settings.environment} AND (${sessionId}::text IS NULL OR session_id=${sessionId})
      AND (${reportId}::text IS NULL OR report_id=${reportId})
      AND (status='pending' OR (status='sending' AND lease_until<now()))
      AND next_attempt_at<=now() AND attempts<6
      AND (first_attempt_at IS NULL OR first_attempt_at>now()-interval '23 hours')
      ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`;
  if(!rows.length)return {status:"none"};
  const row=rows[0];
  try{
    const history=await sql`SELECT reports FROM compass_research_ledger WHERE session_id=${row.session_id}`;
    const list=typeof history[0]?.reports==="string"?JSON.parse(history[0].reports):history[0]?.reports;
    const record=Array.isArray(list)?list.find(r=>r.reportId===row.report_id):null;
    const body=payload(record,row,settings);
    const response=await send("https://api.resend.com/emails",{
      method:"POST",headers:{Authorization:"Bearer "+settings.key,"Content-Type":"application/json","Idempotency-Key":"compass-owner-report/"+row.report_id},
      body:JSON.stringify(body),signal:AbortSignal.timeout(6500)
    });
    if(!response.ok)throw Error("Provider rejected email");
    const result=await response.json();
    if(typeof result.id!=="string"||!result.id)throw Error("Provider did not return email ID");
    await sql`UPDATE compass_owner_report_outbox SET status='accepted',provider_id=${result.id},accepted_at=now(),lease_token=NULL,lease_until=NULL WHERE report_id=${row.report_id} AND lease_token=${lease}`;
    return {status:"accepted"};
  }catch(error){
    // The completed customer report remains saved even when notification fails.
    try{await sql`UPDATE compass_owner_report_outbox SET status=CASE WHEN attempts>=6 THEN 'needs_review' ELSE 'pending' END,next_attempt_at=now()+interval '2 minutes',lease_token=NULL,lease_until=NULL WHERE report_id=${row.report_id} AND lease_token=${lease}`;}
    catch(e){console.error("Compass owner copy lease cleanup failed",e.name);}
    console.error("Compass owner copy requires retry",error.name);
    return {status:"pending"};
  }
}
module.exports={OWNER_INBOX,CONSENT_VERSION,environment,config,consent,payload,ensureOwnerSchema,deliverOne};
