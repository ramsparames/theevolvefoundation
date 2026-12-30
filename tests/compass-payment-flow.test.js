const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const env={VERCEL_ENV:'preview',RAZORPAY_KEY_ID:'rzp_test_x',RAZORPAY_KEY_SECRET:'checkout-secret',RAZORPAY_WEBHOOK_SECRET:'webhook-secret'};
const account={id:'12345678-1234-1234-1234-123456789abc',name:'Mock',email:'mock@example.test'};
let row=null,grantKind='preview',reports=[{reportId:'original'}],events=new Set(),items=[],ordersCreated=0,authorized=true;
const sql=async(strings,...v)=>{
 const q=strings.join('?');
 if(q.includes('CREATE TABLE')||q.includes('SELECT \'test\',session_id'))return [];
 if(q.includes('SELECT 1 FROM compass_payment_events'))return events.has(v[1])?[{}]:[];
 if(q.includes('INSERT INTO compass_payment_events')){events.add(v[1]);return [];}
 if(q.includes('SELECT * FROM compass_payment_orders'))return row?[{...row}]:[];
 if(q.includes('INSERT INTO compass_payment_orders(mode,session_id,lease_token')){if(row?.order_id)return [];row={mode:v[0],session_id:v[1],lease_token:v[2],payment_status:'created'};return [row];}
 if(q.includes('UPDATE compass_payment_orders SET order_id=')){row.order_id=v[0];return [{order_id:row.order_id}];}
 if(q.includes('WITH confirmed AS')){assert.ok(v.includes('test_purchase'));if(['refund_review','duplicate_review'].includes(row.payment_status))return [];row.payment_id=v[0];row.payment_status='paid';grantKind='test_purchase';return [{session_id:row.session_id}];}
 if(q.includes('WITH flagged AS')){row.payment_status=v[0];grantKind=v[0];return [{session_id:row.session_id}];}
 throw Error('Unexpected SQL '+q);
};
const fetch=async(url,req)=>{
 assert.match(req.headers.Authorization,/^Basic /);
 if(url.endsWith('/orders')){ordersCreated++;const body=JSON.parse(req.body);assert.equal(body.amount,99900);assert.equal(body.currency,'INR');assert.equal(body.partial_payment,false);return {ok:true,json:async()=>({id:'order_mock',amount:99900,currency:'INR'})};}
 if(url.endsWith('/orders/order_mock/payments'))return {ok:true,json:async()=>({items})};
 if(url.endsWith('/payments/pay_mock'))return {ok:true,json:async()=>items[0]};
 throw Error('Unexpected provider route '+url);
};
const moduleMock={exports:{}};
vm.runInNewContext(fs.readFileSync('api/compass/payment.js','utf8'),{module:moduleMock,require:n=>n==='node:crypto'?crypto:n==='./_lib'?{getSql:()=>sql,json:(res,status,body)=>{assert.equal(res.status,undefined,"Response already sent");Object.assign(res,{status,body});},parseBody:async req=>req.body,readRaw:async req=>req.raw}:n==='./_research'?{ledger:async()=>({grant_kind:grantKind,reports}),paidAccess:x=>x.grant_kind==='test_purchase'}:n==='./_auth'?{authenticate:async()=>authorized?account:null,sameOrigin:()=>true,rateLimit:async()=>true}:require(n),Buffer,Date,console,AbortSignal,fetch,process:{env}});
const handler=moduleMock.exports;
async function post(body){const response={};await handler({method:'POST',headers:{},body:{assessmentId:account.id,...body}},response);return response;}
async function event(id,event='payment.captured',valid=true){
 const raw=Buffer.from(JSON.stringify({event,payload:{payment:{entity:{id:'pay_mock',order_id:'order_mock'}}}}));
 const sig=crypto.createHmac('sha256',valid?'webhook-secret':'incorrect').update(raw).digest('hex');
 const response={};await handler({method:'POST',query:{webhook:'1'},headers:{'x-razorpay-event-id':id,'x-razorpay-signature':sig},raw},response);return response;
}
(async()=>{
 authorized=false;assert.equal((await post({action:'create'})).status,401);authorized=true;
 assert.equal((await post({action:'create',assessmentId:'another-student'})).status,409);assert.equal(ordersCreated,0);
 let r=await post({action:'create'});assert.equal(r.body.orderId,'order_mock');assert.equal(ordersCreated,1);
 r=await post({action:'create'});assert.equal(r.body.orderId,'order_mock');assert.equal(ordersCreated,1);
 const payment={id:'pay_mock',order_id:'order_mock',amount:99900,currency:'INR',status:'authorized',captured:false,amount_refunded:0};
 items=[payment];r=await post({action:'recover'});assert.equal(r.body.pending,true);
 assert.equal((await event('evt_bad','payment.captured',false)).status,400);assert.equal(grantKind,'preview');
 assert.equal((await post({action:'verify',razorpay_order_id:'order_other',razorpay_payment_id:'pay_mock',razorpay_signature:'invalid'})).status,400);
 const callback={action:'verify',razorpay_order_id:'order_mock',razorpay_payment_id:'pay_mock',razorpay_signature:crypto.createHmac('sha256','checkout-secret').update('order_mock|pay_mock').digest('hex')};
 r=await post(callback);assert.equal(r.status,202);assert.equal(r.body.pending,true);
 items=[{...payment,status:'captured',captured:true}];
 // Simulate the customer closing checkout; no client callback. Signed webhook restores access.
 assert.equal((await event('evt_capture')).status,200);assert.equal(grantKind,'test_purchase');assert.equal(row.payment_status,'paid');
 assert.equal((await event('evt_capture')).status,200);assert.equal(events.size,1);
 r=await post({action:'recover'});assert.equal(r.body.paid,true);
 r=await post(callback);assert.equal(r.status,200);assert.equal(r.body.paid,true);
 assert.equal(ordersCreated,1);
 items=[{...items[0],status:'refunded',amount_refunded:99900}];
 assert.equal((await event('evt_refund','refund.processed')).status,200);
 assert.equal(row.payment_status,'refund_review');assert.equal(grantKind,'refund_review');assert.equal(reports.length,1);
 items=[{...payment,status:'captured',captured:true}];
 assert.equal((await event('evt_late')).status,200);assert.equal(grantKind,'refund_review');
 r=await post({action:'create'});assert.equal(r.body.pending,true);assert.equal(ordersCreated,1);
 console.log('PASS: mocked full checkout, order reuse, pending capture, unauthorized access, invalid callback/signature, webhook recovery, replay and refund freeze');
})().catch(e=>{console.error(e);process.exitCode=1});
