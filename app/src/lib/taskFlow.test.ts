import { test } from "node:test";
import assert from "node:assert/strict";
import { segments, doerView, posterView, dollars, STEPS, taskFee, cashOutFee } from "./taskFlow.ts";

test("step bar tracks a pickup from claim to paid", () => {
  const s0 = segments("pickup", "claimed", 0).map((s) => s.state);
  assert.deepEqual(s0, ["done", "now", "todo", "todo", "todo"]);
  assert.deepEqual(segments("pickup", "proof", 3).map((s) => s.state), ["done", "done", "done", "now", "todo"]);
  assert.deepEqual(segments("pickup", "review", 3).map((s) => s.state), ["done", "done", "done", "done", "now"]);
  assert.deepEqual(segments("pickup", "completed", 3).map((s) => s.state), ["done", "done", "done", "done", "done"]);
});

test("doer sees the next action", () => {
  assert.equal(doerView("pickup", "claimed", 0, "Ava", "$8").button, "i picked it up");
  assert.equal(doerView("pickup", "claimed", 1, "Ava", "$8").button, "i'm on my way");
  assert.equal(doerView("service", "claimed", 0, "Ava", "$8").button, "start task");
  assert.equal(doerView("service", "proof", 2, "Ava", "$8").button, "submit for review");
  assert.equal(doerView("service", "review", 2, "Ava", "$8").button, null);
  assert.match(doerView("service", "completed", 2, "Ava", "$8").status, /\+\$8/);
});

test("poster is asked to pay only at review", () => {
  assert.equal(posterView("pickup", "claimed", 1, "Ava", "$8").button, null);
  assert.equal(posterView("pickup", "review", 3, "Ava", "$8").button, "confirm & pay $8");
  assert.equal(posterView("pickup", "review", 3, "Ava", "$8").needs, true);
});

test("steps match the database", () => {
  assert.equal(STEPS.pickup.length, 4);
  assert.equal(STEPS.service.length, 3);
  assert.equal(dollars(800), "$8");
  assert.equal(dollars(1250), "$12.50");
});

test("fees", () => {
  assert.equal(taskFee(1000), 200);
  assert.equal(taskFee(2500), 350);
  assert.equal(taskFee(0), 0);
  assert.equal(cashOutFee(1000), 200);
  assert.equal(cashOutFee(2500), 0);
});
