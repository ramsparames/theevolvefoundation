const {randomUUID}=require("node:crypto");
const {getSql,json,parseBody,normalizeEmail,cookie}=require("./_lib");
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  try{
    const body=await parseBody(req),email=normalizeEmail(body.email);
    const name=String(body.name||"").trim().normalize("NFC");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json(res,400,{ok:false,message:"Enter a valid email address."});
    if(!/^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,59}$/u.test(name))return json(res,400,{ok:false,message:"Enter your first name."});
    if(!body.answers||typeof body.answers!=="object"||Array.isArray(body.answers)||JSON.stringify(body.answers).length>200000)return json(res,400,{ok:false,message:"Your assessment could not be saved."});
    const purpose=body.purpose==="save"?"save":"checkout";
    const data={__studentName:name,__paid:false,__compass_view:purpose==="checkout"?"payment":"question",__compass_index:Math.max(0,Math.min(4,Number(body.index)||0))};
    // Accept only the free Know Me responses. No submitted report, payment flag,
    // account ID or existing entitlement can be imported into a new session.
    for(const key of ["interests","absorption","strengths","meaning","future"]){
      if(Array.isArray(body.answers[key]))data[key]=body.answers[key].filter(Number.isInteger).slice(0,4);
      if(typeof body.answers[key+"_example"]==="string")data[key+"_example"]=body.answers[key+"_example"].slice(0,600);
    }
    const id=randomUUID(),sql=getSql();
    // Never look up or attach an existing account on the basis of unverified email.
    await sql`INSERT INTO compass_sessions(id,email,name,data,status,magic_token_hash,magic_expires_at,created_at,updated_at)
      VALUES(${id},${email},${name},${JSON.stringify(data)}::jsonb,'in_progress',NULL,NULL,now(),now())`;
    res.setHeader("Set-Cookie",cookie("compass_session",id,60*60*24*30));
    return json(res,201,{ok:true,name,email});
  }catch(e){console.error("Compass session creation failed",e.name);return json(res,500,{ok:false,message:"Could not save your Compass right now. Your answers remain on this browser. Please try again."});}
};