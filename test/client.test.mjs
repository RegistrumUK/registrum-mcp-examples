// Offline: a stand-in for the hosted endpoint, so these spend no allowance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { connect } from "../examples/_client.mjs";

function stubServer(t, toolResult) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_url, init = {}) => {
    if (init.method !== "POST") return new Response(null, { status: 405 });
    const { id, method, params } = JSON.parse(init.body);
    if (id === undefined) return new Response(null, { status: 202 });
    const reply = (body) => Response.json({ jsonrpc: "2.0", id, ...body });
    if (method === "initialize") {
      return reply({
        result: {
          protocolVersion: params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: "stub", version: "1.0.0" },
        },
      });
    }
    if (method === "tools/call") {
      calls.push(params);
      return reply({ result: toolResult });
    }
    return reply({ error: { code: -32601, message: `no ${method}` } });
  });
  return calls;
}

test("call() sends the tool and arguments, and unwraps the envelope", async (t) => {
  const payload = { company_name: "TESCO PLC" };
  const calls = stubServer(t, {
    content: [{ type: "text", text: JSON.stringify({ status: "ok", data: payload }) }],
  });
  const { call, close } = await connect();
  assert.deepEqual(await call("get_company", { company_number: "00445790" }), payload);
  assert.equal(calls[0].name, "get_company");
  assert.deepEqual(calls[0].arguments, { company_number: "00445790" });
  await close();
});

test("call() throws the server's message when a tool fails", async (t) => {
  stubServer(t, { isError: true, content: [{ type: "text", text: "Company not found" }] });
  const { call, close } = await connect();
  await assert.rejects(call("get_company", { company_number: "0" }), /Company not found/);
  await close();
});
