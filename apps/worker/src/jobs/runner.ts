import {
  FINISHED_JOB_STATUSES,
  Id,
  type Job,
  type JobKind,
  type Member,
} from "@fitnessflare/schema";
import { z } from "zod";
import {
  activeMember,
  type CatalogWriter,
  claimJob,
  type Database,
  endStage,
  failJob,
  type JobChange,
  loadJobRun,
  openCatalogWriter,
  openProfile,
  RowMoved,
  type Scope,
  type ScopeActor,
  systemScope,
  type Write,
} from "../data";

// Running jobs (T2.3, Phase 2 plan §4): the part between a queue message and
// a job's next stage. Ported from Recipeflare's import runner, with one
// change: a job belongs to a member, and each stage runs inside that
// member's own scope, opened here and nowhere else in src/jobs/.

/**
 * What a queue message carries: a pointer to a job, whose member it is, and
 * the stage and cursor it is for. Never rows, and nothing a member typed.
 * The member ID is this Worker's own word: only this Worker sends to the
 * queue, from a scope that held that member's profile (`queueJob()`).
 */
export const JobMessage = z
  .object({
    jobId: Id,
    memberId: Id,
    stage: z.string().nullable(),
    cursor: z.string().nullable().default(null),
  })
  .strict();
export type JobMessage = z.input<typeof JobMessage>;

/** The job could not be done now and may work later. The queue brings the message back. */
export class RetryableJobError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RetryableJobError";
  }
}

/** The job cannot be done, however often it is tried. `code` is one the app can explain. */
export class PermanentJobError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "PermanentJobError";
    this.code = code;
  }
}

/**
 * Who a job acts as: its member, proved by the job itself. Always `full`: a
 * route refuses to make a job for a read-only credential (`readOnlyReads`),
 * so no job widens one. No handler is given this; it opens the profile.
 */
export type JobActor = ScopeActor & {
  readonly member: Member;
  readonly method: "job";
  /** The job being run, or null for the daily sweep. */
  readonly jobId: string | null;
};

function jobActor(member: Member, jobId: string | null): JobActor {
  return { member, method: "job", jobId, limit: "full" };
}

/**
 * Opens the profile of an active member as a job actor and runs `work` in
 * it. The one place in src/jobs/ that opens a profile (`pnpm check:data`
 * holds it): the runner for each message, and the daily sweep for each
 * member. Answers null, running nothing, when the member is not active.
 */
export async function asJobMember<R>(
  database: Database,
  memberId: string,
  jobId: string | null,
  work: (scope: Scope, member: Member) => Promise<R>,
): Promise<{ answer: R } | null> {
  const member = await activeMember(
    systemScope(database, "A job: whether its member is still active"),
    memberId,
  );
  if (member === null) return null;
  const scope = await openProfile(database, jobActor(member, jobId), member.id);
  return { answer: await work(scope, member) };
}

/** What a handler may use besides its job and scope: nothing it could not be handed in a test. */
export type JobTools = {
  readonly fetch: typeof fetch;
  /**
   * The catalog writer (T3.5, Phase 3 plan §4.4), for a `catalog_import`
   * job alone, and only while its member is the owner or an admin; null for
   * every other job. It writes the exercise catalog and nothing else; the
   * system scope behind it stays here.
   */
  readonly catalog: CatalogWriter | null;
};

/** The kinds of job that write the catalog: only these are handed its writer. */
const CATALOG_KINDS: readonly JobKind[] = ["catalog_import"];

/** What a handler is given for one stage. */
export type StageContext = {
  /** The job's member's own scope. Every repository a route could use takes it. */
  readonly scope: Scope;
  /** What the job was made with. */
  readonly input: unknown;
  /** What earlier stages gathered, as the last stage left it. */
  readonly data: unknown;
  /** Where this stage has got to, when it runs in several pieces. */
  readonly cursor: string | null;
  /** Whether this is the stage's last try before the job fails. */
  readonly lastAttempt: boolean;
  readonly tools: JobTools;
};

/**
 * How a stage ends. Each carries the stage's own writes, made with the
 * scope's helpers, which go in one batch with the job's row: a stage that is
 * delivered twice writes once.
 */
export type StageAnswer =
  | {
      readonly kind: "next";
      readonly stage: string;
      readonly cursor: string | null;
      readonly data: unknown;
      readonly writes: readonly Write[];
    }
  | {
      readonly kind: "review";
      readonly data: unknown;
      readonly result: unknown;
      readonly writes: readonly Write[];
    }
  | { readonly kind: "done"; readonly result: unknown; readonly writes: readonly Write[] };

/** The answers a handler gives. */
export const stage = {
  /** Go on to `stage` (the same stage with a new cursor, for more of it). */
  next(
    next: string,
    options: { cursor?: string | null; data?: unknown; writes?: readonly Write[] } = {},
  ): StageAnswer {
    return {
      kind: "next",
      stage: next,
      cursor: options.cursor ?? null,
      data: options.data ?? null,
      writes: options.writes ?? [],
    };
  },
  /**
   * Wait for the member: no message is sent. A route sends the next one with
   * their answer. `writes` are the stage's own, as with `next()`.
   */
  review(result: unknown, data: unknown = null, writes: readonly Write[] = []): StageAnswer {
    return { kind: "review", data, result, writes };
  },
  /** The job is done. */
  done(result: unknown, writes: readonly Write[] = []): StageAnswer {
    return { kind: "done", result, writes };
  },
};

/** One kind of job: called once for each stage, with `job.stage` saying which. */
export type JobHandler = (job: Job, context: StageContext) => Promise<StageAnswer>;

export type JobHandlers = Partial<Record<JobKind, JobHandler>>;

/** What the runner needs from the Worker. */
export type RunnerTools = Omit<JobTools, "catalog"> & {
  readonly database: Database;
  /** Puts a message on the jobs queue. */
  readonly send: (message: JobMessage) => Promise<unknown>;
};

/** What to do with the message that asked for a run. */
export type RunOutcome = { ack: true } | { ack: false; delaySeconds: number };

/** The queue brings a message back three times (wrangler.jsonc): the fourth try is the last. */
export const LAST_ATTEMPT = 4;

/**
 * No job has this many stages. The longest planned, a CSV import at its cap of
 * rows, is a few thousand; one that asks for more is going round in circles.
 */
export const MAX_STEPS = 10_000;

/** Half a minute, then one, then two: what failed is given time to come back. */
const retryDelay = (attempts: number) => Math.min(30 * 2 ** Math.max(0, attempts - 1), 600);

const ACK: RunOutcome = { ack: true };

/** Whether a message is for the job as it stands: its stage and cursor, and not finished. */
function current(job: Job, cursor: string | null, message: z.output<typeof JobMessage>): boolean {
  return (
    !FINISHED_JOB_STATUSES.includes(job.status) &&
    job.stage === message.stage &&
    cursor === message.cursor
  );
}

/**
 * Runs one stage of one job. Safe to call again with the same message: a
 * message for a stage the job has left is dropped, one for another member's
 * job finds nothing and is dropped, and when two deliveries run the same
 * stage at once only the first to finish writes anything.
 */
export async function runJob(
  body: JobMessage,
  handlers: JobHandlers,
  tools: RunnerTools,
): Promise<RunOutcome> {
  const message = JobMessage.parse(body);
  const ran = await asJobMember(tools.database, message.memberId, message.jobId, (scope, member) =>
    runStage(scope, member, message, handlers, tools),
  );
  // A member who is no longer active has nothing run for them.
  return ran === null ? ACK : ran.answer;
}

async function runStage(
  scope: Scope,
  member: Member,
  message: z.output<typeof JobMessage>,
  handlers: JobHandlers,
  tools: RunnerTools,
): Promise<RunOutcome> {
  // Read through the member's own scope: another member's job is not found.
  const run = await loadJobRun(scope, message.jobId);
  if (run === null || run.job.status === "review" || !current(run.job, run.work.cursor, message)) {
    return ACK;
  }
  const job = await claimJob(scope, run.job);
  if (job === null) return ACK;

  const handler = handlers[job.kind];
  if (handler === undefined) {
    await failJob(scope, job.id, {
      code: "unsupported",
      message: "This kind of job is not available yet.",
    });
    return ACK;
  }

  // The first job that writes something not its member's (T3.5): the
  // catalog. Its member was read again for this message, so one who is no
  // longer the owner or an admin has the import stopped here, and is never
  // handed the writer.
  let catalog: CatalogWriter | null = null;
  if (CATALOG_KINDS.includes(job.kind)) {
    if (member.role !== "owner" && member.role !== "admin") {
      await failJob(scope, job.id, {
        code: "not_admin",
        message: "Only the owner and admins bring in the exercise library.",
      });
      return ACK;
    }
    catalog = openCatalogWriter(
      systemScope(tools.database, "The catalog import: the exercise library, nobody's data"),
      member,
    );
  }

  let answer: StageAnswer;
  try {
    answer = await handler(job, {
      scope,
      input: run.input,
      data: run.work.data,
      cursor: run.work.cursor,
      lastAttempt: job.attempts >= LAST_ATTEMPT,
      tools: { fetch: tools.fetch, catalog },
    });
  } catch (error) {
    if (error instanceof PermanentJobError) {
      await failJob(scope, job.id, { code: error.code, message: error.message });
      return ACK;
    }
    // A retryable error, or one nobody foresaw: the job stays `running` at
    // its stage, and the queue brings the message back. Past its retries it
    // reaches the dead-letter queue, which fails the job.
    console.error("jobs: a stage failed and will be tried again", error);
    return { ack: false, delaySeconds: retryDelay(job.attempts) };
  }

  const steps = run.work.steps + 1;
  if (
    steps > MAX_STEPS ||
    (answer.kind === "next" && answer.stage === job.stage && answer.cursor === run.work.cursor)
  ) {
    await failJob(scope, job.id, { code: "looping", message: "The job did not finish." });
    return ACK;
  }

  const change: JobChange =
    answer.kind === "next"
      ? {
          status: "running",
          stage: answer.stage,
          work: { cursor: answer.cursor, steps, data: answer.data },
        }
      : answer.kind === "review"
        ? {
            status: "review",
            stage: job.stage,
            work: { cursor: null, steps, data: answer.data },
            result: answer.result,
          }
        : {
            status: "done",
            stage: job.stage,
            work: { ...run.work, steps },
            result: answer.result,
          };
  const writes = answer.writes;
  try {
    await scope.write([endStage(scope, job, change), ...writes]);
  } catch (error) {
    // Another delivery ran this stage first, or the member cancelled the
    // job: nothing of this run was written.
    if (error instanceof RowMoved) return ACK;
    throw error;
  }

  if (answer.kind === "next") {
    try {
      await tools.send({
        jobId: job.id,
        memberId: scope.profileId,
        stage: answer.stage,
        cursor: answer.cursor,
      });
    } catch (error) {
      console.error("jobs: could not queue the next stage", error);
      // The job is at its next stage with what it gathered; it cannot carry on by itself.
      await failJob(scope, job.id, {
        code: "not_queued",
        message: "The job could not be carried on. Try again.",
      });
    }
  }
  return ACK;
}

/**
 * A message that ran out of retries, from the dead-letter queue: fails its
 * job, if the job is still at the stage the message was for. One for a
 * stage the job has left changes nothing.
 */
export async function giveUpJob(body: JobMessage, database: Database): Promise<void> {
  const message = JobMessage.parse(body);
  await asJobMember(database, message.memberId, message.jobId, async (scope) => {
    const run = await loadJobRun(scope, message.jobId);
    if (run === null || !current(run.job, run.work.cursor, message)) return;
    await failJob(scope, message.jobId, {
      code: "retries_exhausted",
      message: "The job was tried several times and did not work.",
    });
  });
}

/** True for the dead-letter queue, whatever the install calls its queues. */
export const isDeadLetterQueue = (name: string) => name.endsWith("-dlq");

/**
 * A queue message that is not a job's, handled by whoever knows its shape
 * (T3.32: an alert's). It acknowledges the message itself and answers true,
 * or answers false when the message is not its either.
 */
export type OtherMessages = (message: Message<unknown>, deadLetter: boolean) => Promise<boolean>;

/** One message of a batch: run its job, then acknowledge it or ask for it back. */
async function handleMessage(
  message: Message<unknown>,
  deadLetter: boolean,
  handlers: JobHandlers,
  tools: RunnerTools,
  other: OtherMessages | undefined,
): Promise<void> {
  const parsed = JobMessage.safeParse(message.body);
  if (!parsed.success) {
    if (other !== undefined && (await other(message, deadLetter))) return;
    // Not one of ours. Bringing it back would not make it one.
    message.ack();
    return;
  }
  try {
    if (deadLetter) {
      await giveUpJob(parsed.data, tools.database);
      message.ack();
      return;
    }
    const outcome = await runJob(parsed.data, handlers, tools);
    if (outcome.ack) {
      message.ack();
    } else {
      message.retry({ delaySeconds: outcome.delaySeconds });
    }
  } catch (error) {
    // The database itself failed. The message comes back and is tried again.
    console.error("jobs: could not run a job", error);
    message.retry({ delaySeconds: 60 });
  }
}

/**
 * The Worker's queue handler. Each message is acknowledged or retried by
 * itself, so one bad job cannot make the whole batch come back. Messages
 * run side by side; each opens its own member's scope.
 */
export async function handleJobBatch(
  batch: MessageBatch<unknown>,
  handlers: JobHandlers,
  tools: RunnerTools,
  other?: OtherMessages,
): Promise<void> {
  const deadLetter = isDeadLetterQueue(batch.queue);
  await Promise.all(
    batch.messages.map((message) => handleMessage(message, deadLetter, handlers, tools, other)),
  );
}
