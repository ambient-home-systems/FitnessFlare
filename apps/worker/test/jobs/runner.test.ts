import { createExecutionContext, createMessageBatch, getQueueResult } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { type Job, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../../src";
import {
  appBindings,
  cancelJob,
  createJob,
  getJob,
  listWaterEntries,
  openProfile,
  type Scope,
} from "../../src/data";
import { waterEntries } from "../../src/data/core/schema";
import {
  handleJobBatch,
  type JobHandler,
  type JobMessage,
  PermanentJobError,
  type RunnerTools,
  runJob,
  stage,
} from "../../src/jobs/runner";
import { type Cast, seedCast } from "../matrix/cast";

// The job runner (T2.3, Phase 2 plan §4). Each test makes its own jobs for
// the cast's owner, and hands the runner a handler for the `export` kind
// that does what the test needs: the real kinds arrive with later tasks.

const QUEUE = "fitnessflare-jobs";
const DEAD_LETTERS = "fitnessflare-jobs-dlq";
const DAY = "2026-12-01";
const database = appBindings(env).database;

let cast: Cast;
let owner: Scope;
let other: Scope;

beforeAll(async () => {
  cast = await seedCast("jobs");
  owner = await openProfile(database, cast.owner.actor, "me");
  other = await openProfile(database, cast.otherMember.actor, "me");
});

/** A runner's tools whose queue remembers what it was sent. */
function toolsWith(send: RunnerTools["send"] = async () => undefined) {
  const sent: JobMessage[] = [];
  const tools: RunnerTools = {
    database,
    fetch,
    send: async (message) => {
      await send(message);
      sent.push(message);
    },
  };
  return { tools, sent };
}

async function newJob(scope: Scope = owner, first = "write"): Promise<Job> {
  const made = await createJob(scope, { id: newId(), kind: "export", stage: first, input: null });
  if (!("created" in made)) throw new Error("not made");
  return made.created;
}

const messageFor = (job: Job, memberId = job.profileId): JobMessage => ({
  jobId: job.id,
  memberId,
  stage: job.stage,
  cursor: null,
});

/** A write of one water entry with a new ID, in the scope: something a stage might write. */
const waterWrite = (scope: Scope) =>
  scope.insert(waterEntries, {
    id: newId(),
    localDate: DAY,
    amountMl: 250,
    containerId: null,
    loggedAt: new Date().toISOString(),
  });

const waterOn = async (scope: Scope) => (await listWaterEntries(scope, DAY)).length;

let sequence = 0;
function batchOf(queue: string, ...bodies: unknown[]) {
  return createMessageBatch(
    queue,
    bodies.map((body) => ({
      id: `message-${++sequence}`,
      timestamp: new Date(),
      attempts: 1,
      body,
    })),
  );
}

async function deliver(
  batch: MessageBatch<unknown>,
  handler: JobHandler | undefined,
  tools: RunnerTools,
) {
  const ctx = createExecutionContext();
  await handleJobBatch(batch, handler ? { export: handler } : {}, tools);
  return getQueueResult(batch, ctx);
}

describe("running a job", () => {
  it("runs each stage in the member's scope, writes its rows, and sends the next message", async () => {
    const before = await waterOn(owner);
    const job = await newJob();
    const { tools, sent } = toolsWith();
    const seen: string[] = [];
    const handler: JobHandler = async (current, { scope, data }) => {
      seen.push(`${current.stage}:${scope.profileId === cast.owner.id}`);
      if (current.stage === "write") {
        return stage.next("pack", { data: { files: 1 }, writes: [waterWrite(scope)] });
      }
      return stage.done({ files: (data as { files: number }).files });
    };

    const first = await deliver(batchOf(QUEUE, messageFor(job)), handler, tools);
    expect(first.explicitAcks).toHaveLength(1);
    expect(sent).toEqual([{ jobId: job.id, memberId: cast.owner.id, stage: "pack", cursor: null }]);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "running", stage: "pack" });

    await deliver(batchOf(QUEUE, sent[0]), handler, tools);
    expect(seen).toEqual(["write:true", "pack:true"]);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "done",
      result: { files: 1 },
      error: null,
    });
    expect((await getJob(owner, job.id))?.finishedAt).not.toBeNull();
    expect(await waterOn(owner)).toBe(before + 1);
  });

  it("runs a stage in pieces with a cursor, and drops a message for a piece already done", async () => {
    const job = await newJob();
    const { tools, sent } = toolsWith();
    const handler: JobHandler = async (_job, { cursor }) =>
      cursor === null ? stage.next("write", { cursor: "100" }) : stage.done({ to: cursor });

    await runJob(messageFor(job), { export: handler }, tools);
    expect(sent).toEqual([
      { jobId: job.id, memberId: job.profileId, stage: "write", cursor: "100" },
    ]);
    // The first piece's message again: the job has moved past it.
    await runJob(messageFor(job), { export: handler }, tools);
    expect(sent).toHaveLength(1);
    await runJob(sent[0] as JobMessage, { export: handler }, tools);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "done", result: { to: "100" } });
  });

  it("waits for review without sending a message", async () => {
    const job = await newJob();
    const { tools, sent } = toolsWith();
    await runJob(messageFor(job), { export: async () => stage.review({ rows: 3 }) }, tools);
    expect(sent).toEqual([]);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "review", result: { rows: 3 } });
    // A second delivery of the message changes nothing while it waits.
    const handler = vi.fn<JobHandler>();
    await runJob(messageFor(job), { export: handler }, tools);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("a stage delivered twice (T2.3)", () => {
  it("writes once when the second delivery comes after the first", async () => {
    const before = await waterOn(owner);
    const job = await newJob();
    const { tools } = toolsWith();
    const handler = vi.fn<JobHandler>(async (_job, { scope }) =>
      stage.next("pack", { writes: [waterWrite(scope)] }),
    );

    await deliver(batchOf(QUEUE, messageFor(job), messageFor(job)), handler, tools);
    await runJob(messageFor(job), { export: handler }, tools);

    expect(await waterOn(owner)).toBe(before + 1);
    expect(await getJob(owner, job.id)).toMatchObject({ stage: "pack" });
  });

  it("writes once when the second delivery runs the stage while the first is still running it", async () => {
    const before = await waterOn(owner);
    const job = await newJob();
    const { tools, sent } = toolsWith();
    let first = true;
    const handler: JobHandler = async (_job, { scope }) => {
      if (first) {
        first = false;
        // The second delivery arrives now, finds the stage taken, takes it
        // again (the first might have died), runs it and moves the job on.
        await runJob(messageFor(job), { export: handler }, tools);
      }
      return stage.next("pack", { writes: [waterWrite(scope)] });
    };

    const outcome = await runJob(messageFor(job), { export: handler }, tools);

    expect(outcome).toEqual({ ack: true });
    // The first delivery's batch failed whole: its water entry is not there.
    expect(await waterOn(owner)).toBe(before + 1);
    expect(sent).toHaveLength(1);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "running", stage: "pack" });
  });

  it("writes nothing when the member cancels the job while its stage runs", async () => {
    const before = await waterOn(owner);
    const job = await newJob();
    const { tools, sent } = toolsWith();
    const handler: JobHandler = async (_job, { scope }) => {
      await cancelJob(owner, job.id);
      return stage.next("pack", { writes: [waterWrite(scope)] });
    };

    await runJob(messageFor(job), { export: handler }, tools);

    expect(await waterOn(owner)).toBe(before);
    expect(sent).toEqual([]);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "cancelled", stage: "write" });
  });
});

describe("a message for another member's job (T2.3)", () => {
  it("is dropped, runs nothing and writes nothing", async () => {
    const [ownerBefore, otherBefore] = [await waterOn(owner), await waterOn(other)];
    const job = await newJob(owner);
    const { tools, sent } = toolsWith();
    const handler = vi.fn<JobHandler>(async (_job, { scope }) =>
      stage.next("pack", { writes: [waterWrite(scope)] }),
    );

    // The owner's job, named as the other member's.
    const result = await deliver(
      batchOf(QUEUE, messageFor(job, cast.otherMember.id)),
      handler,
      tools,
    );

    expect(result.explicitAcks).toHaveLength(1);
    expect(handler).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    expect(await getJob(owner, job.id)).toEqual(job);
    expect(await waterOn(owner)).toBe(ownerBefore);
    expect(await waterOn(other)).toBe(otherBefore);
  });

  it("is dropped on the dead-letter queue too, and fails nothing", async () => {
    const job = await newJob(owner);
    const { tools } = toolsWith();
    await deliver(batchOf(DEAD_LETTERS, messageFor(job, cast.otherMember.id)), undefined, tools);
    expect(await getJob(owner, job.id)).toEqual(job);
  });

  it("runs nothing for a member who is not active", async () => {
    const job = await newJob(owner);
    const { tools } = toolsWith();
    const handler = vi.fn<JobHandler>();
    await runJob(messageFor(job, newId()), { export: handler }, tools);
    expect(handler).not.toHaveBeenCalled();
  });

  it("ignores a message that is not one of ours", async () => {
    const { tools } = toolsWith();
    const result = await deliver(batchOf(QUEUE, { jobId: "nope" }), undefined, tools);
    expect(result.explicitAcks).toHaveLength(1);
    expect(result.retryMessages).toEqual([]);
  });
});

describe("a stage that fails", () => {
  it("comes back from the queue, and on the dead-letter queue fails its job (T2.3)", async () => {
    const job = await newJob();
    const { tools } = toolsWith();
    const handler: JobHandler = async () => {
      throw new Error("The bucket is having a moment");
    };

    const batch = batchOf(QUEUE, messageFor(job));
    const result = await deliver(batch, handler, tools);
    expect(result.explicitAcks).toEqual([]);
    expect(result.retryMessages.map((m) => m.msgId)).toEqual(batch.messages.map((m) => m.id));
    expect(await getJob(owner, job.id)).toMatchObject({ status: "running", attempts: 1 });

    await deliver(batchOf(QUEUE, messageFor(job)), handler, tools);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "running", attempts: 2 });

    // Past its retries the queue moves the message to the dead-letter queue.
    const dead = await deliver(batchOf(DEAD_LETTERS, messageFor(job)), handler, tools);
    expect(dead.explicitAcks).toHaveLength(1);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "failed",
      error: { code: "retries_exhausted" },
    });
  });

  it("leaves a job alone when a dead letter is for a stage it has left", async () => {
    const job = await newJob();
    const { tools, sent } = toolsWith();
    await runJob(messageFor(job), { export: async () => stage.next("pack") }, tools);
    await deliver(batchOf(DEAD_LETTERS, messageFor(job)), undefined, tools);
    expect(sent).toHaveLength(1);
    expect(await getJob(owner, job.id)).toMatchObject({ status: "running", stage: "pack" });
  });

  it("fails its job at once when it never will work", async () => {
    const job = await newJob();
    const { tools } = toolsWith();
    const result = await deliver(
      batchOf(QUEUE, messageFor(job)),
      async () => {
        throw new PermanentJobError("bad_file", "The file is not a CSV file.");
      },
      tools,
    );
    expect(result.explicitAcks).toHaveLength(1);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "failed",
      error: { code: "bad_file", message: "The file is not a CSV file." },
    });
  });

  it("fails a job of a kind with no handler", async () => {
    const job = await newJob();
    const { tools } = toolsWith();
    await runJob(messageFor(job), {}, tools);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "failed",
      error: { code: "unsupported" },
    });
  });

  it("fails a job whose next message cannot be sent", async () => {
    const job = await newJob();
    const { tools } = toolsWith(async () => {
      throw new Error("Queue send failed");
    });
    await runJob(messageFor(job), { export: async () => stage.next("pack") }, tools);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "failed",
      stage: "pack",
      error: { code: "not_queued" },
    });
  });

  it("fails a stage that asks for itself again", async () => {
    const job = await newJob();
    const { tools, sent } = toolsWith();
    await runJob(messageFor(job), { export: async () => stage.next("write") }, tools);
    expect(sent).toEqual([]);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "failed",
      error: { code: "looping" },
    });
  });
});

describe("the Worker's own queue handler", () => {
  it("runs a job's stage through its kind's handler, and gives up on a dead letter", async () => {
    // Every kind has its handler since T2.17: an export's first stage runs and moves on.
    const job = await newJob();
    const ctx = createExecutionContext();
    const batch = batchOf(QUEUE, messageFor(job));
    await worker.queue(batch as MessageBatch<never>, env);
    const result = await getQueueResult(batch, ctx);
    expect(result.explicitAcks).toHaveLength(1);
    expect(await getJob(owner, job.id)).toMatchObject({
      status: "running",
      stage: "write",
      error: null,
    });

    const stuck = await newJob();
    const dead = batchOf(DEAD_LETTERS, messageFor(stuck));
    await worker.queue(dead as MessageBatch<never>, env);
    expect(await getJob(owner, stuck.id)).toMatchObject({ error: { code: "retries_exhausted" } });
  });
});
