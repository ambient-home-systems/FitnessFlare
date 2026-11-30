import { type Database, type Orm, orm } from "./database";
import { Forbidden } from "./errors";
import type { ScopeActor } from "./scope";

// The way into system tables: members, invitations, grants and the sign-in
// library's (implementation plan §4.4). No profile scope reaches them. The
// functions in data/core that read or write them take one of these two
// scopes, never the database token, and `pnpm check:data` lists the files
// allowed to make each.

let systemOrmOf: (scope: SystemScope) => Orm;
let adminOrmOf: (scope: AdminScope) => Orm;

/**
 * For code that acts for the install rather than for a member: the sign-in
 * middleware and the library's hooks, and (from Phase 2) jobs. It says why,
 * so a reader of the call sees the reason.
 */
export class SystemScope {
  readonly reason: string;
  readonly #orm: Orm;

  private constructor(db: Orm, reason: string) {
    this.#orm = db;
    this.reason = reason;
  }

  static {
    systemOrmOf = (scope) => scope.#orm;
  }

  /** @internal Use `systemScope()`. */
  static open(database: Database, reason: string): SystemScope {
    return new SystemScope(orm(database), reason);
  }
}

/**
 * For the admin routes: an owner or admin managing members and invitations.
 * Being an admin gives no access to anyone's data; this scope reaches system
 * tables only. A read-only credential may read through it and not write.
 */
export class AdminScope {
  readonly actorMemberId: string;
  readonly readOnly: boolean;
  readonly #orm: Orm;

  private constructor(db: Orm, actor: ScopeActor) {
    this.#orm = db;
    this.actorMemberId = actor.member.id;
    this.readOnly = actor.limit === "readOnly";
  }

  static {
    adminOrmOf = (scope) => scope.#orm;
  }

  /** @internal Use `adminScope()`. */
  static open(database: Database, actor: ScopeActor): AdminScope {
    const { role } = actor.member;
    if (role !== "owner" && role !== "admin") {
      throw new Forbidden("Only the owner and admins can do this");
    }
    return new AdminScope(orm(database), actor);
  }
}

/** A scope for the install's own work. `reason` says what for. */
export function systemScope(database: Database, reason: string): SystemScope {
  return SystemScope.open(database, reason);
}

/** A scope for an owner or admin managing the install. Anyone else gets `Forbidden`. */
export function adminScope(database: Database, actor: ScopeActor): AdminScope {
  return AdminScope.open(database, actor);
}

/**
 * The query builder behind a system or admin scope, for data/core only. Asked
 * for writing, an admin scope with a read-only credential is refused.
 */
export function systemOrm(scope: SystemScope | AdminScope, access: "read" | "write"): Orm {
  if (scope instanceof SystemScope) return systemOrmOf(scope);
  if (access === "write" && scope.readOnly) {
    throw new Forbidden("A read-only credential cannot write");
  }
  return adminOrmOf(scope);
}
