const {getSql,json}=require("./_lib");
const {sameOrigin,revoke,authCookie,rawCookie}=require("./_auth");
module.exports=async(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid request."});
  try{if(rawCookie(req))await revoke(getSql(),req);res.setHeader("Set-Cookie",authCookie(""));return json(res,200,{ok:true});}
  catch(e){console.error("Compass sign out failed",e.name);return json(res,503,{ok:false,message:"Could not securely sign out. Please retry."});}
};
