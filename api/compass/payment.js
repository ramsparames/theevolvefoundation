const {createHmac,timingSafeEqual,randomUUID}=require("node:crypto");
const {getSql,json,parseBody,readRaw}=require("./_lib");
const {ledger,paidAccess}=require("./_research");
const {authenticate,sameOrigin,rateLimit}=require("./_auth");

const AMOUNT=99900,CURRENCY="INR";
const validOrder=id=>typeof id==="string"&&/^order_[a-zA-Z0-9]{1,64}$/.test(id);
const validPayment=id=>typeof id==="string"&&/^pay_[a-zA-Z0-9]{1,64}$/.test(id);
function testConfig(env=process.env){
  const key=env.RAZORPAY_KEY_ID,secret=env.RAZORPAY_KEY_SECRET;
  return env.VERCEL_ENV==="preview"&&typeof key==="string"&&key.startsWith("rzp_test_")&&secret?{key,secret,mode:"test",webhookSecret:env.RAZORPAY_WEBHOOK_SECRET}:null;
}
function providerConfig(env=process.env){
  if(env.VERCEL_ENV!=="production")return testConfig(env);
  // A separate, explicit launch gate. A live key by itself cannot start real checkout.
  const key=env.RAZORPAY_KEY_ID,secret=env.RAZORPAY_KEY_SECRET,webhookSecret=env.RAZORPAY_WEBHOOK_SECRET;
  return env.COMPASS_PRODUCTION_DATA_VERIFIED==="true"&&env.COMPASS_DATABASE_URL&&env.COMPASS_DATABASE_URL!==env.DATABASE_URL&&typeof key==="string"&&key.startsWith("rzp_live_")&&secret&&webhookSecret&&webhookSecret!==secret?{key,secret,mode:"live",webhookSecret}:null;
}
function paymentConfig(env=process.env){const config=providerConfig(env);return config?.mode==="live"&&(env.COMPASS_LIVE_PAYMENTS_ENABLED!=="true"||env.COMPASS_PRIVACY_APPROVED!=="true"||env.COMPASS_PUBLIC_APP_ENABLED!=="true")?null:config;}
function equalHex(expected,signature){return typeof signature==="string"&&/^[a-f0-9]{64}$/i.test(signature)&&timingSafeEqual(expected,Buffer.from(signature,"hex"));}
function signatureOk(secret,order,payment,signature){return validOrder(order)&&validPayment(payment)&&equalHex(createHmac("sha256",secret).update(order+"|"+payment).digest(),signature);}
function webhookOk(secret,raw,signature){return Boolean(secret&&Buffer.isBuffer(raw)&&equalHex(createHmac("sha256",secret).update(raw).digest(),signature));}
function correctPayment(payment,order){return validPayment(payment?.id)&&payment.order_id===order&&payment.amount===AMOUNT&&payment.currency===CURRENCY;}
function captured(payment,order){return correctPayment(payment,order)&&payment.status==="captured"&&payment.captured===true&&Number(payment.amount_refunded||0)===0;}
function refunded(payment,order){return correctPayment(payment,order)&&(payment.status==="refunded"||Number(payment.amount_refunded||0)>0);}
function classify(items,order){
  const matches=(Array.isArray(items)?items:[]).filter(p=>correctPayment(p,order));
  const reversal=matches.find(p=>refunded(p,order));if(reversal)return {status:"refund_review",payment:reversal};
  const paid=matches.filter(p=>captured(p,order));
  if(paid.length>1)return {status:"duplicate_review",payment:paid[0]};
  if(paid.length===1)return {status:"paid",payment:paid[0]};
  if(matches.some(p=>p.status==="authorized"||p.status==="created"))return {status:"pending"};
  return {status:"unpaid"};
}
async function razor(config,path,body){
  const response=await fetch("https://api.razorpay.com/v1/"+path,{method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(config.key+":"+config.secret).toString("base64"),"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("Razorpay request failed: "+response.status);
  return response.json();
}
let schemaPromise;
function ensure(sql,mode){
  if(!schemaPromise)schemaPromise=(async()=>{
    await sql`CREATE TABLE IF NOT EXISTS compass_payment_orders (
      mode text NOT NULL,session_id text NOT NULL,order_id text UNIQUE,payment_id text UNIQUE,
      payment_status text NOT NULL DEFAULT 'created',amount_refunded integer NOT NULL DEFAULT 0,
      lease_token text,lease_until timestamptz,created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(mode,session_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS compass_payment_events (mode text NOT NULL,event_id text NOT NULL,processed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(mode,event_id))`;
    if(mode==="test"){
      await sql`CREATE TABLE IF NOT EXISTS compass_test_orders (session_id text PRIMARY KEY,order_id text UNIQUE,payment_id text UNIQUE,lease_token text,lease_until timestamptz,created_at timestamptz NOT NULL DEFAULT now(),paid_at timestamptz)`;
      await sql`INSERT INTO compass_payment_orders(mode,session_id,order_id,payment_id,payment_status,created_at,paid_at)
        SELECT 'test',session_id,order_id,payment_id,CASE WHEN paid_at IS NOT NULL THEN 'paid' ELSE 'created' END,created_at,paid_at FROM compass_test_orders
        ON CONFLICT DO NOTHING`;
    }
  })().catch(e=>{schemaPromise=null;throw e;});
  return schemaPromise;
}
async function applyPayment(sql,config,row,outcome){
  const p=outcome.payment,mode=config.mode,id=row.session_id,order=row.order_id;
  if(outcome.status==="paid"){
    const grantKind=mode==="live"?"purchase":"test_purchase";
    // Stored order plus authoritative capture; a refunded/reviewed order cannot be reactivated by delayed events.
    const rows=await sql`WITH confirmed AS (
      UPDATE compass_payment_orders SET payment_id=${p.id},payment_status='paid',paid_at=coalesce(paid_at,now()),updated_at=now()
      WHERE mode=${mode} AND session_id=${id} AND order_id=${order} AND payment_status NOT IN ('refund_review','duplicate_review')
      AND (payment_id IS NULL OR payment_id=${p.id}) RETURNING session_id
    ) UPDATE compass_research_ledger SET grant_kind=${grantKind},report_limit=greatest(report_limit,2),updated_at=now()
        WHERE session_id IN (SELECT session_id FROM confirmed) AND grant_kind NOT IN ('refund_review','duplicate_review') RETURNING session_id`;
    return rows.length?{status:"paid"}:{status:"review"};
  }
  if(outcome.status==="refund_review"||outcome.status==="duplicate_review"){
    // Never erase completed reports. Freeze any unused entitlement until support reconciles the payment.
    await sql`WITH flagged AS (
      UPDATE compass_payment_orders SET payment_status=${outcome.status},payment_id=coalesce(payment_id,${p.id}),amount_refunded=greatest(amount_refunded,${Number(p.amount_refunded||0)}),updated_at=now()
      WHERE mode=${mode} AND session_id=${id} AND order_id=${order} RETURNING session_id
    ) UPDATE compass_research_ledger SET grant_kind=${outcome.status},job_status=CASE WHEN job_status='running' THEN 'failed' ELSE job_status END,lease_until=NULL,updated_at=now() WHERE session_id IN (SELECT session_id FROM flagged)`;
  }
  return {status:outcome.status};
}
async function reconcile(sql,config,row){
  if(!validOrder(row?.order_id))return {status:"unpaid"};
  if(["refund_review","duplicate_review"].includes(row.payment_status))return {status:"review"};
  const result=await razor(config,"orders/"+row.order_id+"/payments");
  const outcome=classify(result.items,row.order_id);
  // A previously confirmed order cannot become available for another charge.
  if(outcome.status==="unpaid"&&row.payment_status==="paid")return {status:"pending"};
  return applyPayment(sql,config,row,outcome);
}
function responseFor(res,outcome,config){
  if(outcome.status==="paid")return json(res,200,{ok:true,paid:true,mode:config.mode});
  if(["refund_review","duplicate_review","review"].includes(outcome.status))return json(res,200,{ok:true,paid:false,pending:true,mode:config.mode,message:"This payment needs review. Please contact enquire@theevolvefoundation.com; do not pay again. Your saved reports remain available."});
  if(outcome.status==="pending")return json(res,202,{ok:true,paid:false,pending:true,mode:config.mode,message:"Payment is not yet confirmed. Please check payment status before trying again."});
  return null;
}
async function webhook(req,res,config){
  if(!config?.webhookSecret)return json(res,503,{ok:false});
  let raw,event;
  try{raw=await readRaw(req);if(!webhookOk(config.webhookSecret,raw,req.headers["x-razorpay-signature"]))return json(res,400,{ok:false});event=JSON.parse(raw.toString("utf8"));}
  catch{return json(res,400,{ok:false});}
  if(!["order.paid","payment.captured","refund.processed","refund.created","refund.failed"].includes(event.event))return json(res,200,{ok:true});
  const eventId=String(req.headers["x-razorpay-event-id"]||"");
  if(!/^[A-Za-z0-9_-]{1,150}$/.test(eventId))return json(res,400,{ok:false});
  try{
    const sql=getSql();await ensure(sql,config.mode);
    if((await sql`SELECT 1 FROM compass_payment_events WHERE mode=${config.mode} AND event_id=${eventId}`).length)return json(res,200,{ok:true});
    let order=event.payload?.order?.entity?.id||event.payload?.payment?.entity?.order_id;
    const paymentId=event.payload?.refund?.entity?.payment_id||event.payload?.payment?.entity?.id;
    if(!validOrder(order)&&validPayment(paymentId)){const p=await razor(config,"payments/"+paymentId);order=p.order_id;}
    if(!validOrder(order))return json(res,200,{ok:true});
    const row=(await sql`SELECT * FROM compass_payment_orders WHERE mode=${config.mode} AND order_id=${order}`)[0];
    if(row){
      // Fetch current provider state instead of trusting stale or out-of-order events.
      const result=await reconcile(sql,config,row);
      if(result.status==="pending"||result.status==="unpaid")return json(res,503,{ok:false});
    }
    await sql`INSERT INTO compass_payment_events(mode,event_id) VALUES(${config.mode},${eventId}) ON CONFLICT DO NOTHING`;
    return json(res,200,{ok:true});
  }catch(e){console.error("Compass webhook reconciliation failed",e.name);return json(res,503,{ok:false});}
}
async function handler(req,res){
  const active=paymentConfig(),config=providerConfig();
  if(req.method==="GET")return json(res,200,{ok:true,mode:active?.mode||"closed"});
  if(req.method!=="POST")return json(res,405,{ok:false,message:"Method not allowed."});
  if(req.query?.webhook==="1"||req.headers["x-razorpay-signature"])return webhook(req,res,config);
  if(!config)return json(res,503,{ok:false,message:"Compass checkout is not open on this deployment."});
  if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid payment request."});
  try{
    const sql=getSql(),account=await authenticate(sql,req);
    if(!account)return json(res,401,{ok:false,message:"Verify your email before checkout."});
    const id=String(account.id),body=await parseBody(req);
    if(body.assessmentId!==id)return json(res,409,{ok:false,code:"ASSESSMENT_CHANGED",message:"Your Compass account changed. Sign in again before checkout."});
    if(body.action==="create"&&!active)return json(res,503,{ok:false,message:"New Compass purchases are paused. You can still check an existing payment."});
    if(!["create","verify","recover"].includes(body.action))return json(res,400,{ok:false,message:"Invalid payment action."});
    if(!await rateLimit(sql,req,"payment",id,40,180))return json(res,429,{ok:false,message:"Please wait before checking payment again."});
    const entitlement=await ledger(sql,account);
    await ensure(sql,config.mode);
    let row=(await sql`SELECT * FROM compass_payment_orders WHERE mode=${config.mode} AND session_id=${id}`)[0];
    if(["refund_review","duplicate_review"].includes(entitlement.grant_kind))return responseFor(res,{status:"review"},config);
    if(paidAccess(entitlement)&&!row?.order_id)return json(res,200,{ok:true,paid:true,mode:config.mode});
    if(body.action==="verify"){
      if(!row||body.razorpay_order_id!==row.order_id||!signatureOk(config.secret,row.order_id,body.razorpay_payment_id,body.razorpay_signature))return json(res,400,{ok:false,message:"Payment verification failed. Use Check payment status."});
      const payment=await razor(config,"payments/"+body.razorpay_payment_id);
      if(!correctPayment(payment,row.order_id))return json(res,400,{ok:false,message:"Payment details did not match your order."});
      const outcome=await reconcile(sql,config,row);
      if(outcome.status!=="unpaid")return responseFor(res,outcome,config);
      return json(res,202,{ok:true,paid:false,pending:true,message:"Payment is not yet confirmed. Check status shortly."});
    }
    if(row?.order_id){
      const outcome=await reconcile(sql,config,row);
      if(outcome.status!=="unpaid")return responseFor(res,outcome,config);
    }
    if(body.action==="recover")return json(res,200,{ok:true,paid:false,mode:config.mode});
    if(!row?.order_id){
      const lease=randomUUID();
      const acquired=await sql`INSERT INTO compass_payment_orders(mode,session_id,lease_token,lease_until) VALUES(${config.mode},${id},${lease},now()+interval '30 seconds')
        ON CONFLICT(mode,session_id) DO UPDATE SET lease_token=${lease},lease_until=now()+interval '30 seconds'
        WHERE compass_payment_orders.order_id IS NULL AND (compass_payment_orders.lease_until IS NULL OR compass_payment_orders.lease_until<now())
        RETURNING session_id`;
      if(!acquired.length)return json(res,409,{ok:false,message:"Checkout is already being prepared. Please try again shortly."});
      const order=await razor(config,"orders",{amount:AMOUNT,currency:CURRENCY,receipt:"cmp_"+id,partial_payment:false});
      if(!validOrder(order.id)||order.amount!==AMOUNT||order.currency!==CURRENCY)throw Error("Unexpected order response");
      const updated=await sql`UPDATE compass_payment_orders SET order_id=${order.id},lease_until=NULL,lease_token=NULL,updated_at=now()
        WHERE mode=${config.mode} AND session_id=${id} AND lease_token=${lease} AND order_id IS NULL RETURNING order_id`;
      if(!updated.length)throw Error("Checkout lease lost");
      row=updated[0];
    }
    return json(res,200,{ok:true,paid:false,mode:config.mode,key:config.key,orderId:row.order_id,amount:AMOUNT,currency:CURRENCY});
  }catch(e){console.error("Compass payment reconciliation failed",e.name);return json(res,503,{ok:false,message:"Checkout is temporarily unavailable. Your answers are safe. Check payment status before paying again."});}
}
module.exports=handler;
Object.assign(module.exports,{testConfig,paymentConfig,providerConfig,signatureOk,webhookOk,captured,refunded,classify,correctPayment});
