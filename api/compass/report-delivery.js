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
    const counts=await sql`SELECT count(*) FILTER (WHERE status='pending' AND (first_attempt_at IS NULL OR first_attempt_at>now()-interval '23 hours'))::integer AS pending,
      count(*) FILTER (WHERE status='needs_review' OR (status IN ('pending','sending') AND first_attempt_at<=now()-interval '23 hours'))::integer AS needs_review
      FROM compass_owner_report_outbox WHERE delivery_environment=${environment()}`;
    return json(res,200,{ok:true,...results,outstanding:counts[0]||{pending:0,needs_review:0}});
  }catch(e){console.error("Compass owner retry failed",e.name);return json(res,503,{ok:false});}
}
module.exports=handler;
module.exports.authorized=authorized;
