const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const modules={};
function load(name,env={VERCEL_ENV:'preview'}){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync('api/compass/'+name+'.js','utf8'),{module,require:n=>n==='node:crypto'?crypto:n==='./_lib'?{}:n==='./_research'?modules.research:n==='./_owner-report'?require('../api/compass/_owner-report'):require(n),process:{env},Buffer,Date,console});
 return module.exports;
}
modules.research=load('_research');
const p=load('payment');
assert.equal(p.testConfig({VERCEL_ENV:'production',RAZORPAY_KEY_ID:'rzp_test_abc',RAZORPAY_KEY_SECRET:'secret'}),null);
assert.equal(p.testConfig({VERCEL_ENV:'preview',RAZORPAY_KEY_ID:'rzp_live_abc',RAZORPAY_KEY_SECRET:'secret'}),null);
assert.equal(p.testConfig({VERCEL_ENV:'preview',RAZORPAY_KEY_ID:'rzp_test_abc',RAZORPAY_KEY_SECRET:'secret'}).key,'rzp_test_abc');
const sig=crypto.createHmac('sha256','secret').update('order_abc|pay_xyz').digest('hex');
assert.ok(p.signatureOk('secret','order_abc','pay_xyz',sig));
assert.ok(!p.signatureOk('secret','order_wrong','pay_xyz',sig));
assert.ok(!p.signatureOk('secret','order_abc','pay_xyz','nothex'));
const payment={id:'pay_xyz',order_id:'order_abc',amount:99900,currency:'INR',status:'captured',captured:true,amount_refunded:0};
assert.ok(p.captured(payment,'order_abc'));
for(const change of [{amount:1},{currency:'USD'},{status:'authorized'},{captured:false},{order_id:'order_wrong'},{amount_refunded:1}])assert.ok(!p.captured({...payment,...change},'order_abc'));
const row={grant_kind:'preview',reports:[],report_limit:2};
assert.equal(modules.research.state(row).remaining,0);
assert.equal(modules.research.state({...row,grant_kind:'test_purchase'}).remaining,2);
assert.equal(modules.research.state({...row,grant_kind:'test_purchase',reports:[{}]}).remaining,1);
assert.equal(modules.research.state({...row,grant_kind:'test_purchase',expires_at:'2000-01-01'}).remaining,0);
assert.equal(load('_research',{VERCEL_ENV:'production'}).state({...row,grant_kind:'test_purchase'}).remaining,0);
console.log('PASS: mode isolation, signature, amount/currency/order/capture/refund checks, report allowance and expiry');
