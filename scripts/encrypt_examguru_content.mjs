#!/usr/bin/env node
/**
 * Encrypt one Q-bank JSON or PYQ PDF for private staging.
 * Example:
 * CONTENT_MASTER_KEY=<base64-key> node scripts/encrypt_examguru_content.mjs --input ./source.json --output ./content/encrypted/class-6/science.json.enc --id class6-science-bank --class 6 --subject science --kind question-bank
 * The script writes ciphertext only and prints a manifest entry. Never commit the key.
 */
import fs from "node:fs";
import path from "node:path";
import { createCipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
function arg(name){const index=process.argv.indexOf("--"+name);return index>=0?process.argv[index+1]:"";}
function fail(message){console.error(message);process.exit(1);}
const input=arg("input"),output=arg("output"),id=arg("id"),classId=arg("class"),subjectId=arg("subject"),kind=arg("kind"),masterText=process.env.CONTENT_MASTER_KEY||"";
if(!input||!output||!id||!classId||!subjectId||!kind)fail("Required: --input --output --id --class --subject --kind.");
if(!/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/.test(id))fail("Invalid content id.");
if(!/^[A-Za-z0-9_-]{1,20}$/.test(classId))fail("Invalid class id.");
if(!/^[a-z0-9-]{2,40}$/.test(subjectId))fail("Invalid subject id.");
if(!["question-bank","pyq-pdf","study-resource"].includes(kind))fail("Invalid content kind.");
const master=Buffer.from(masterText.replace(/-/g,"+").replace(/_/g,"/"),"base64");
if(master.length!==32)fail("CONTENT_MASTER_KEY must be base64 for exactly 32 random bytes.");
const plaintext=fs.readFileSync(input),salt=Buffer.from("examguru-content-v1","utf8"),info=Buffer.from("class:"+classId+":subject:"+subjectId,"utf8");
const key=Buffer.from(hkdfSync("sha256",master,salt,info,32)),iv=randomBytes(12);
const aad=Buffer.from(["examguru-content-v1",id,classId,subjectId,kind].join("|"),"utf8");
const cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(aad);
const ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final(),cipher.getAuthTag()]);
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,ciphertext,{mode:0o600});
const relativePath=output.replace(/\\/g,"/").replace(/^.*?(content\/encrypted\/)/,"content/encrypted/");
if(!relativePath.startsWith("content/encrypted/"))fail("Output must be inside content/encrypted/.");
const entry={id,classId,subjectId,kind,title:id,path:relativePath,iv:iv.toString("base64url"),sha256:createHash("sha256").update(ciphertext).digest("hex"),contentType:kind==="pyq-pdf"?"application/pdf":"application/json"};
console.log(JSON.stringify(entry,null,2));
