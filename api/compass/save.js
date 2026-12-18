const {getSql,json,parseBody}=require("./_lib");
const {ledger,state,paidAccess}=require("./_research");
function sessionId(req){const m=(req.headers.cookie||"").match(/(?:^|;\s*)compass_session=([^;]+)/);return m?decodeURIComponent(m[1]):null;}
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  try{
    const id=sessionId(req);if(!id)return json(res,401,{ok:false,message:"Please sign in to save Compass."});
    const body=await parseBody(req);
    if(!body.answers||typeof body.answers!=="object"||Array.isArray(body.answers)||JSON.stringify(body.answers).length>200000)return json(res,400,{ok:false,message:"Compass data is missing or too large."});
    const sql=getSql();
    const rows=await sql`SELECT id,name,data FROM compass_sessions WHERE id=${id} LIMIT 1`;
    if(!rows.length)return json(res,401,{ok:false,message:"Please sign in to save Compass."});
    const entry=await ledger(sql,rows[0]);
    const info=state(entry);
    body.answers.__paid=paidAccess(entry);
    const student=String(body.answers.__studentName||"").trim().toLowerCase();
    if(info.studentName&&info.studentName.toLowerCase()!==student)return json(res,409,{ok:false,message:"This account is linked to another student."});
    const updated=await sql`UPDATE compass_sessions SET data=${JSON.stringify(body.answers)}::jsonb,status='in_progress',updated_at=NOW()
      WHERE id=${id} AND NOT EXISTS(SELECT 1 FROM compass_research_ledger WHERE session_id=${id} AND job_status='running' AND lease_until>now()) RETURNING id`;
    if(!updated.length)return json(res,409,{ok:false,message:"Research is in progress. Your assessment is already saved."});
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass save failed",e.name);return json(res,500,{ok:false,message:"Unable to save Compass. Your local answers remain available."});}
};