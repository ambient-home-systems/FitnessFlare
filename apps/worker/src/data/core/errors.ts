// Refusals from the data layer. The app turns each into an answer with the
// shared error body (src/app.ts), so a route never has to catch them.

/**
 * The caller may not see this, or it does not exist; the two are never told
 * apart (implementation plan §3). Answers 404.
 */
export class NotFound extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFound";
  }
}

/**
 * The caller can see the profile but may not do this to this table, or holds
 * a read-only credential and asked to write. Thrown before any SQL is built
 * (§4.4). Answers 403.
 */
export class Forbidden extends Error {
  constructor(message = "You cannot do this here") {
    super(message);
    this.name = "Forbidden";
  }
}

/** An `Idempotency-Key` sent again for a different request (§3.1). Answers 422. */
export class IdempotencyKeyReused extends Error {
  constructor() {
    super("This idempotency key was used for a different request");
    this.name = "IdempotencyKeyReused";
  }
}

/**
 * Two sends with one fresh `Idempotency-Key` raced, and this one's batch
 * came second: it failed, and nothing of it was written. The repository then
 * answers what the first one stored (T1.23).
 */
export class IdempotencyKeyTaken extends Error {
  constructor() {
    super("Another request with this idempotency key was written first");
    this.name = "IdempotencyKeyTaken";
  }
}

/**
 * Content that does not match the size or SHA-256 its client declared (§9).
 * Nothing is stored. Answers 422.
 */
export class ContentMismatch extends Error {
  constructor() {
    super("The content does not match the size or checksum declared for it");
    this.name = "ContentMismatch";
  }
}

/**
 * A row that a batch depended on had moved past the version its writer read
 * (`Scope.updateOrFail()`), so the whole batch failed and nothing of it was
 * written. A job's stage that was run twice meets this the second time (T2.3).
 */
export class RowMoved extends Error {
  constructor() {
    super("The row this write depended on has changed");
    this.name = "RowMoved";
  }
}

/**
 * A row written by `Scope.upsertNewer()` had an ID already used by a row
 * that is not the profile's own, or by one of the profile's under another
 * parent (T3.7): the whole batch failed and nothing of it was written. The
 * stored row is not read, changed or told about. Answers 409 `id_taken`, as
 * a create with a taken ID does everywhere else.
 */
export class IdTaken extends Error {
  constructor() {
    super("That ID is already in use");
    this.name = "IdTaken";
  }
}
