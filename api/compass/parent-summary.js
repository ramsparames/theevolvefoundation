const {authenticate,sameOrigin,rateLimit}=require("./_auth");

const {
  json,
  parseBody,
  normalizeEmail,
  getSql
}=require("./_lib");

const {createHmac,timingSafeEqual}=require("node:crypto");
const {ledger,state}=require("./_research");

function plainReport(value){
  return String(value||"").replace(/https?:\/\/[^\s]+|[^ \n]+/g,word=>/^https?:\/\//i.test(word)?word:word.replace(/\*{1,3}|_{2,3}|`/g,""))
    .split(/(https?:\/\/[^\s]+)/gi).map(segment=>{
      if(/^https?:\/\/\S+$/i.test(segment))return segment;
      return segment.replace(/(\d)\s*[\u2013\u2014\u2015]\s*(?=\d)/g,"$1 to ")
        .replace(/[ \t]*[\u2013\u2014\u2015][ \t]*/g,", ")
        .replace(/([.!?:;,])\s*,\s*/g,"$1 ");
    }).join("").replace(/^[ \t]*#{1,6}\s+/gm,"").trim();
}
function personaliseParentLanguage(value,name){
  if(!name)return value;
  const possessive=name+"’s";
  return String(value||"")
    .replace(/(^|[.!?]\s+|\n\s*)Their (?=(?:mathematics|academic|school|biology|computer science|physics|chemistry|results|grades|marks|interests|strengths|experience|experiences|project|projects|performance|stated wish|interest|ability|curiosity|preferences)\b)/g,(_,prefix)=>prefix+possessive+" ")
    .replace(/(^|[.!?]\s+|\n\s*)They (have|are|enjoy|want|need|show|prefer|like|hope|plan|bring|demonstrate|appear|seem|can|could|should|would|may|might|will|also enjoy|also have)\b/g,(_,prefix,verb)=>prefix+name+" "+({have:"has",are:"is",enjoy:"enjoys",want:"wants",need:"needs",show:"shows",prefer:"prefers",like:"likes",hope:"hopes",plan:"plans",bring:"brings",demonstrate:"demonstrates",appear:"appears",seem:"seems","also enjoy":"also enjoys","also have":"also has"}[verb]||verb))
    .replace(/\band they have (gone beyond classroom work|built|completed|developed|shown|demonstrated|worked on|participated|already)\b/g,(_,tail)=>"and "+name+" has "+tail)
    .replace(/\bthey (would|could|should|may|might|can) (enjoy|benefit|prefer|find|explore|consider|plan actively|need|choose)\b/g,(_,modal,verb)=>name+" "+modal+" "+verb)
    .replace(/\b([Hh]elp|[Ee]ncourage|[Ss]upport) them (check|explore|understand|compare|prepare|apply|speak|visit|verify|decide|identify|research|build|develop|find|learn)\b/g,(_,verb,action)=>verb+" "+name+" "+action);
}
function personaliseCollegePathway(text,name){
  if(!name)return text;
  const possessive=name+"’s";
  return String(text||"").split(/(https?:\/\/[^\s]+)/gi).map(segment=>{
    if(/^https?:\/\//i.test(segment))return segment;
    return segment
      .replace(/\byour family[’']s budget\b/gi,"the family’s budget")
      .replace(/\byourself\b/gi,()=>name)
      .replace(/\byou[’']re\b/gi,()=>name+" is")
      .replace(/\byou[’']ve\b/gi,()=>name+" has")
      .replace(/\byou[’']ll\b/gi,()=>name+" will")
      .replace(/\byou[’']d\b/gi,()=>name+" would")
      .replace(/\byou (are|have|need|want|prefer|meet|qualify|receive|secure|choose|apply|plan|know|enjoy|do)\b/gi,(_,verb)=>name+" "+({are:"is",have:"has",need:"needs",want:"wants",prefer:"prefers",meet:"meets",qualify:"qualifies",receive:"receives",secure:"secures",choose:"chooses",apply:"applies",plan:"plans",know:"knows",enjoy:"enjoys",do:"does"}[verb.toLowerCase()]))
      .replace(/\byour\b/gi,()=>possessive)
      .replace(/\byou\b/gi,()=>name);
  }).join("");
}
function escapeHtml(value){
  return String(value||"")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#39;");
}

function cleanList(values,max=3){
  return Array.isArray(values)
    ? values
        .map(value=>String(value||"").trim())
        .filter(Boolean)
        .slice(0,max)
    : [];
}

module.exports=async(req,res)=>{

  if(req.method!=="POST"){
    return json(
      res,
      405,
      {
        ok:false,
        message:"Method not allowed."
      }
    );
  }

  try{

    const body=
      await parseBody(req);

    const parentEmail=
      normalizeEmail(
        body.parentEmail
      );

    if(!sameOrigin(req))return json(res,403,{ok:false,message:"Invalid request."});
    const sql=getSql(),account=await authenticate(sql,req);
    if(!account)return json(res,401,{ok:false,message:"Sign in before sharing your Compass report."});
    const id=account.id,rows=[account];
    if(!await rateLimit(sql,req,"parent-report",String(id),6,30))return json(res,429,{ok:false,message:"Too many sharing requests. Please try later."});
    const parentSummary=body.parentSummary;
    const sources=body.sources;
    const researchedAt=body.researchedAt;
    const receipt=body.receipt;
    if(!process.env.OPENAI_API_KEY || typeof parentSummary!=="string" || !parentSummary.trim() || parentSummary.length>10000 || !Array.isArray(sources) || !sources.length || typeof researchedAt!=="string" || typeof receipt!=="string" || !/^[a-f0-9]{64}$/.test(receipt)){
      return json(res,409,{ok:false,message:"Prepare your Compass recommendation before sharing it."});
    }
    const version=body.receiptVersion===2?2:1;
    const suppliedCollege=typeof body.collegeRecommendation==="string"?body.collegeRecommendation:"";
    if(suppliedCollege.length>16000)return json(res,400,{ok:false,message:"College recommendation is too long."});
    const signedFields=[id,researchedAt,parentSummary,sources];
    if(version===2)signedFields.push(suppliedCollege);
    const expected=createHmac("sha256",process.env.OPENAI_API_KEY).update(JSON.stringify(signedFields)).digest("hex");
    if(!timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(receipt,"hex"))){
      return json(res,409,{ok:false,message:"Please prepare a fresh Compass recommendation before sharing it."});
    }
    let collegeRecommendation=suppliedCollege;
    if(version===1){
      const history=state(await ledger(sql,rows[0]));
      const stored=history.reports.find(report=>report.receipt===receipt);
      if(!stored||stored.receipt!==receipt||stored.parentSummary!==parentSummary||typeof stored.sections?.["COURSES AND COLLEGES"]!=="string"){
        return json(res,409,{ok:false,message:"Save your Compass report to your account before sharing the college recommendation."});
      }
      collegeRecommendation=stored.sections["COURSES AND COLLEGES"];
    }
    const studentName=(String(body.reportStudentName||"").trim().split(/\s+/)[0]||"").replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,60);
    const studentEmail=normalizeEmail(rows[0].email);
    const course="";
    const colleges=[];
    const note=String(body.note||"").trim().slice(0,1000);
    const firstName=(studentName.trim().split(/\s+/)[0]||"").replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,60);
    let personalSummary=plainReport(parentSummary);
    const originalName=(String(body.originalReportName||"").trim().split(/\s+/)[0]||"").replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,60);
    if(originalName&&originalName!==firstName){
      const escaped=originalName.replace(/[.*+?^$()|[\]\\{}]/g,"\\$&");
      personalSummary=personalSummary.replace(new RegExp("(^|[^\\p{L}\\p{M}])"+escaped+"(?=$|[^\\p{L}\\p{M}])","gu"),(_,prefix)=>prefix+(firstName||"your child"));
    }
    if(firstName)personalSummary=personalSummary.replace(/\bthe student[’']s\b/gi,()=>firstName+"’s").replace(/\bthe student\b/gi,()=>firstName);
    personalSummary=personaliseParentLanguage(personalSummary,firstName);
    let collegeText=plainReport(collegeRecommendation);
    if(originalName&&originalName!==firstName){
      const escaped=originalName.replace(/[.*+?^$()|[\]\\{}]/g,"\\$&");
      collegeText=collegeText.replace(new RegExp("(^|[^\\p{L}\\p{M}])"+escaped+"(?=$|[^\\p{L}\\p{M}])","gu"),(_,prefix)=>prefix+(firstName||"your child"));
    }
    collegeText=personaliseCollegePathway(collegeText,firstName);
    const pathwayHtml=collegeText?'<div style="margin:24px 0;padding:18px 20px;background:#e4eee7;border:1px solid #dfe4e0"><h2 style="font-size:19px;margin:0 0 12px">Recommended college pathway</h2><p style="margin:0;line-height:1.7">'+escapeHtml(collegeText).replace(/\n/g,"<br>")+'</p></div>':"";
    const summaryText=personalSummary+"\n\nRecommended college pathway\n"+collegeText+"\n\nResearch sources ("+researchedAt.slice(0,10)+"):\n"+sources.map((source,i)=>"["+(i+1)+"] "+plainReport(source.title)+": "+source.url).join("\n")+(note?"\n\nPersonal note:\n"+plainReport(note):"");
    if(
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        parentEmail
      )
    ){
      return json(
        res,
        400,
        {
          ok:false,
          message:"Please enter a valid parent email address."
        }
      );
    }

    if(!summaryText){
      return json(
        res,
        400,
        {
          ok:false,
          message:"The Compass snapshot is empty."
        }
      );
    }

    if(
      studentEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        studentEmail
      )
    ){
      return json(
        res,
        400,
        {
          ok:false,
          message:"The student email address is not valid."
        }
      );
    }

    const origin=
      process.env.APP_ORIGIN ||
      `https://${req.headers.host}`;

    const greeting=
      studentName
        ? `A personalised recommendation for ${escapeHtml(studentName)}`
        : "A Compass decision report";

    const collegeHtml=
      colleges.length
        ? `
          <div style="margin:20px 0 0">
            <div style="font-size:11px;letter-spacing:.12em;color:#7a847f;font-weight:600">COLLEGES BEING CONSIDERED</div>
            <div style="margin-top:8px">
              ${colleges.map((college,index)=>`
                <span style="display:inline-block;margin:0 6px 6px 0;padding:7px 10px;background:#eef1ed;border:1px solid #dfe4e0;color:#17201d;font-size:13px">
                  ${index+1}. ${escapeHtml(college)}
                </span>
              `).join("")}
            </div>
          </div>
        `
        : "";

    const courseHtml=
      course
        ? `
          <div style="margin-top:20px">
            <div style="font-size:11px;letter-spacing:.12em;color:#7a847f;font-weight:600">COURSE OR DIRECTION</div>
            <div style="margin-top:5px;font-family:Georgia,serif;font-size:22px;color:#17201d">${escapeHtml(course)}</div>
          </div>
        `
        : "";

    const paragraphs=personalSummary.split(/\n\s*\n/).filter(Boolean);
    let pathwayInserted=false;
    const summaryHtml=paragraphs.map(piece=>{
      const lines=piece.trim().split("\n");
      let heading="";
      if(/^how (?:you|parents) can support/i.test(lines[0])){pathwayInserted=true;heading=pathwayHtml+'<h2 style="font-size:19px;margin:24px 0 12px">'+escapeHtml(studentName?"How you can support "+studentName:"How you can support the next step")+'</h2>';lines.shift();}
      return heading+(lines.join("\n").trim()?'<p style="margin:0 0 18px;line-height:1.7">'+escapeHtml(lines.join("\n")).replace(/\n/g,"<br>")+'</p>':"");
    }).join("")+(pathwayInserted?"":pathwayHtml)+(note?'<h2 style="font-size:18px">Personal note</h2><p>'+escapeHtml(plainReport(note))+'</p>':"");
    const researchHtml='<div style="border-top:1px solid #dfe4e0;margin-top:24px;padding-top:16px;font-size:12px;color:#66716c"><strong>Research sources ('+escapeHtml(researchedAt.slice(0,10))+')</strong><ol>'+sources.filter(source=>/^https?:\/\//i.test(source.url)).map(source=>'<li><a href="'+escapeHtml(source.url)+'">'+escapeHtml(plainReport(source.title))+'</a></li>').join("")+'</ol></div>';

    const html=`
      <div style="margin:0;background:#f8f8f4;padding:32px 16px;font-family:Arial,sans-serif;color:#17201d">
        <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #dfe4e0">
          <div style="padding:28px 32px;border-bottom:1px solid #dfe4e0;background:#f7f1e7">
            <div style="font-size:11px;letter-spacing:.14em;color:#66716c">THE EVOLVE FOUNDATION · COMPASS</div>
            <h1 style="margin:12px 0 0;font-family:Georgia,serif;font-size:34px;line-height:1.15;font-weight:500;color:#17201d">${studentName?escapeHtml(studentName)+"’s Compass Decision Report":"Compass Decision Report"}</h1>
            <p style="margin:8px 0 0;color:#66716c;font-size:15px;line-height:1.5">${greeting}</p>
          </div>

          <div style="padding:28px 32px">
            ${courseHtml}
            ${collegeHtml}

            <div style="margin-top:28px;padding-top:24px;border-top:1px solid #dfe4e0">
              <div style="font-size:11px;letter-spacing:.12em;color:#7a847f;font-weight:600">DECISION REPORT</div>
              <div style="margin-top:12px;color:#4f5b55;font-size:15px;line-height:1.7">${summaryHtml}</div>
            </div>

            <div style="margin-top:28px;padding:18px 20px;background:#e4eee7;border:1px solid #dfe4e0">
              <div style="font-size:11px;letter-spacing:.12em;color:#66716c;font-weight:600">HOW YOU CAN SUPPORT THE NEXT STEP</div>
              <p style="margin:8px 0 0;color:#4f5b55;font-size:14px;line-height:1.6">Talk through the recommendation together, help verify the course and college details, and support the next steps without putting pressure on the decision.</p>
            </div>

            ${researchHtml}
            <p style="margin:24px 0 0;color:#7a847f;font-size:12px;line-height:1.6">
              Prepared using student evidence and AI-assisted analysis and research. This is educational guidance, not a guarantee. Verify admission details and costs with institutions.
            </p>
          </div>

          <div style="padding:18px 32px;border-top:1px solid #dfe4e0;color:#8a938e;font-size:11px;line-height:1.5">
            The Evolve Foundation · Compass
            · <a href="${escapeHtml(origin)}" style="color:#66716c">Open Compass</a>
          </div>
        </div>
      </div>
    `;

    if(!process.env.RESEND_API_KEY){
      return json(
        res,
        500,
        {
          ok:false,
          message:"Email delivery is not configured yet."
        }
      );
    }

    const payload={
      from:
        process.env.MAIL_FROM ||
        "The Evolve Foundation <enquire@theevolvefoundation.com>",
      to:[parentEmail],
      subject:
        studentName
          ? `${studentName}'s Compass decision report`
          : "A Compass snapshot",
      html
    };

    if(studentEmail){
      payload.reply_to=[studentEmail];
    }

    const response=
      await fetch(
        "https://api.resend.com/emails",
        {
          method:"POST",
          headers:{
            "Authorization":
              `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type":
              "application/json"
          },
          body:JSON.stringify(payload)
        }
      );

    if(!response.ok){
      return json(
        res,
        502,
        {
          ok:false,
          message:"We could not send the Compass snapshot. Please try again."
        }
      );
    }

    return json(
      res,
      200,
      {
        ok:true
      }
    );

  }
  catch(error){

    console.error(error);

    return json(
      res,
      500,
      {
        ok:false,
        message:
          error.message||
          "Unable to send Compass snapshot."
      }
    );

  }

};
