/**
 * Name: Jorge Sanchez | UCID: jrs239 | Date: December 5, 2026
 * Course: IT302 Advanced Internet Applications | Section: 451
 * Assignment: Phase 5 C.U.D. Node.js Data using React.js Assignment
 * Email: jrs239@njit.edu
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import dotenv from "dotenv";
import { MongoClient, BSON, ObjectId } from "mongodb";
import app from "../server.js";
import OrganizationsDAO from "../dao/organizationsDAO.js";
import CommentsDAO from "../dao/commentsDAO.js";
const remote = process.argv.includes("--remote");
const env = dotenv.parse(await readFile(new URL(remote ? "../.env.atlas" : "../.env", import.meta.url)));
const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
const report = { target: remote ? "Render" : "local", date: new Date().toISOString(), exchanges: [] };
let server, createdId;
await client.connect();
const db = client.db(env.MONGODB_DATABASE);
const organizations = db.collection("organizations_jrs239"), comments = db.collection("comments_jrs239");
const snapshot = async collection => BSON.EJSON.stringify(await collection.find({}).sort({ _id: 1 }).toArray());
const originalOrganizations = await snapshot(organizations), originalComments = await snapshot(comments);
const hash = value => createHash("sha256").update(value).digest("hex");
try {
  let base;
  if (remote) base = "https://it302-jrs239-phase3.onrender.com/api/v1/jrs239";
  else {
    await OrganizationsDAO.injectDB(client, env.MONGODB_DATABASE, "organizations_jrs239");
    await CommentsDAO.injectDB(client, env.MONGODB_DATABASE);
    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${server.address().port}/api/v1/jrs239`;
  }
  async function request(method, path, body, expected) {
    const response = await fetch(base + path, { method, headers: { "Content-Type": "application/json", Origin: "https://jrs239-it302-organizationsfrontend.netlify.app" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const data = await response.json();
    report.exchanges.push({ method, endpoint: base + path, status: response.status });
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    return data;
  }
  const list = await request("GET", "/organizations?itemsPerPage=100", undefined, 200);
  assert.equal(list.totalResults, 30);
  const organization = list.organizations.find(item => item.login === "engineyard");
  assert.ok(organization);
  const filtered = await request("GET", "/organizations?login=engineyard", undefined, 200);
  assert.equal(filtered.organizations.length, 1);
  const detailPath = "/organizations/" + organization._id;
  const detail = await request("GET", detailPath, undefined, 200);
  assert.deepEqual(detail.comments, JSON.parse(JSON.stringify(await comments.find({ organizationId: organization.id }).sort({ LastModified: -1, _id: -1 }).toArray())));
  await request("GET", "/organizations/not-an-id", undefined, 400);
  await request("GET", "/organizations/000000000000000000000000", undefined, 404);
  await request("POST", "/comments", {}, 400);
  const body = { organizationId: organization.id, userName: "Jorge Sanchez", userId: "jrs239", text: "Engine Yard provides cloud hosting tools that help teams deploy and manage their applications." };
  const created = await request("POST", "/comments", body, 201);
  createdId = created.comment._id;
  assert.equal((await comments.findOne({ _id: new ObjectId(createdId) })).text, body.text);
  assert.ok((await request("GET", detailPath, undefined, 200)).comments.some(item => item._id === createdId));
  await request("PUT", "/comments/" + createdId, { userId: "another-user", text: body.text }, 404);
  await request("DELETE", "/comments/" + createdId, { userId: "another-user" }, 404);
  const updatedText = "Engine Yard provides cloud hosting tools that help development teams deploy, manage, and scale their applications.";
  await request("PUT", "/comments/" + createdId, { userId: "jrs239", text: updatedText }, 200);
  assert.equal((await comments.findOne({ _id: new ObjectId(createdId) })).text, updatedText);
  assert.equal((await request("GET", detailPath, undefined, 200)).comments.find(item => item._id === createdId).text, updatedText);
  await request("DELETE", "/comments/" + createdId, { userId: "jrs239" }, 200);
  assert.equal(await comments.findOne({ _id: new ObjectId(createdId) }), null);
  assert.ok(!(await request("GET", detailPath, undefined, 200)).comments.some(item => item._id === createdId));
  assert.equal(await snapshot(organizations), originalOrganizations);
  assert.equal(await snapshot(comments), originalComments);
  report.organizationCount = 30;
  report.organizationsUnchanged = true; report.existingCommentsUnchanged = true;
  report.organizationsHash = hash(originalOrganizations); report.commentsHash = hash(originalComments);
  report.passed = true;
} catch (error) {
  report.passed = false; report.error = error.message; process.exitCode = 1;
} finally {
  if (createdId) await comments.deleteOne({ _id: new ObjectId(createdId), userId: "jrs239" });
  if (server) await new Promise(resolve => server.close(resolve));
  await client.close();
  const output = new URL("../../../Phase 5 Submission/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL(remote ? "render-http-tests.json" : "local-http-tests.json", output), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
