import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createCipheriv, createHash, hkdfSync, randomBytes, webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;
const source = await readFile(new URL("../cloudflare/content.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const { handleContentRequest } = await import(moduleUrl);

const master = randomBytes(32);
const masterKey = master.toString("base64");
const payloads = new Map();
function makeEntry(id, classId, subjectId) {
  const kind = "question-bank";
  const iv = randomBytes(12);
  const key = Buffer.from(hkdfSync("sha256", master, Buffer.from("examguru-content-v1"), Buffer.from("class:" + classId + ":subject:" + subjectId), 32));
  const aad = Buffer.from(["examguru-content-v1", id, classId, subjectId, kind].join("|"));
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);
  const plain = Buffer.from(JSON.stringify({ classId, subjectId, questions: [{ id: "q1" }] }));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  const path = "content/encrypted/class-" + classId + "/" + subjectId + ".json.enc";
  payloads.set(path, encrypted);
  return { id, classId, subjectId, kind, title: id, path, iv: iv.toString("base64url"), sha256: createHash("sha256").update(encrypted).digest("hex"), contentType: "application/json" };
}
const class6 = makeEntry("class6-science-bank", "6", "science");
const class10 = makeEntry("class10-science-bank", "10", "science");
const manifestBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, contents: [class6, class10] }));
globalThis.fetch = async url => {
  const value = String(url);
  if (value.includes("/contents/content/manifest.json?")) return new Response(manifestBytes, { status: 200 });
  for (const [path, bytes] of payloads) if (value.includes(encodeURIComponent(path).replace(/%2F/g, "/"))) return new Response(bytes, { status: 200 });
  return new Response("not found", { status: 404 });
};
const db = {
  prepare(sql) {
    return {
      bind(userId, classId, now1, now2, subjectId) {
        return { first: async () => ({ allowed: userId === "student-6" && classId === "6" && subjectId === "science" ? 1 : 0 }) };
      }
    };
  }
};
const env = { DB: db, CONTENT_SOURCE_TOKEN: "test-token", CONTENT_MASTER_KEY: masterKey, FRONTEND_ORIGIN: "https://ai-hobbiest.github.io" };
const student = { user_id: "student-6", role: "student", class_id: "6" };

const manifestResponse = await handleContentRequest(new Request("https://worker.example/api/content/manifest", { headers: { Origin: env.FRONTEND_ORIGIN } }), env, student, false);
assert.equal(manifestResponse.status, 200);
const manifest = await manifestResponse.json();
assert.deepEqual(manifest.contents.map(item => item.id), ["class6-science-bank"]);

const allowedResponse = await handleContentRequest(new Request("https://worker.example/api/content/class6-science-bank"), env, student, false);
assert.equal(allowedResponse.status, 200);
assert.deepEqual(await allowedResponse.json(), { classId: "6", subjectId: "science", questions: [{ id: "q1" }] });
assert.equal(allowedResponse.headers.get("cache-control"), "private, no-store, max-age=0");

const deniedResponse = await handleContentRequest(new Request("https://worker.example/api/content/class10-science-bank"), env, student, false);
assert.equal(deniedResponse.status, 403);
assert.match((await deniedResponse.json()).error, /not included in your active subscription/i);

const noSubscriptionDb = { prepare() { return { bind() { return { first: async () => null }; } }; } };
const noSubscription = await handleContentRequest(new Request("https://worker.example/api/content/class6-science-bank"), { ...env, DB: noSubscriptionDb }, student, false);
assert.equal(noSubscription.status, 403);

const adminResponse = await handleContentRequest(new Request("https://worker.example/api/content/class10-science-bank"), env, { user_id: "admin", role: "admin" }, true);
assert.equal(adminResponse.status, 200);
assert.deepEqual(await adminResponse.json(), { classId: "10", subjectId: "science", questions: [{ id: "q1" }] });

console.log("Encrypted content tests passed: authorized decrypt, class isolation, subscription denial, admin access and no-store headers.");
