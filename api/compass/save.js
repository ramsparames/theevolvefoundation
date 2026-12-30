const {getSql,json,parseBody}=require("./_lib");
const {ledger,state,paidAccess}=require("./_research");
const {authenticate,sameOrigin}=require("./_auth");
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid request."});
  try{
    const body=await parseBody(req);
    if(!body.answers||typeof body.answers!=="object"||Array.isArray(body.answers)||JSON.stringify(body.answers).length>200000)return json(res,400,{ok:false,message:"Compass data is missing or too large."});
    const sql=getSql();
    const account=await authenticate(sql,req);
    if(!account)return json(res,401,{ok:false,message:"Please sign in to save Compass."});
    const id=account.id;
    if(body.assessmentId!==String(id))return json(res,409,{ok:false,code:"ASSESSMENT_CHANGED",message:"Your browser changed Compass accounts. Sign in again before saving."});
    const entry=await ledger(sql,account);
    body.answers.__assessmentId=String(id);
    const info=state(entry);
    body.answers.__paid=paidAccess(entry);
    // Browser input cannot import a report or manufacture a legacy receipt.
    if(body.answers.__step5?.research)delete body.answers.__step5.research;
    const student=String(body.answers.__studentName||"").trim().toLowerCase();
    if(String(info.studentName||account.name||"").toLowerCase()!==student)return json(res,409,{ok:false,message:"This account is linked to another student."});
    const updated=await sql`UPDATE compass_sessions SET data=${JSON.stringify(body.answers)}::jsonb,status='in_progress',updated_at=NOW()
      WHERE id=${id} AND NOT EXISTS(SELECT 1 FROM compass_research_ledger WHERE session_id=${id} AND job_status='running' AND lease_until>now()) RETURNING id`;
    if(!updated.length)return json(res,409,{ok:false,message:"Research is in progress. Your assessment is already saved."});
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass save failed",e.name);return json(res,500,{ok:false,message:"Unable to save Compass. Your local answers remain available."});}
};