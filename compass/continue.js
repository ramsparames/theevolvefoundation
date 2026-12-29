const fragment=new URLSearchParams(location.hash.slice(1));
const token=fragment.get("token")||new URLSearchParams(location.search).get("token");
history.replaceState(null,"",location.pathname);
const title=document.getElementById("title"),message=document.getElementById("message"),button=document.getElementById("continue");
if(!token){title.textContent="This link is incomplete.";message.textContent="Please request a new Compass link.";button.hidden=true;}
button.addEventListener("click",async()=>{
  if(!token)return;
  button.disabled=true;message.textContent="Verifying your email…";
  try{
    const r=await fetch("../api/compass/verify",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({token})});
    const data=await r.json();
    if(!r.ok||!data.ok)throw Error(data.message||"This link is no longer valid.");
    const restored={...(data.answers||{})};
    const index=Number(restored.__compass_index||0);
    delete restored.__compass_index;
    ["evolveCompassSlice1","evolveCompassSlice1Index","evolveCompassView","evolveCompassPaid","evolveCompassStep2","evolveCompassStep3","evolveCompassStep4","evolveCompassStep5"].forEach(key=>localStorage.removeItem(key));
    localStorage.setItem("evolveCompassSlice1",JSON.stringify(restored));
    localStorage.setItem("evolveCompassSlice1Index",String(Math.max(0,Math.min(index,4))));
    title.textContent="Opening your Compass…";message.textContent="Checking your saved progress.";button.hidden=true;
    location.replace("app.html?resume=1&verified=1");
  }catch(err){title.textContent="We could not continue your Compass.";message.textContent=err.message||"Please request a new link.";button.disabled=false;}
});
