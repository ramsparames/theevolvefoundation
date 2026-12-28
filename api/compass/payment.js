const {createHmac,timingSafeEqual,randomUUID}=require("node:crypto");
const {getSql,json,parseBody}=require("./_lib");
const {ledger,paidAccess}=require("./_research");

const AMOUNT=99900, CURRENCY="INR";
const validOrder=id=>typeof id==="string"&&/^order_[a-zA-Z0-9]{1,64}$/.test(id);
const validPayment=id=>typeof id==="string"&&/^pay_[a-zA-Z0-9]{1,64}$/.test(id);
function testConfig(env=process.env){
  const key=env.RAZORPAY_KEY_ID,secret=env.RAZORPAY_KEY_SECRET;
  return env.VERCEL_ENV==="preview"&&typeof key==="string"&&key.startsWith("rzp_test_")&&secret?{key,secret}:null;
}
function signatureOk(secret,order,payment,signature){
  if(!validOrder(order)||!validPayment(payment)||typeof signature!=="string"||!/^[a-f0-9]{64}$/i.test(signature))return false;
  const expected=createHmac("sha256",secret).update(order+"|"+payment).digest();
  return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}
function captured(payment,order){
  return validPayment(payment?.id)&&payment.order_id===order&&payment.amount===AMOUNT&&payment.currency===CURRENCY&&payment.status==="captured"&&payment.captured===true&&Number(payment.amount_refunded||0)===0;
}
async function razor(config,path,body){
  const response=await fetch("https://api.razorpay.com/v1/"+path,{
    method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(config.key+":"+config.secret).toString("base64"),"Content-Type":"application/json"},
    ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error("Razorpay request failed: "+response.status);
  return response.json();
}
async function ensure(sql){
  await sql`CREATE TABLE IF NOT EXISTS compass_test_orders (
    session_id text PRIMARY KEY,
    order_id text UNIQUE,
    payment_id text UNIQUE,
    lease_token text,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz
  )`;
}
async function grant(sql,id,order,payment){
  // One atomic statement: no report allowance is granted without the stored order,
  // and a duplicate verification cannot reset the existing report count or expiry.
  const rows=await sql`WITH confirmed AS (
    UPDATE compass_test_orders SET payment_id=${payment.id},paid_at=coalesce(paid_at,now())
      WHERE session_id=${id} AND order_id=${order} AND (payment_id IS NULL OR payment_id=${payment.id})
      RETURNING session_id
  )
  UPDATE compass_research_ledger SET grant_kind='test_purchase',report_limit=2,updated_at=now()
    WHERE session_id IN (SELECT session_id FROM confirmed)
    AND grant_kind<>'purchase' RETURNING session_id`;
  return rows.length>0;
}
async function recover(sql,config,id,row){
  if(!validOrder(row?.order_id))return {paid:false,pending:false};
  const result=await razor(config,"orders/"+row.order_id+"/payments");
  const items=Array.isArray(result.items)?result.items:[];
  const payment=items.find(p=>captured(p,row.order_id));
  if(payment)return {paid:await grant(sql,id,row.order_id,payment),pending:false};
  return {paid:false,pending:items.some(p=>p.status==="authorized"||p.status==="created")};
}
async function handler(req,res){
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  const config=testConfig();
  if(!config)return json(res,503,{ok:false,message:"Compass test checkout is not configured on this deployment."});
  try{
    // Require same-origin browser requests for all payment operations.
    if(req.headers["sec-fetch-site"]&&req.headers["sec-fetch-site"]!=="same-origin")return json(res,403,{ok:false,message:"Invalid payment request."});
    const match=(req.headers.cookie||"").match(/(?:^|;\s*)compass_session=([^;]+)/);
    const id=match?decodeURIComponent(match[1]):"";
    if(!/^[a-f0-9-]{36}$/i.test(id))return json(res,401,{ok:false,message:"Sign in to Compass before checkout."});
    const body=await parseBody(req);
    if(!["create","verify","recover"].includes(body.action))return json(res,400,{ok:false,message:"Invalid payment action."});
    const sql=getSql(),sessions=await sql`SELECT id,name,data FROM compass_sessions WHERE id=${id} LIMIT 1`;
    if(!sessions.length)return json(res,401,{ok:false,message:"Sign in to Compass before checkout."});
    const entitlement=await ledger(sql,sessions[0]);
    if(paidAccess(entitlement))return json(res,200,{ok:true,paid:true});
    await ensure(sql);
    let row=(await sql`SELECT * FROM compass_test_orders WHERE session_id=${id}`)[0];
    if(body.action==="verify"){
      if(!row||body.razorpay_order_id!==row.order_id||!signatureOk(config.secret,row.order_id,body.razorpay_payment_id,body.razorpay_signature))
        return json(res,400,{ok:false,message:"Payment verification failed. Please use Check payment status."});
      const payment=await razor(config,"payments/"+body.razorpay_payment_id);
      if(!captured(payment,row.order_id))return json(res,202,{ok:true,paid:false,pending:true,message:"Payment is not yet confirmed. Use Check payment status shortly."});
      if(!await grant(sql,id,row.order_id,payment))throw Error("Payment grant not recorded");
      return json(res,200,{ok:true,paid:true});
    }
    if(row?.order_id){
      const recovered=await recover(sql,config,id,row);
      if(recovered.paid)return json(res,200,{ok:true,paid:true});
      if(recovered.pending)return json(res,200,{ok:true,paid:false,pending:true,message:"Payment is pending. Check payment status before retrying."});
    }
    if(body.action==="recover")return json(res,200,{ok:true,paid:false});
    if(!row?.order_id){
      const lease=randomUUID();
      const acquired=await sql`INSERT INTO compass_test_orders(session_id,lease_token,lease_until) VALUES(${id},${lease},now()+interval '30 seconds')
        ON CONFLICT(session_id) DO UPDATE SET lease_token=${lease},lease_until=now()+interval '30 seconds'
        WHERE compass_test_orders.order_id IS NULL AND (compass_test_orders.lease_until IS NULL OR compass_test_orders.lease_until<now())
        RETURNING session_id`;
      if(!acquired.length)return json(res,409,{ok:false,message:"Checkout is already being prepared. Please try again shortly."});
      const order=await razor(config,"orders",{amount:AMOUNT,currency:CURRENCY,receipt:"cmp_"+id,partial_payment:false});
      if(!validOrder(order.id)||order.amount!==AMOUNT||order.currency!==CURRENCY)throw Error("Unexpected order response");
      const updated=await sql`UPDATE compass_test_orders SET order_id=${order.id},lease_until=NULL,lease_token=NULL
        WHERE session_id=${id} AND lease_token=${lease} AND order_id IS NULL RETURNING order_id`;
      if(!updated.length)throw Error("Checkout lease lost");
      row=updated[0];
    }
    return json(res,200,{ok:true,paid:false,key:config.key,orderId:row.order_id,amount:AMOUNT,currency:CURRENCY});
  }catch(e){console.error("Compass test payment error",e.name);return json(res,503,{ok:false,message:"Checkout is temporarily unavailable. Your answers are safe. Please try again."});}
}
module.exports=handler;
module.exports.testConfig=testConfig;
module.exports.signatureOk=signatureOk;
module.exports.captured=captured;
