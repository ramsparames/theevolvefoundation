const {getSql,json,parseBody,normalizeEmail}=require("./_lib");
const {sameOrigin,rateLimit,sendLinks,scope}=require("./_auth");
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid request."});
  try{
    const body=await parseBody(req),email=normalizeEmail(body.email);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json(res,400,{ok:false,message:"Please enter a valid email address."});
    const sql=getSql();
    if(!await rateLimit(sql,req,"recover",email,6,40))return json(res,429,{ok:false,message:"Too many requests. Please try again later."});
    const sessions=await sql`SELECT id,name,created_at FROM compass_sessions WHERE lower(email)=${email} AND (assessment_scope=${scope()} OR (assessment_scope IS NULL AND ${scope()==="preview"})) AND (${scope()!=="production"} OR (privacy_consent_version='compass-adult-pilot-v1' AND privacy_consented_at IS NOT NULL)) ORDER BY updated_at DESC LIMIT 20`;
    if(!sessions.length)return json(res,200,{ok:true});
    // Do not disclose whether an address is registered, including delivery errors.
    try{await sendLinks(sql,req,email,sessions);}catch(e){console.error("Compass recovery delivery unavailable",e.name);}
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass recovery failed",e.name);return json(res,500,{ok:false,message:"Unable to send your Compass link. Please try again."});}
};
