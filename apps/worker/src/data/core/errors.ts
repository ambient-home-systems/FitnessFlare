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
