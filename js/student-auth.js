/* Static account identity for the local-first ExamGuru MVP.
 * Convenience authentication only: GitHub Pages is static and published account files are public.
 */
(() => {
  "use strict";
  const STUDENT_FILE="./data/student-accounts.json", FAMILY_FILE="./data/family-access.json";
  const SESSION_KEY="c10playground_static_student_v1", DEFAULT_ITERATIONS=600000;
  function decodeBase64(value){const binary=atob(String(value||""));return Uint8Array.from(binary,c=>c.charCodeAt(0));}
  function encodeBase64(bytes){let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);}
  function equalHash(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);return mismatch===0;}
  const normalizeUsername=value=>String(value||"").trim().toLowerCase();
  const validUsername=value=>/^[a-z0-9._-]{3,32}$/.test(normalizeUsername(value));
  function stableStudentId(account){return String(account&&account.studentId||("student-"+normalizeUsername(account&&account.username).replace(/[^a-z0-9_-]/g,"-")));}
  function formatValidityDate(value){const parts=String(value||"").split("-").map(Number);if(parts.length!==3||!parts.every(Number.isFinite))return String(value||"");return new Date(parts[0],parts[1]-1,parts[2]).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});}
  function validityError(account){
    const value=String(account&&account.validUntil||"");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return "Your account validity is not configured correctly. Please contact the administrator.";
    const parts=value.split("-").map(Number),date=new Date(parts[0],parts[1]-1,parts[2]),end=new Date(parts[0],parts[1]-1,parts[2]+1).getTime();
    if(!Number.isFinite(end)||date.getFullYear()!==parts[0]||date.getMonth()!==parts[1]-1||date.getDate()!==parts[2])return "Your account validity record is invalid. Please contact the administrator.";
    if(Date.now()>=end)return "Your account validity expired on "+formatValidityDate(value)+". Please contact the administrator to renew your access.";
    return null;
  }
  let expiryTimer=null;
  function scheduleValidityExpiry(validUntil){
    if(expiryTimer!==null)clearTimeout(expiryTimer);
    const parts=String(validUntil||"").split("-").map(Number);
    if(parts.length!==3||!parts.every(Number.isFinite))return;
    const end=new Date(parts[0],parts[1]-1,parts[2]+1).getTime();
    const check=()=>{
      if(Date.now()<end){scheduleValidityExpiry(validUntil);return;}
      const message=validityError({validUntil});
      try{sessionStorage.setItem("udbhava_actual_expired_notice_v1",message||"Your account validity has expired. Please contact the administrator to renew your access.");}catch(_){}
      logout();
      window.location.replace("./index.html");
    };
    expiryTimer=setTimeout(check,Math.max(0,Math.min(end-Date.now(),2147483647)));
  }
  async function loadDatabase(){
    const response=await fetch(STUDENT_FILE,{cache:"no-store"});
    if(!response.ok)throw new Error("Student account file could not be loaded. Ask the administrator to check the published file.");
    const data=await response.json();
    if(!data||data.schemaVersion!==1||data.kind!=="c10-student-accounts"||!Array.isArray(data.accounts))throw new Error("Student account file is invalid.");
    return data;
  }
  async function loadFamilyDatabase(){
    const response=await fetch(FAMILY_FILE,{cache:"no-store"});
    if(!response.ok)throw new Error("Family access file is unavailable. Ask the administrator to publish data/family-access.json.");
    const data=await response.json();
    if(!data||data.schemaVersion!==1||data.kind!=="c10-family-access"||!Array.isArray(data.parents)||!Array.isArray(data.parentStudentLinks))throw new Error("Family access file is invalid.");
    return data;
  }
  async function deriveHash(password,saltText,iterations){
    if(!crypto||!crypto.subtle)throw new Error("This browser does not support password verification.");
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
    const bits=await crypto.subtle.deriveBits({name: "PBKDF2", salt: decodeBase64(saltText), iterations, hash: "SHA-256"},key,256);
    return encodeBase64(new Uint8Array(bits));
  }
  function publicView(row,role){
    if(role==="parent")return {username:row.username,role:"parent",parentId:String(row.parentId),displayName:String(row.displayName||row.username)};
    return {username:row.username,role:"student",studentId:stableStudentId(row),classId:String(row.classId||""),displayName:String(row.displayName||row.username),validUntil:String(row.validUntil||"")};
  }
  function readSession(){
    try{
      const demo=JSON.parse(sessionStorage.getItem("udbhava_demo_account_session_v1")||"null");
      if(demo&&demo.demoAccount===true&&demo.role==="student")return {
        username:String(demo.username||"BhanuStudent"),role:"student",
        studentId:String(demo.studentId||"DEMO-STUDENT-001"),classId:String(demo.classId||"10"),
        displayName:String(demo.displayName||"Bhanu Student"),demoAccount:true,
        expiresAt:demo.expiresAt||null,noExpiry:demo.noExpiry===true,institutionId:String(demo.institutionId||"")
      };
      if(demo&&demo.demoAccount===true&&demo.role==="parent")return {
        username:String(demo.username||""),role:"parent",parentId:String(demo.parentId||""),
        displayName:String(demo.displayName||demo.username||"Parent"),demoAccount:true,
        expiresAt:demo.expiresAt||null,noExpiry:demo.noExpiry===true,
        institutionId:String(demo.institutionId||""),linkedChildren:Array.isArray(demo.linkedChildren)?demo.linkedChildren:[]
      };
      const value=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null");
      if(!value||typeof value.username!=="string")return null;
      return value.role==="parent"
        ?{username:value.username,role:"parent",parentId:String(value.parentId||""),displayName:String(value.displayName||value.username)}
        :{username:value.username,role:"student",studentId:String(value.studentId||stableStudentId(value)),classId:String(value.classId||""),displayName:String(value.displayName||value.username)};
    }catch(_){return null;}
  }
  async function login(usernameInput,password){
    const username=normalizeUsername(usernameInput);
    if(!validUsername(username)||typeof password!=="string"||!password)throw new Error("Enter a valid username and password.");
    const [students,family]=await Promise.all([loadDatabase(),loadFamilyDatabase()]);
    const student=students.accounts.find(item=>normalizeUsername(item.username)===username);
    const parent=family.parents.find(item=>normalizeUsername(item.username)===username);
    if((student&&parent)||(!student&&!parent)||(student&&student.active===false)||(parent&&parent.active===false))throw new Error("Invalid username or password.");
    const row=student||parent;
    if(student){const expired=validityError(student);if(expired)throw new Error(expired);}
    const iterations=Number(row.iterations||students.defaultIterations||family.defaultIterations||DEFAULT_ITERATIONS);
    if(!Number.isInteger(iterations)||iterations<10000||iterations>2000000)throw new Error("Invalid password configuration. Ask the administrator to reset this account.");
    if(!equalHash(await deriveHash(password,row.salt,iterations),row.passwordHash))throw new Error("Invalid username or password.");
    const account=publicView(row,parent?"parent":"student");
    sessionStorage.setItem(SESSION_KEY,JSON.stringify(account));
    if(student)scheduleValidityExpiry(student.validUntil);
    return {account};
  }
  async function restoreSession(){
    const current=readSession();if(!current)return null;
    if(current.demoAccount===true){if(current.noExpiry!==true&&(!Number.isFinite(Date.parse(current.expiresAt))||Date.now()>=Date.parse(current.expiresAt))){try{sessionStorage.setItem("udbhava_demo_expired_notice_v1","true");}catch(_){}logout();return null;}return current;}
    try{
      if(current.role==="parent"){
        const family=await loadFamilyDatabase();
        const row=family.parents.find(item=>String(item.parentId)===current.parentId&&normalizeUsername(item.username)===normalizeUsername(current.username)&&item.active!==false);
        if(!row){logout();return null;}return publicView(row,"parent");
      }
      const db=await loadDatabase();
      const row=db.accounts.find(item=>normalizeUsername(item.username)===normalizeUsername(current.username)&&item.active!==false);
      if(!row){logout();return null;}
      const expired=validityError(row);
      if(expired){try{sessionStorage.setItem("udbhava_actual_expired_notice_v1",expired);}catch(_){}logout();window.location.replace("./index.html");return null;}
      scheduleValidityExpiry(row.validUntil);
      return publicView(row,"student");
    }catch(_){return null;}
  }
  function demoLinkedChildren(current){
    const iam=window.ExamGuruLocalIAM,data=window.ExamGuruInstitutionData;
    if(!iam||!data)throw new Error("The demo family workspace has not loaded. Refresh the page and try again.");
    const state=data.getStateFor(current.institutionId)||{};
    const links=(state.guardianLinks||[]).filter(row=>row.parentMembershipId===current.parentId&&row.status!=="inactive");
    const users=iam.allUsers?iam.allUsers():[];
    return links.map(link=>{
      let childUser=null,childRole=null;
      for(const user of users){
        const role=(user.roles||[]).find(item=>item.role==="student"&&item.institutionId===current.institutionId&&item.membershipId===link.studentMembershipId&&item.status!=="inactive");
        if(role){childUser=user;childRole=role;break;}
      }
      if(!childUser||!childRole)return null;
      const childInfo=(current.linkedChildren||[]).find(item=>item.membershipId===link.studentMembershipId)||{};
      return {
        username:String(childUser.username||""),role:"student",
        studentId:String(childInfo.studentId||childUser.userId),
        classId:String(childInfo.classId||childRole.contentClassId||"10"),
        displayName:String(childInfo.displayName||childUser.displayName||childUser.username)
      };
    }).filter(Boolean);
  }
  async function getLinkedChildren(){
    const current=readSession();if(!current||current.role!=="parent")throw new Error("A parent account is required.");
    if(current.demoAccount===true)return demoLinkedChildren(current);
    const [family,db]=await Promise.all([loadFamilyDatabase(),loadDatabase()]);
    const ids=new Set(family.parentStudentLinks.filter(link=>String(link.parentId)===current.parentId&&link.active!==false).map(link=>String(link.studentId)));
    return db.accounts.filter(item=>item.active!==false&&ids.has(stableStudentId(item))).map(item=>publicView(item,"student"));
  }
  function logout(){if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null;}sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem("udbhava_demo_account_session_v1");}
  window.C10StudentAuth=Object.freeze({loadDatabase,loadFamilyDatabase,stableStudentId,login,currentUser:readSession,restoreSession,getLinkedChildren,logout});
})();
