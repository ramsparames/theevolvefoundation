const {json,cookie}=require("./_lib");
module.exports=(req,res)=>{
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  res.setHeader("Set-Cookie",cookie("compass_session","",0));
  return json(res,200,{ok:true});
};