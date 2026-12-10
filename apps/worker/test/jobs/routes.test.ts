import { env } from "cloudflare:workers";
import { JobResponse, JobsResponse, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { appBindings, createJob, failJob, openProfile, type Scope } from "../../src/data";
import { type Cast, seedCast } from "../matrix/cast";
import { asMember } from "../matrix/request";

// The job routes (T2.3): list, read and cancel the member's own jobs.

let cast: Cast;
let owner: Scope;

beforeAll(async () => {
  cast = await seedCast("job-routes");
  owner = await openProfile(appBindings(env).database, cast.owner.actor, "me");
});

const as = (method: string, path: string) =>
  asMember(cast.owner.email, method, `/profiles/me/jobs${path}`);

async function newJob() {
  const made = await createJob(owner, {
    id: newId(),
    kind: "export",
    stage: "write",
    input: { secret: "kept on the server" },
  });
  if (!("created" in made)) throw new Error("not made");
  return made.created;
}

describe("the job routes (T2.3)", () => {
  it("lists the member's jobs newest first, without their input or work", async () => {
    const older = await newJob();
    const newer = await newJob();
    const response = await as("GET", "");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.clone().text();
    const { jobs } = JobsResponse.parse(await response.json());
    const ids = jobs.map((job) => job.id);
    expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id));
    expect(text).not.toContain("kept on the server");
  });

  it("reads one, and answers 404 for one that is not there", async () => {
    const job = await newJob();
    const response = await as("GET", `/${job.id}`);
    expect(JobResponse.parse(await response.json()).job).toMatchObject({
      id: job.id,
      status: "queued",
      stage: "write",
    });
    expect((await as("GET", `/${newId()}`)).status).toBe(404);
    expect((await as("GET", "/not-an-id")).status).toBe(404);
  });

  it("cancels a job, and answers the same when asked again", async () => {
    const job = await newJob();
    const first = await as("POST", `/${job.id}/cancel`);
    expect(first.status).toBe(200);
    expect(JobResponse.parse(await first.json()).job).toMatchObject({ status: "cancelled" });
    const again = await as("POST", `/${job.id}/cancel`);
    expect(again.status).toBe(200);
    expect((await as("POST", `/${newId()}/cancel`)).status).toBe(404);
  });

  it("will not cancel a job that has failed or finished", async () => {
    const job = await newJob();
    await failJob(owner, job.id, { code: "bad_file", message: "Not a CSV file." });
    const response = await as("POST", `/${job.id}/cancel`);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "job_finished" },
      job: { status: "failed" },
    });
  });

  it("refuses a read-only credential's cancel", async () => {
    const job = await newJob();
    const response = await asMember(
      cast.owner.email,
      "POST",
      `/profiles/me/jobs/${job.id}/cancel`,
      undefined,
      { readOnly: true },
    );
    expect(response.status).toBe(403);
  });
});
