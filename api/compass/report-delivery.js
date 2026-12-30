const {timingSafeEqual}=require("node:crypto");
const {getSql,json}=require("./_lib");
const {deliverOne,ensureOwnerSchema,config,environment}=require("./_owner-report");
function authorized(req,env=process.env){
  const secret=env.COMPASS_OWNER_RETRY_SECRET||env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const want=Buffer.from("Bearer "+secret),got=Buffer.from(req.headers.authorization||"");
  return want.length===got.length&&timingSafeEqual(want,got);
}
async function handler(req,res){
  if(req.method!=="GET"&&req.method!=="POST")return json(res,405,{ok:false});
  if(!authorized(req))return json(res,401,{ok:false});
  if(!config())return json(res,503,{ok:false,message:"Report delivery is disabled."});
  try{
    const sql=getSql();await ensureOwnerSchema(sql);
    const results={accepted:0,pending:0};
    for(let i=0;i<5;i++){
      const result=await deliverOne(sql);
      if(result.status==="none"||result.status==="disabled")break;
      results[result.status]=(results[result.status]||0)+1;
    }
    // Aggregate only: no names, emails, report text, payment identifiers or secrets.
    const counts=await sql`SELECT count(*) FILTER (WHERE status IN ('pending','sending') AND attempts<6 AND (first_attempt_at IS NULL OR first_attempt_at>now()-interval '23 hours'))::integer AS pending,
      count(*) FILTER (WHERE status='needs_review' OR (status IN ('pending','sending') AND (attempts>=6 OR first_attempt_at<=now()-interval '23 hours')))::integer AS needs_review
      FROM compass_owner_report_outbox WHERE delivery_environment=${environment()}`;
    const jobs=await sql`SELECT count(*) FILTER (WHERE l.job_status='running' AND l.lease_until>now())::integer AS running,
      count(*) FILTER (WHERE l.job_status='running' AND l.lease_until<=now())::integer AS interrupted,
      count(*) FILTER (WHERE l.job_status='failed')::integer AS failed,
      count(*) FILTER (WHERE l.grant_kind IN ('purchase','test_purchase') AND jsonb_array_length(l.reports)=0
        AND (l.job_status='failed' OR (l.job_status='running' AND l.lease_until<=now()))
        AND p.paid_at<now()-interval '15 minutes')::integer AS paid_failed_or_stuck
      FROM compass_research_ledger l JOIN compass_sessions s ON s.id::text=l.session_id
      LEFT JOIN compass_payment_orders p ON p.session_id=l.session_id AND p.mode=${environment()==="production"?"live":"test"}
      WHERE s.assessment_scope=${environment()}`;
    const payments=await sql`SELECT count(*) FILTER (WHERE p.payment_status IN ('refund_review','duplicate_review'))::integer AS needs_review
      FROM compass_payment_orders p JOIN compass_sessions s ON s.id::text=p.session_id
      WHERE s.assessment_scope=${environment()} AND p.mode=${environment()==="production"?"live":"test"}`;
    const outstanding=counts[0]||{pending:0,needs_review:0},research=jobs[0]||{},payment=payments[0]||{};
    const needsAttention=Boolean(outstanding.needs_review||research.interrupted||research.failed||research.paid_failed_or_stuck||payment.needs_review);
    if(needsAttention)console.warn("Compass operations review needed",{outstanding,research,payment});
    return json(res,200,{ok:true,...results,outstanding,research,payment,needsAttention});
  }catch(e){console.error("Compass owner retry failed",e.name);return json(res,503,{ok:false});}
}
module.exports=handler;
module.exports.authorized=authorized;
