const encoder = new TextEncoder();
const MANIFEST_PATH = "content/manifest.json";
const CONTENT_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,99}$/;
const CLASS_ID = /^[A-Za-z0-9_-]{1,20}$/;
const SUBJECT_ID = /^[a-z0-9-]{2,40}$/;
const SAFE_PATH = /^content\/encrypted\/[A-Za-z0-9._/-]+$/;

function response(request, env, payload, status) {
  const origin = request.headers.get("Origin") || "";
  const headers = new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Vary":"Origin"});
  if (origin === String(env.FRONTEND_ORIGIN || "https://ai-hobbiest.github.io").replace(/\/+$/, "")) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  }
  return new Response(JSON.stringify(payload), {status:status||200,headers});
}
function fail(request,env,status,message){return response(request,env,{ok:false,error:message},status);}
function decodeBase64(value){let text=String(value||"").replace(/-/g,"+").replace(/_/g,"/");text+="=".repeat((4-text.length%4)%4);return Uint8Array.from(atob(text),c=>c.charCodeAt(0));}
async function digestHex(bytes){const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));return Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");}
function githubPath(path){return path.split("/").map(encodeURIComponent).join("/");}
async function fetchPrivateFile(env,path){
  const repo=String(env.CONTENT_SOURCE_REPO||"AI-Hobbiest/ExamGuru-Quest-Site"),ref=String(env.CONTENT_SOURCE_REF||"main");
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!/^[A-Za-z0-9._/-]{1,100}$/.test(ref))throw new Error("Private content source configuration is invalid.");
  if(!env.CONTENT_SOURCE_TOKEN)throw new Error("Private content source is not configured.");
  const url="https://api.github.com/repos/"+repo+"/contents/"+githubPath(path)+"?ref="+encodeURIComponent(ref);
  const result=await fetch(url,{headers:{"Authorization":"Bearer "+env.CONTENT_SOURCE_TOKEN,"Accept":"application/vnd.github.raw+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"ExamGuru-Quest-Content-Service"}});
  if(!result.ok){if(result.status===404)throw new Error("Requested private content file was not found.");if(result.status===401||result.status===403)throw new Error("Private content source authorization failed.");throw new Error("Private content source returned HTTP "+result.status+".");}
  return new Uint8Array(await result.arrayBuffer());
}
async function readManifest(env){
  const bytes=await fetchPrivateFile(env,String(env.CONTENT_MANIFEST_PATH||MANIFEST_PATH));let manifest;
  try{manifest=JSON.parse(new TextDecoder().decode(bytes));}catch(_){throw new Error("Private content manifest is invalid JSON.");}
  if(!manifest||manifest.schemaVersion!==1||!Array.isArray(manifest.contents))throw new Error("Private content manifest has an unsupported schema.");
  return manifest.contents;
}
async function deriveContentKey(env,classId,subjectId){
  if(!env.CONTENT_MASTER_KEY)throw new Error("Content encryption key is not configured.");
  const master=decodeBase64(env.CONTENT_MASTER_KEY);if(master.length!==32)throw new Error("Content master key must decode to exactly 32 bytes.");
  const material=await crypto.subtle.importKey("raw",master,"HKDF",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:encoder.encode("examguru-content-v1"),info:encoder.encode("class:"+classId+":subject:"+subjectId)},material,{name:"AES-GCM",length:256},false,["decrypt"]);
}
function additionalData(item){return encoder.encode(["examguru-content-v1",item.id,item.classId,item.subjectId,item.kind].join("|"));}
async function hasEntitlement(env,who,item){
  if(String(who.class_id||"")!==String(item.classId))return false;
  const now=new Date().toISOString();
  const row=await env.DB.prepare("SELECT 1 AS allowed FROM content_subscriptions WHERE user_id=? AND class_id=? AND status='active' AND starts_at<=? AND (ends_at IS NULL OR ends_at>?) AND (subject_id IS NULL OR subject_id=?) LIMIT 1").bind(who.user_id,item.classId,now,now,item.subjectId).first();
  return !!row;
}
function validManifestItem(item){
  return !!item&&CONTENT_ID.test(String(item.id||""))&&CLASS_ID.test(String(item.classId||""))&&SUBJECT_ID.test(String(item.subjectId||""))&&["question-bank","pyq-pdf","study-resource"].includes(String(item.kind||""))&&SAFE_PATH.test(String(item.path||""))&&!String(item.path).split("/").includes("..")&&/^[A-Za-z0-9_-]{16,32}$/.test(String(item.iv||""))&&/^[a-f0-9]{64}$/i.test(String(item.sha256||""))&&["application/json","application/pdf"].includes(String(item.contentType||""));
}
async function decryptItem(env,item,ciphertext){
  if(await digestHex(ciphertext)!==String(item.sha256).toLowerCase())throw new Error("Encrypted content integrity check failed.");
  const key=await deriveContentKey(env,String(item.classId),String(item.subjectId));
  return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:decodeBase64(item.iv),additionalData:additionalData(item),tagLength:128},key,ciphertext));
}
function binaryHeaders(request,env,item){
  const origin=request.headers.get("Origin")||"";
  const headers=new Headers({"Content-Type":item.contentType,"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'","Content-Disposition":"inline; filename=\""+String(item.id).replace(/[^A-Za-z0-9._-]/g,"_")+(item.contentType==="application/pdf"?".pdf":".json")+"\"","Vary":"Origin"});
  if(origin===String(env.FRONTEND_ORIGIN||"https://ai-hobbiest.github.io").replace(/\/+$/,"")){headers.set("Access-Control-Allow-Origin",origin);headers.set("Access-Control-Allow-Headers","Authorization, Content-Type");headers.set("Access-Control-Expose-Headers","Content-Type, Content-Disposition");}
  return headers;
}
export async function handleContentRequest(request,env,who,isPlatformAdmin){
  const url=new URL(request.url);if(!url.pathname.startsWith("/api/content/"))return null;
  if(request.method!=="GET")return fail(request,env,405,"Method not allowed.");
  if(!env.DB)return fail(request,env,503,"Content authorization database is not configured.");
  const parts=url.pathname.split("/").filter(Boolean);
  if(parts.length===3&&parts[2]==="manifest"){
    try{
      const items=await readManifest(env),visible=[];
      for(const item of items){if(!validManifestItem(item))continue;if(isPlatformAdmin||(who.role==="student"&&await hasEntitlement(env,who,item)))visible.push({id:item.id,classId:item.classId,subjectId:item.subjectId,kind:item.kind,title:String(item.title||item.id),contentType:item.contentType});}
      return response(request,env,{ok:true,contents:visible});
    }catch(error){return fail(request,env,503,error.message||"Unable to load private content.");}
  }
  if(parts.length!==3||!CONTENT_ID.test(parts[2]))return fail(request,env,404,"Content not found.");
  try{
    const items=await readManifest(env),item=items.find(entry=>String(entry.id)===parts[2]);
    if(!validManifestItem(item))return fail(request,env,404,"Content not found.");
    if(!isPlatformAdmin){if(who.role!=="student")return fail(request,env,403,"Student subscription required.");if(!await hasEntitlement(env,who,item))return fail(request,env,403,"This content is not included in your active subscription.");}
    const encrypted=await fetchPrivateFile(env,item.path),plaintext=await decryptItem(env,item,encrypted);
    return new Response(plaintext,{status:200,headers:binaryHeaders(request,env,item)});
  }catch(error){const message=error&&error.message?error.message:"Unable to retrieve content.";return fail(request,env,/not configured|authorization failed|integrity check|encryption key|manifest|source returned/i.test(message)?503:500,message);}
}
export async function handleContentAdminRequest(request,env,who){
  const url=new URL(request.url),base="/api/admin/content-subscriptions";
  if(url.pathname!==base&&!url.pathname.startsWith(base+"/"))return null;
  if(who.role!=="admin")return fail(request,env,403,"Platform Admin required.");
  if(!env.DB)return fail(request,env,503,"Content authorization database is not configured.");
  if(url.pathname===base&&request.method==="GET"){
    const classId=url.searchParams.get("classId")||"";
    const sql="SELECT s.subscription_id AS subscriptionId,p.student_id AS studentId,p.display_name AS displayName,s.class_id AS classId,s.subject_id AS subjectId,s.status,s.starts_at AS startsAt,s.ends_at AS endsAt FROM content_subscriptions s JOIN student_profiles p ON p.user_id=s.user_id";
    const result=classId?await env.DB.prepare(sql+" WHERE s.class_id=? ORDER BY p.display_name,s.created_at DESC LIMIT 1000").bind(classId).all():await env.DB.prepare(sql+" ORDER BY s.created_at DESC LIMIT 1000").all();
    return response(request,env,{ok:true,subscriptions:result.results||[]});
  }
  if(url.pathname===base&&request.method==="POST"){
    const length=Number(request.headers.get("Content-Length")||0);
    if(length>16384)return fail(request,env,413,"Subscription request is too large.");
    const body=await request.json().catch(()=>null);if(!body||typeof body!=="object")return fail(request,env,400,"A JSON subscription payload is required.");
    const studentId=String(body.studentId||"").trim(),classId=String(body.classId||"").trim(),subjectId=body.subjectId==null||body.subjectId===""?null:String(body.subjectId).trim();
    if(!studentId||!CLASS_ID.test(classId)||(subjectId&&!SUBJECT_ID.test(subjectId)))return fail(request,env,400,"Student ID, valid class and optional subject are required.");
    const student=await env.DB.prepare("SELECT p.user_id,p.class_id,p.status FROM student_profiles p JOIN users u ON u.id=p.user_id WHERE upper(p.student_id)=upper(?) AND u.role='student'").bind(studentId).first();
    if(!student||student.status!=="active")return fail(request,env,404,"Active student account not found.");
    if(String(student.class_id)!==classId)return fail(request,env,400,"Subscription class must match the student's current class.");
    const now=new Date().toISOString();
    const startMs=body.startsAt?Date.parse(body.startsAt):Date.now();
    const endMs=body.endsAt?Date.parse(body.endsAt):null;
    if(!Number.isFinite(startMs)||(endMs!==null&&!Number.isFinite(endMs)))return fail(request,env,400,"Subscription dates must be valid ISO date/time values.");
    const startsAt=new Date(startMs).toISOString(),endsAt=endMs===null?null:new Date(endMs).toISOString();
    if(endsAt&&endsAt<=startsAt)return fail(request,env,400,"Subscription end must be after its start.");
    const duplicate=await env.DB.prepare("SELECT subscription_id FROM content_subscriptions WHERE user_id=? AND class_id=? AND COALESCE(subject_id,'')=COALESCE(?,'') AND status='active' AND (ends_at IS NULL OR ends_at>?) LIMIT 1").bind(student.user_id,classId,subjectId,now).first();
    if(duplicate)return fail(request,env,409,"An active subscription already exists for this student and scope.");
    const id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO content_subscriptions(subscription_id,user_id,class_id,subject_id,status,starts_at,ends_at,created_by,created_at,updated_at) VALUES(?,?,?,?,'active',?,?,?,?,?)").bind(id,student.user_id,classId,subjectId,startsAt,endsAt,who.user_id,now,now).run();
    return response(request,env,{ok:true,subscriptionId:id,studentId,classId,subjectId,status:"active"},201);
  }
  const match=url.pathname.match(/^\/api\/admin\/content-subscriptions\/([A-Za-z0-9-]{36})$/);
  if(match&&request.method==="DELETE"){
    const now=new Date().toISOString(),result=await env.DB.prepare("UPDATE content_subscriptions SET status='revoked',updated_at=? WHERE subscription_id=? AND status='active'").bind(now,match[1]).run();
    if(!result.meta||!result.meta.changes)return fail(request,env,404,"Active subscription not found.");
    return response(request,env,{ok:true,subscriptionId:match[1],status:"revoked"});
  }
  return fail(request,env,405,"Unsupported content-subscription operation.");
}
