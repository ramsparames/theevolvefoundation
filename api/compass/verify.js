const {getSql,json,parseBody}=require("./_lib");
const {sameOrigin,consume,authCookie,rateLimit,revoke}=require("./_auth");
const {ledger,paidAccess}=require("./_research");
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Open the secure link and choose Continue."});
  if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid request."});
  try{
    const body=await parseBody(req),raw=typeof body.token==="string"?body.token:"";
    if(!/^[A-Za-z0-9_-]{43}$/.test(raw))return json(res,400,{ok:false,message:"Missing or invalid Compass link."});
    const sql=getSql();
    if(!await rateLimit(sql,req,"verify",raw,5,60))return json(res,429,{ok:false,message:"Too many attempts. Please wait."});
    const verified=await consume(sql,raw);
    if(!verified)return json(res,410,{ok:false,message:"This Compass link has expired or has been used. Request a new one."});
    const session=verified.session;
    await revoke(sql,req);
    res.setHeader("Set-Cookie",authCookie(verified.bearer));
    return json(res,200,{ok:true,answers:{...(typeof session.data==="string"?JSON.parse(session.data):session.data),__assessmentId:String(session.id),__paid:paidAccess(await ledger(sql,session))},name:session.name,email:session.email});
  }catch(e){console.error("Compass verification failed",e.name);return json(res,500,{ok:false,message:"Unable to continue Compass. Please request a new link."});}
};
