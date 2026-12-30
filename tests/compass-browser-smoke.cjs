// Optional real Chromium smoke test. The server and all provider calls are local
// synthetic fixtures; no real accounts, AI, email, or Razorpay payments.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
const headings=["RECOMMENDED DIRECTION","WHY THIS FITS YOU","ALTERNATIVE PATHWAY","COURSES AND COLLEGES","YOUR ACTION PLAN","BEFORE YOU COMMIT","PARENT SUMMARY"];
const assessmentId='a1234567-1234-1234-1234-123456789abc';
const account={assessmentId,name:'Asha',email:'asha@example.test',status:'in_progress',data:{__studentName:'Asha',__assessmentId:assessmentId,__compass_view:'step5',__paid:true,__step2:{index:0,answers:{}},__step3:{course:'',colleges:[]},__step4:{options:[]},__step5:{reviewed:true}}};
const sections=Object.fromEntries(headings.map(h=>[h,h==='RECOMMENDED DIRECTION'?'Design and research\nExplore a direction through a small practical project.':h==='PARENT SUMMARY'?'Based on Asha’s interests, Compass recommends design and research.\n\nHow you can support Asha\nDiscuss course requirements and affordability.':'Synthetic educational guidance for '+h.toLowerCase()+'.']));
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
 const filename=path.resolve(root,'.'+pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',MIME[path.extname(filename)]||'application/octet-stream');res.end(fs.readFileSync(filename));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
  for(const width of [390,360,1280]){
   const context=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,deviceScaleFactor:1});
   const page=await context.newPage(),errors=[],shares=[];
   page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
   let current=structuredClone(account),report;
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base){return route.abort();}
    if(!url.pathname.startsWith('/api/compass/'))return route.continue();
    const action=url.pathname.split('/').pop();
    const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    if(action==='verify')return json({ok:true,answers:current.data,name:current.name,email:current.email});
    if(action==='session')return json({ok:true,session:current});
    if(action==='recommend'){
     if(!report){
      // The browser has hydrated the server draft before it requests the ledger.
      const evidence=await page.evaluate(()=>compassResearchEvidence());
      report={reportId:'report-a',firstName:'Asha',researchedAt:'2026-12-29T00:00:00Z',fingerprint:JSON.stringify(evidence),sections,parentSummary:sections['PARENT SUMMARY'],receipt:'mock',sources:[{title:'Official course information',url:'https://example.test/course'}],assessment:current.data};
     }
     return json({ok:true,assessmentId,studentName:'Asha',hasDraft:true,reports:[report],remaining:1,jobStatus:'completed'});
    }
    if(action==='parent-summary'){shares.push(route.request().postDataJSON());return json({ok:true})}
    if(action==='save'||action==='sign-out')return json({ok:true});
    if(action==='payment')return json({ok:true,mode:'test'});
    throw Error('Unexpected mocked API: '+action);
   });
   await page.goto(base+'/compass/continue.html#token='+('x'.repeat(43)));
   await page.locator('#continue').click();
   await page.locator('#step5View.active').waitFor({timeout:12000});
   assert.match(await page.locator('#step5Heading').innerText(),/Asha, your Compass decision report/);
   assert.equal(await page.locator('#welcomeView').isVisible(),false);
   assert.equal(await page.locator('#compassGenerateBtn').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+width);
   if(width<500)await page.getByRole('button',{name:'My Compass menu'}).click();
   await page.getByRole('button',{name:'Parent summary',exact:true}).click();
   await page.locator('#parentEmailInput').fill('parent@example.test');
   await page.locator('#sendParentSummaryBtn').click();
   await page.waitForFunction(()=>document.getElementById('parentSummaryStatus').textContent.includes('Sent to'),{},{timeout:5000});
   assert.equal(shares[0].assessmentId,assessmentId);assert.equal(shares[0].reportId,'report-a');assert.ok(!('parentSummary' in shares[0]));
   if(width<500)await page.getByRole('button',{name:'My Compass menu'}).click();
   await page.getByRole('button',{name:'Revisit Compass',exact:true}).click();
   await page.getByRole('button',{name:'Start a fresh reassessment',exact:true}).click();
   await page.locator('#questionView.active').waitFor();
   assert.equal(await page.evaluate(()=>state.answers.__assessmentId),assessmentId);
   assert.equal(await page.evaluate(()=>step5State.reassessmentBaseId),'report-a');
   assert.deepEqual(errors,[]);
   console.log('PASS: Chromium '+width+'px secure handoff, report, mobile navigation, parent share, reassessment and overflow');
   await context.close();
  }
  // Exercise actual checkout UI, with a deterministic Razorpay script double.
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage(),requests=[],errors=[];page.on('pageerror',error=>errors.push(error.message));
  const current=structuredClone(account);current.data.__compass_view='payment';current.data.__paid=false;current.data.__step5={reviewed:false};
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='checkout.razorpay.com')return route.fulfill({contentType:'text/javascript',body:'window.Razorpay=class {constructor(o){this.o=o;} on(){} open(){setTimeout(()=>this.o.handler({razorpay_order_id:"order_mock",razorpay_payment_id:"pay_mock",razorpay_signature:"synthetic"}),50)}};'});
   if(url.origin!==base)return route.abort();
   if(!url.pathname.startsWith('/api/compass/'))return route.continue();
   const action=url.pathname.split('/').pop(),json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
   if(action==='verify')return json({ok:true,answers:current.data});
   if(action==='session')return json({ok:true,session:current});
   if(action==='payment'){
    if(route.request().method()==='GET')return json({ok:true,mode:'test'});
    const body=route.request().postDataJSON();requests.push(body);assert.equal(body.assessmentId,assessmentId);
    if(body.action==='create')return json({ok:true,mode:'test',key:'rzp_test_mock',orderId:'order_mock',amount:99900,currency:'INR'});
    if(body.action==='verify'){current.data.__paid=true;return json({ok:true,paid:true,mode:'test'})}
   }
   if(action==='save')return json({ok:true});
   throw Error('Unexpected mocked API: '+action);
  });
  await page.goto(base+'/compass/continue.html#token='+('x'.repeat(43)));await page.locator('#continue').click();
  await page.locator('#paymentView.active').waitFor();await page.locator('#paymentBtn').click();
  await page.locator('#step2View.active').waitFor({timeout:8000});
  assert.deepEqual(requests.map(r=>r.action),['create','verify']);assert.deepEqual(errors,[]);
  console.log('PASS: Chromium mobile checkout with synthetic Razorpay callback and bound assessment');
  await context.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
