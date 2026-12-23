import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { withValidation } from "../dist/lib/validation.js";

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; },
  };
}
function request(auth, body = {}) {
  return { auth: () => ({ tokenType: "session_token", ...auth }), body };
}

test("unsigned requests are denied before the handler runs", async () => {
  const res = response();
  const handler = withValidation(async () => {
    assert.fail("unsigned request reached the handler");
  });
  await handler(request({ userId: null, sessionId: null }), res);
  assert.equal(res.statusCode, 401);
});

test("signed requests carry only verified session and organization identity", async () => {
  const res = response();
  const handler = withValidation(z.object({ title: z.string() }), async (body, _req, auth) => {
    assert.deepEqual(auth, { userId: "user_1", sessionId: "sess_1", orgId: "org_1" });
    return { title: body.title };
  });
  await handler(request({ userId: "user_1", sessionId: "sess_1", orgId: "org_1" }, {
    title: "Video",
    orgId: "untrusted_body_value",
  }), res);
  assert.deepEqual(res.body, { title: "Video" });
});

test("a signed request without an organization retains the user scope", async () => {
  const res = response();
  const handler = withValidation(async (_req, auth) => {
    assert.equal(auth.orgId ?? auth.userId, "user_1");
  });
  await handler(request({ userId: "user_1", sessionId: "sess_1" }), res);
  assert.equal(res.statusCode, 204);
});

test("a non-session token is not accepted", async () => {
  const res = response();
  const handler = withValidation(async () => {
    assert.fail("non-session token reached the handler");
  });
  await handler(request({ tokenType: "m2m_token", userId: "user_1", sessionId: "sess_1", debug: {} }), res);
  assert.equal(res.statusCode, 401);
});
