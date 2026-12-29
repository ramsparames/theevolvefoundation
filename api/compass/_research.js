const {createHash,createHmac,randomUUID,timingSafeEqual}=require("node:crypto");
const {ensureOwnerSchema,environment,CONSENT_VERSION}=require("./_owner-report");
const HEADINGS=["RECOMMENDED DIRECTION","WHY THIS FITS YOU","ALTERNATIVE PATHWAY","COURSES AND COLLEGES","YOUR ACTION PLAN","BEFORE YOU COMMIT","PARENT SUMMARY"];
let schemaPromise;
function ensureResearchSchema(sql){
  if(!schemaPromise)schemaPromise=sql`CREATE TABLE IF NOT EXISTS compass_research_ledger (
    session_id text PRIMARY KEY,
    student_name text NOT NULL DEFAULT '',
    report_limit integer NOT NULL DEFAULT 0 CHECK (report_limit BETWEEN 0 AND 2),
    grant_kind text NOT NULL DEFAULT 'preview',
    reports jsonb NOT NULL DEFAULT '[]'::jsonb,
    job_id text,
    job_fingerprint text,
    job_status text NOT NULL DEFAULT 'idle',
    lease_until timestamptz,
    attempts integer NOT NULL DEFAULT 0,
    attempt_window timestamptz NOT NULL DEFAULT now(),
    first_completed_at timestamptz,
    expires_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`.then(()=>sql`ALTER TABLE compass_research_ledger ADD COLUMN IF NOT EXISTS grant_kind text NOT NULL DEFAULT 'preview'`).then(()=>ensureOwnerSchema(sql)).catch(e=>{schemaPromise=null;throw e;});
  return schemaPromise;
}
function fingerprint(evidence){
  function canonical(v){
    if(Array.isArray(v))return v.map(canonical);
    if(v&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
    return v;
  }
  return createHash("sha256").update(JSON.stringify(canonical(evidence))).digest("hex");
}
function readJson(v,fallback){if(typeof v==="string"){try{return JSON.parse(v)}catch{return fallback}}return v??fallback;}
function validLegacy(sessionId,legacy){
  if(!legacy||!process.env.OPENAI_API_KEY||typeof legacy.receipt!=="string"||!/^[a-f0-9]{64}$/.test(legacy.receipt)||typeof legacy.parentSummary!=="string"||!Array.isArray(legacy.sources)||!legacy.sources.length||!HEADINGS.every(h=>typeof legacy.sections?.[h]==="string"&&legacy.sections[h].trim())||typeof legacy.fingerprint!=="string"||!Number.isFinite(Date.parse(legacy.researchedAt)))return null;
  const fields=[sessionId,legacy.researchedAt,legacy.parentSummary,legacy.sources];
  if(legacy.receiptVersion===2)fields.push(legacy.sections["COURSES AND COLLEGES"]);
  const expected=createHmac("sha256",process.env.OPENAI_API_KEY).update(JSON.stringify(fields)).digest("hex");
  if(!timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(legacy.receipt,"hex")))return null;
  let evidence;try{evidence=JSON.parse(legacy.fingerprint)}catch{return null}
  return {...legacy,reportId:randomUUID(),evidenceHash:fingerprint(evidence),legacy:true};
}
function previewEnabled(){return process.env.VERCEL_ENV!=="production"&&(process.env.VERCEL_ENV==="preview"||process.env.VERCEL_ENV==="development"||process.env.COMPASS_PREVIEW_MODE==="true");}
async function ledger(sql,session){
  await ensureResearchSchema(sql);
  const id=String(session.id),data=readJson(session.data,{});
  const legacy=validLegacy(id,data?.__step5?.research);
  const student=String(legacy?.firstName||"").trim();
  const reports=legacy?[legacy]:[];
  const initialLimit=reports.length;
  const grantKind=previewEnabled()?"preview":"legacy";
  const completed=legacy?new Date(legacy.researchedAt).toISOString():null;
  await sql`INSERT INTO compass_research_ledger(session_id,student_name,report_limit,grant_kind,reports,first_completed_at,expires_at)
    VALUES(${id},${student},${initialLimit},${grantKind},${JSON.stringify(reports)}::jsonb,${completed}::timestamptz,CASE WHEN ${completed}::timestamptz IS NULL THEN NULL ELSE ${completed}::timestamptz+interval '90 days' END)
    ON CONFLICT(session_id) DO NOTHING`;
  if(legacy)await sql`UPDATE compass_research_ledger SET reports=${JSON.stringify(reports)}::jsonb,student_name=CASE WHEN student_name='' THEN ${student} ELSE student_name END,
    first_completed_at=coalesce(first_completed_at,${completed}::timestamptz),expires_at=coalesce(expires_at,${completed}::timestamptz+interval '90 days'),
    report_limit=greatest(report_limit,1),updated_at=now()
    WHERE session_id=${id} AND jsonb_array_length(reports)=0 AND (job_status<>'running' OR lease_until<=now())
      AND (student_name='' OR lower(student_name)=lower(${student}))`;
  const rows=await sql`SELECT * FROM compass_research_ledger WHERE session_id=${id}`;
  return rows[0];
}
function paidAccess(row){return (process.env.VERCEL_ENV==="production"&&row.grant_kind==="purchase")||(previewEnabled()&&row.grant_kind==="test_purchase");}
function state(row){
  const reports=readJson(row.reports,[]);
  const active=row.job_status==="running"&&Date.parse(row.lease_until)>Date.now();
  const expired=Boolean(row.expires_at&&Date.parse(row.expires_at)<=Date.now());
  return {ok:true,studentName:row.student_name,reports,remaining:expired||!paidAccess(row)?0:Math.max(0,row.report_limit-reports.length),reportLimit:row.report_limit,expiresAt:row.expires_at,jobStatus:active?"running":row.job_status==="running"?"interrupted":row.job_status,jobFingerprint:active?row.job_fingerprint:null,preview:previewEnabled()};
}
async function claim(sql,session,studentName,evidence){
  const row=await ledger(sql,session);
  const hash=fingerprint(evidence),id=String(session.id);
  const current=state(row);
  if(row.student_name&&row.student_name.toLowerCase()!==studentName.toLowerCase())return {status:409,body:{ok:false,code:"STUDENT_MISMATCH",message:"This Compass account is already linked to another student. Use the original student's account."}};
  const existing=current.reports.find(r=>r.evidenceHash===hash);
  if(existing)return {status:200,body:{ok:true,...existing,reused:true}};
  if(current.jobStatus==="running")return {status:202,body:{ok:false,code:"RESEARCH_RUNNING",message:"Research is already in progress. You can return to Compass to check the result."}};
  if(!current.remaining)return {status:403,body:{ok:false,code:"REPORT_LIMIT",message:"No report entitlement is available for this assessment. Your existing reports remain accessible."}};
  const jobId=randomUUID();
  const acquired=await sql`UPDATE compass_research_ledger SET job_id=${jobId},job_fingerprint=${hash},job_status='running',
    lease_until=now()+interval '240 seconds',student_name=CASE WHEN student_name='' THEN ${studentName} ELSE student_name END,
    attempts=CASE WHEN attempt_window<now()-interval '1 hour' THEN 1 ELSE attempts+1 END,
    attempt_window=CASE WHEN attempt_window<now()-interval '1 hour' THEN now() ELSE attempt_window END,updated_at=now()
    WHERE session_id=${id} AND (student_name='' OR lower(student_name)=lower(${studentName}))
    AND (job_status<>'running' OR lease_until<=now())
    AND jsonb_array_length(reports)<report_limit AND (expires_at IS NULL OR expires_at>now()) AND ((grant_kind='purchase' AND ${process.env.VERCEL_ENV==='production'}) OR (grant_kind='test_purchase' AND ${previewEnabled()}))
    AND (attempt_window<now()-interval '1 hour' OR attempts<6)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(reports) r WHERE r->>'evidenceHash'=${hash})
    RETURNING job_id`;
  if(!acquired.length)return {status:409,body:{ok:false,code:"RESEARCH_CONFLICT",message:"Another request is processing, your report limit was reached, or too many retries were made. Check your saved reports before trying again."}};
  return {jobId,hash,id};
}
async function complete(sql,job,report,ownerCopy=null){
  const record={...report,reportId:job.jobId,evidenceHash:job.hash};
  const rows=await sql`WITH completed AS (
    UPDATE compass_research_ledger SET reports=reports||${JSON.stringify([record])}::jsonb,
      first_completed_at=coalesce(first_completed_at,now()),expires_at=coalesce(expires_at,now()+interval '90 days'),
      job_status='completed',lease_until=NULL,updated_at=now()
    WHERE session_id=${job.id} AND job_id=${job.jobId} AND job_status='running' AND lease_until>now()
      AND ((grant_kind='purchase' AND ${process.env.VERCEL_ENV==='production'}) OR (grant_kind='test_purchase' AND ${previewEnabled()}))
      AND jsonb_array_length(reports)<report_limit
    RETURNING session_id,jsonb_array_length(reports) AS report_number
  ), queued AS (
    INSERT INTO compass_owner_report_outbox(report_id,session_id,report_number,account_email,consent_version,consented_at,delivery_environment)
    SELECT ${job.jobId},session_id,report_number,${ownerCopy?.email||""},${CONSENT_VERSION},${ownerCopy?.consentedAt||null}::timestamptz,${environment()}
    FROM completed WHERE ${Boolean(ownerCopy?.email && ownerCopy?.consentedAt)}
    ON CONFLICT(report_id) DO NOTHING RETURNING report_id
  ) SELECT session_id FROM completed`;
  if(!rows.length)throw new Error("Research lease no longer owned");
  return record;
}
async function fail(sql,job){
  if(!job?.jobId)return;
  await sql`UPDATE compass_research_ledger SET job_status='failed',lease_until=NULL,updated_at=now()
    WHERE session_id=${job.id} AND job_id=${job.jobId} AND job_status='running'`;
}
module.exports={ledger,state,claim,complete,fail,fingerprint,validLegacy,paidAccess};
