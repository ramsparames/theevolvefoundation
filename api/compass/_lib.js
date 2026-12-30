const crypto = require("node:crypto");
const { neon } = require("@neondatabase/serverless");

function databaseUrl(env=process.env){
  // Production must never silently inherit the preview or marketing database.
  if(env.VERCEL_ENV==="production"){
    if(env.COMPASS_PRODUCTION_DATA_VERIFIED!=="true"||!env.COMPASS_DATABASE_URL)throw Error("Compass production database is not approved.");
    if(env.DATABASE_URL&&env.COMPASS_DATABASE_URL===env.DATABASE_URL)throw Error("Compass requires a dedicated production database.");
    return env.COMPASS_DATABASE_URL;
  }
  const url=env.COMPASS_DATABASE_URL||env.DATABASE_URL;
  if(!url)throw Error("Compass database is not configured.");
  return url;
}
function getSql(){return neon(databaseUrl());}
function json(res,status,body){
  res.statusCode=status;
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.end(JSON.stringify(body));
}
function readRaw(req){
  return new Promise((resolve,reject)=>{
    const chunks=[];let size=0,failed=false;
    req.on("data",chunk=>{if(failed)return;const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=bytes.length;if(size>500000){failed=true;reject(new Error("Request too large."));return;}chunks.push(bytes);});
    req.on("end",()=>{if(!failed)resolve(Buffer.concat(chunks));});
    req.on("error",reject);
  });
}
async function parseBody(req){return JSON.parse((await readRaw(req)).toString("utf8")||"{}");}
function normalizeEmail(email){
  return String(email||"").trim().toLowerCase();
}
function token(){
  return crypto.randomBytes(32).toString("base64url");
}
function hash(value){return crypto.createHash("sha256").update(value).digest("hex");}
function cookie(name,value,maxAge){
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
module.exports={databaseUrl,getSql,json,parseBody,readRaw,normalizeEmail,token,hash,cookie};