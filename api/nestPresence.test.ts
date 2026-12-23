import { describe, it, expect } from "vitest";
import {
  heartbeatCore,
  friendReqCore,
  friendAnswerCore,
  friendPollCore,
  listCore,
} from "./presenceCore";

// the home nest: door state travels in the heartbeat, friends see it in the
// poll, and the nest itself only ever shows friends — never strangers.

const IP = "10.0.0.1";
let seq = 0;
function freshId() {
  seq += 1;
  return `nest-test-${Date.now()}-${seq}`;
}
const beat = (id: string, map = "nest", nestPublic?: boolean) =>
  heartbeatCore({ id, x: 0, y: 3, z: 0, yaw: 0, map, nestPublic }, IP);

async function befriend(a: string, b: string) {
  await friendReqCore({ id: a, to: b }, IP);
  await friendAnswerCore({ id: b, to: a, accept: true }, IP);
}

describe("nest presence", () => {
  it("carries the nest's door state from heartbeat to the friends poll", async () => {
    const owner = freshId();
    const friend = freshId();
    await befriend(owner, friend);

    await beat(owner, "nest", true);
    const r1 = await friendPollCore(friend, IP);
    const f1 = r1.friends.find((f) => f.id === owner);
    expect(f1?.map).toBe("nest");
    expect(f1?.nestPublic).toBe(true);

    await beat(owner, "nest", false);
    const r2 = await friendPollCore(friend, IP);
    expect(r2.friends.find((f) => f.id === owner)?.nestPublic).toBe(false);
  });

  it("shows friends in the nest but never strangers", async () => {
    const me = freshId();
    const pal = freshId();
    const stranger = freshId();
    await befriend(me, pal);

    await beat(me, "nest", true);
    await beat(pal, "nest", false); // door state doesn't gate being seen
    await beat(stranger, "nest", true); // public door, but not a friend

    const rows = await listCore(me, "nest");
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(pal);
    expect(ids).not.toContain(stranger);
    expect(ids).not.toContain(me);
  });

  it("keeps the painting maps open to everyone as before", async () => {
    const me = freshId();
    const stranger = freshId();
    await beat(me, "wheatfield");
    await beat(stranger, "wheatfield");
    const rows = await listCore(me, "wheatfield");
    expect(rows.map((r) => r.id)).toContain(stranger);
  });

  it("a heartbeat without the field leaves the door state untouched", async () => {
    const owner = freshId();
    const friend = freshId();
    await befriend(owner, friend);
    await beat(owner, "nest", true);
    await heartbeatCore({ id: owner, x: 1, y: 3, z: 0, yaw: 0, map: "nest" }, IP);
    const r = await friendPollCore(friend, IP);
    expect(r.friends.find((f) => f.id === owner)?.nestPublic).toBe(true);
  });
});
