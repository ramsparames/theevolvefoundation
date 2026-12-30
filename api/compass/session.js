const {getSql,json}=require("./_lib");
const {authenticate}=require("./_auth");
const {ledger,paidAccess}=require("./_research");
module.exports=async(req,res)=>{
  if(req.method!=="GET")return json(res,405,{ok:false,message:"Method not allowed."});
  try{
    const sql=getSql(),row=await authenticate(sql,req);
    if(!row)return json(res,401,{ok:false,message:"Sign in using your secure Compass email link."});
    const paid=paidAccess(await ledger(sql,row));
    return json(res,200,{ok:true,session:{assessmentId:String(row.id),email:row.email,name:row.name,status:row.status,updated_at:row.updated_at,data:{...(typeof row.data==="string"?JSON.parse(row.data):row.data),__assessmentId:String(row.id),__paid:paid}}});
  }catch(e){console.error("Compass session failed",e.name);return json(res,500,{ok:false,message:"Unable to load Compass."});}
};
