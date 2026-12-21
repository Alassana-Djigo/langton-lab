// Tests the API client without a server or a browser, with a fake fetch.

import assert from "node:assert/strict";
import test from "node:test";

import { ApiError, api, csrfToken, describeError, request } from "../../static/js/api.js";

/** Replaces fetch with a fake that records the call and answers with `reply`. */
function fakeFetch(reply) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (reply instanceof Error) throw reply;
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      text: async () => reply.body ?? "",
    };
  };
  return calls;
}

test("csrfToken finds the token among other cookies", () => {
  assert.equal(csrfToken("a=1; csrftoken=abc123; b=2"), "abc123");
  assert.equal(csrfToken("csrftoken=a%20b"), "a b");
  assert.equal(csrfToken("sessionid=zzz"), "");
  assert.equal(csrfToken(""), "");
});

test("a GET sends no token and no body", async () => {
  globalThis.document = { cookie: "csrftoken=tok" };
  const calls = fakeFetch({ status: 200, body: '{"user": null}' });
  assert.deepEqual(await api.session(), { user: null });
  const { url, init } = calls[0];
  assert.equal(url, "/api/auth/session/");
  assert.equal(init.method, "GET");
  assert.equal(init.credentials, "same-origin");
  assert.equal(init.headers["X-CSRFToken"], undefined);
  assert.equal(init.body, undefined);
});

test("a POST sends the CSRF token and the JSON body", async () => {
  globalThis.document = { cookie: "csrftoken=tok" };
  const calls = fakeFetch({ status: 200, body: '{"id": 1, "username": "ada"}' });
  assert.deepEqual(await api.login("ada", "secret"), { id: 1, username: "ada" });
  const { url, init } = calls[0];
  assert.equal(url, "/api/auth/login/");
  assert.equal(init.method, "POST");
  assert.equal(init.headers["X-CSRFToken"], "tok");
  assert.equal(init.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(init.body), { username: "ada", password: "secret" });
});

test("a 204 answer is null", async () => {
  fakeFetch({ status: 204 });
  assert.equal(await api.logout(), null);
});

test("an error status becomes an ApiError with the status and the body", async () => {
  fakeFetch({ status: 400, body: '{"username": ["A user with that username already exists."]}' });
  await assert.rejects(api.register("ada", "x"), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.deepEqual(error.body, { username: ["A user with that username already exists."] });
    return true;
  });
});

test("a server that cannot be reached is status 0", async () => {
  fakeFetch(new TypeError("Failed to fetch"));
  await assert.rejects(request("GET", "/api/auth/session/"), (error) => error.status === 0);
});

test("a body that is not JSON does not break the client", async () => {
  fakeFetch({ status: 500, body: "<html>Server Error</html>" });
  await assert.rejects(request("GET", "/x"), (error) => error.status === 500 && error.body === null);
});

test("errors are described in words a person can act on", () => {
  const words = (status, body) => describeError(new ApiError(status, body));
  assert.match(words(0, null), /Could not reach the server/);
  assert.match(words(429, null), /Too many attempts/);
  assert.match(words(403, null), /session has expired/);
  assert.match(words(500, null), /Something went wrong/);
  assert.equal(words(400, { detail: "Invalid username or password." }), "Invalid username or password.");
  assert.equal(
    words(400, { username: ["Already taken."], password: ["Too short.", "Too common."] }),
    "Username: Already taken. Password: Too short. Too common.",
  );
});

test("bugs are not hidden behind a friendly message", () => {
  assert.throws(() => describeError(new TypeError("a real bug")), TypeError);
});
