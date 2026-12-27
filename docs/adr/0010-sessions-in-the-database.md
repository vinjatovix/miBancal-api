# ADR 0010: Sessions in the database

- **Status**: Accepted (2026-12-25)
- **Iteration**: [30c](../roadmap.md#iteration-30c-keep-the-sessions-in-the-database)
- **Module**: [auth.md §4](../spec/modules/auth.md#4-jwt--authentication-contract)

## Context

The API trusted a signed token without looking at the account, so nothing could close an open session. A stolen one survived a password change and could be renewed without limit. A removed administrator kept the role while renewing, and could grant it to themselves again. The only cut-off was a new signing key, which signed everybody out.

The account deletion had decided on purpose not to check the account on each request. This record reverses that decision.

## Decision

1. Each sign-in stores a session, and the token names it. The token stays signed, and its roles are for the client only.
2. Each request with a token reads its session and its account in one operation, on the primary, without a cache. The stored roles authorize it.
3. An account closes many sessions at once with a **generation**, a counter. A session stores the value that it read at the sign-in, and it is admitted only while both are equal. A password change exempts the session that makes it. The counter is raised in the same write as the change that causes it.
4. Signing out of one device marks its session as closed. A renewal is a conditional write that needs an open session.
5. A session ends 30 days after the sign-in, however often it is renewed. A TTL index removes the expired records.
6. The database copies hold no session.
7. If the database cannot be read, the answer is an error and never a sign-out.

## Consequences

- **Gained**: A password change, a sign-out, a deletion request and a role change apply at the next request.
- **Gained**: Closing costs one write, whatever the number of sessions, and a sign-in at the same moment leaves nothing open.
- **Gained**: A recovery opens nothing, without a manual step.
- **Cost**: One more read on each request with a token. While the database does not answer, nobody who is signed in is served.
- **Cost**: Everybody signs in again once, at the release and after a recovery.
- **Limit**: A return to a version without this check accepts the closed sessions again. The [runbook](../runbooks/production-observability.md#after-a-return-to-a-version-without-stored-sessions) says what to do.

## Alternatives considered

| Alternative                                               | Why it was rejected                                                                                                                            |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Read only the stored roles at each renewal**            | It corrects the roles up to 2 hours late, and closes no stolen session.                                                                        |
| **A list of revoked tokens**                              | It only knows the tokens that somebody revokes one by one. A password change would have to know all those of the account.                      |
| **Close each session in a transaction with the account**  | A sign-in that only inserts its session does not conflict with that transaction, so its session survives. The cost grows with the sessions.    |
| **Read the account again after storing the session**      | It fails when the transaction of the password change started before the sign-in and commits after that read.                                   |
| **Compare the time of the sign-in with the last closing** | Two processes do not share an exact clock.                                                                                                     |
| **A cache of the check**                                  | It delays a closing, which is the purpose of the change.                                                                                       |
| **Short tokens with a stored refresh token**              | A closing would wait for the token to expire, and the front end, which renews only while its tab is open, would sign people out after a pause. |
