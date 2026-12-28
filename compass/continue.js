const params=new URLSearchParams(location.search);
const token=params.get("token");
const title=document.getElementById("title");
const message=document.getElementById("message");
const link=document.getElementById("continue");

(async()=>{

  if(!token){

    title.textContent="This link is incomplete.";

    message.textContent=
      "Please use the latest Compass link we sent you.";

    return;

  }

  try{

    const r=await fetch(
      "../api/compass/verify?token="+encodeURIComponent(token),
      {credentials:"include"}
    );

    const data=await r.json();

    if(!r.ok||!data.ok){

      throw new Error(
        data.message||
        "This link is no longer valid."
      );

    }

    const restored={
      ...(data.answers||{})
    };

    // Email verification is not a purchase. Restore paid preview progress only
    // when the saved account explicitly has that flag.
    if(restored.__paid!==true&&restored.__studentName&&restored.__compass_view==="payment"){
      restored.__paid=false;
      restored.__compass_view="payment";
    }
    const restoredIndex=
      Number(restored.__compass_index||0);

    delete restored.__compass_index;

    ["evolveCompassSlice1","evolveCompassSlice1Index","evolveCompassView","evolveCompassPaid","evolveCompassStep2","evolveCompassStep3","evolveCompassStep4","evolveCompassStep5"].forEach(key=>localStorage.removeItem(key));

    localStorage.setItem(
      "evolveCompassSlice1",
      JSON.stringify(restored)
    );

    localStorage.setItem(
      "evolveCompassSlice1Index",
      String(Math.max(0,restoredIndex))
    );

    title.textContent="Your Compass is ready.";

    message.textContent=
      "Opening your Compass…";

    window.location.replace(
      restored.__compass_view==="payment"&&restored.__paid!==true?"app.html?resume=1&checkout=1":"app.html?resume=1"
    );

  }
  catch(err){

    title.textContent=
      "We could not continue your Compass.";

    message.textContent=
      err.message||
      "Please request a new link from the Compass start page.";

  }

})();