# MODULE: AUTHENTICATION & IDENTITY (AUTH)

version: 1.6.0
source-spec: v1.5.0
status: stable

---

## 1. PURPOSE

This module defines the authentication, authorization, and identity system of MiBancal.

It specifies how users are identified, authorized, and how their user profile data is structured to support secure, scoped access across the application.

---

## 2. PROVIDERS

The system supports the following authentication providers:

- **local:** Standard email and password authentication. _(CURRENTLY IMPLEMENTED)_
- **google:** Stateless OAuth provider; the client sends a Google ID token (`idToken`) and the API verifies it against the single configured web client id. _(CURRENTLY IMPLEMENTED, [Iteration 27](../../roadmap.md#iteration-27-implement-stateless-google-oauth))_
- **github:** Stateless OAuth provider; the client sends an authorization `code` and a PKCE `codeVerifier`, and the API exchanges them server-side, reads the numeric user id and requires a primary verified email. _(CURRENTLY IMPLEMENTED, [Iteration 28](../../roadmap.md#iteration-28-implement-stateless-github-oauth))_
- **facebook:** Secondary OAuth provider. **`[TARGET STATE]`**

---

## 3. FEATURES & USE CASES

### 3.1 Currently Implemented Features

The current codebase in `@src/Contexts/Auth` implements:

- **`RegisterUserLocal`** (`POST /auth/register`, [Iteration 26](../../roadmap.md#iteration-26-implement-email-account-activation-flow)): every well-formed registration answers `202` with an empty body, whatever the email. Order: password rules and confirmation, then every other request rule (id, email, username), then the password is hashed (on every path), then a taken id (`409 "User with id <id> already exists"`), then the account of the email is looked up, then a taken username (`409 "Username already in use"`). The username `system` always counts as taken, because the application signs its own reminders with it (`RESERVED_USERNAME`). A username is taken by any other account, including an expired pending account of another email, an active account or a pending one with a valid link; the only holder that does not count is the replaceable pending account of the same email, which this registration replaces and whose username it keeps ([Iteration 26b](../../roadmap.md#iteration-26b-implement-password-reset-by-email); the check compares ids, as usernames and emails are unique). Then, by the email's account:
  - new email → a PENDING account (`emailValidated: false`, `local` method, one activation token) and the activation email;
  - ACTIVE account → nothing stored, the owner gets the "registration attempt" notice;
  - PENDING with a valid activation token → nothing stored, nothing sent;
  - PENDING whose token expired (or that never had one) → replaced in one transaction (`deleteIfReplaceable` + `create`), activation email for the new one; if it was activated or linked meanwhile, or the email was taken again after the delete, nothing is written and nothing is sent;
  - a duplicate-email race on insert (`create` → `emailTaken`) answers the same `202` with no email.
- **`ActivateAccount`** (`POST /auth/activate`, body `{ token }`, [Iteration 26](../../roadmap.md#iteration-26-implement-email-account-activation-flow)): hashes the token, finds the account by it, validates the email and removes the token in one write. Answers `204` with no body and no session token. Any token that cannot activate an account (unknown, expired, used, replaced, of another purpose, malformed, a session JWT) gets the same `400 { "message": "Invalid or expired token" }` (`InvalidEmailTokenException`), including the loser of two concurrent activations. Failed attempts count towards `authLimiter`.
- **`LoginUserLocal`:** verifies local email/password credentials and opens a stored session (§4.3), whose token it answers. After the password matches, an account whose email is not validated, or that asked to be deleted (§7.1), gets the same `401 "Invalid credentials"`, in every mode (§7). Every refusal costs one bcrypt comparison: a missing account, or one without a local password (Google only), runs `EncrypterTool.simulateCompare` against a hash of an unknown value built once with the configured cost, so response time does not reveal whether the email has an account.
- **`AuthenticateWithGoogle`:** stateless Google sign-in ([Iteration 27](../../roadmap.md#iteration-27-implement-stateless-google-oauth)). Behaviour:
  - **Token**: takes a Google ID token (`idToken`), never an authorization code, and stores nothing between requests. `GoogleIdTokenVerifierAdapter` receives the single web client id (`googleClientId`, from `GOOGLE_CLIENT_ID`) by injection, fetches Google's public keys (5 s timeout, cached by `google-auth-library`) and then checks signature, issuer (`accounts.google.com`), audience (only that client id) and expiry. Every untrusted token, and a token whose email Google does not mark as verified, gets `401 "Invalid Google token"`. If the keys cannot be fetched, the adapter throws `DomainServiceUnavailableException` and the answer is `503 "Google sign-in is temporarily unavailable"`; nothing is stored.
  - **Resolution**: by Google identity (`sub`) first, then by email, through the shared `ProviderUserResolver` (§3.5). A returning user gets a token with no write and no email, even when their Google email changed. An account waiting to be deleted (§7.1), found either way, gets the `401` with nothing linked or created; the same holds for GitHub. Linking to an account found by email follows `User.linkProvider` (§3.5); an email linked to another Google identity is a `401`. A link write that lost a race is retried once after reading the account again; a second loss is a `409`.
  - **Creation**: `User.registerWithProvider` (validated email, Google linked, no password, role `user`) stored with `AuthRepository.create` (insert only, never an upsert). The username is the email's local part reduced to `[a-z0-9]` (`user` if empty, padded with `user` to 4 characters, cut to 20); if taken or reserved (`system`), 3 variants with a random 4-digit suffix, then 1 with 8 random hex characters; if all 5 are taken, `409`. When `create` answers `emailTaken` or `providerTaken` (a concurrent first sign-in of the same person won), the account is resolved again once and its token returned; a second loss is a `409`.
  - **Storage guarantee**: the unique sparse index `users_auth_provider_user_id_unique` on `authMethods.providerUserId` keeps one provider identity on at most one account and serves `searchByProvider`. It is unique by value across providers; a per-provider compound index was evaluated in [Iteration 28](../../roadmap.md#iteration-28-implement-stateless-github-oauth) and not adopted (a compound multikey unique index over `authMethods` also indexes the `local` method as `(local, null)`, colliding across every account with a password, and MongoDB does not serve the `$elemMatch` lookup from it). A GitHub numeric id (short integer) and a Google `sub` (21 digits) never coincide in practice, so the value-only index is sufficient.
  - **Token**: the shared `SessionOpener` opens a stored session (§4.3), identical to a password or GitHub login (same key, lifetime and claims).
  - **Configuration and tests**: `GOOGLE_CLIENT_ID` is required in every mode; without it the application does not start. The production verifier has no test shortcut: acceptance tests register `FakeGoogleIdTokenVerifier` through the `overrides` option of `createAppContainer` / `AgroBackApp` (production passes none).
  - **Logs**: authentication logs (sign-in, registration, activation, password changes, provider links and creations) name the user by `userId`, never by username or email; a rejected token logs `warn "Google token rejected"` and a key fetch failure `error "Google public keys could not be fetched"` with the error name and code only. The token and the email are never logged.

- **`AuthenticateWithGithub`:** stateless GitHub sign-in ([Iteration 28](../../roadmap.md#iteration-28-implement-stateless-github-oauth)). Behaviour:
  - **Exchange**: takes an authorization `code` and the PKCE `codeVerifier`, never a token from the client. `GithubIdentityProviderAdapter` receives `githubClientId`, `githubClientSecret` and `githubRedirectUri` (from `GITHUB_CLIENT_ID` / `_SECRET` / `_REDIRECT_URI`) by injection, exchanges the code server-side (the client never sees the secret), then reads the numeric user id (`GET /user`) and the emails (`GET /user/emails`), requiring one that is **both primary and verified**. The short-lived access token is a local variable, used once and never stored or returned. Each call is bounded by a 5 s timeout.
  - **Refusal vs unavailability**: a code/verifier GitHub rejects, or an identity with no primary verified email, is `null` → the uniform `401 "Invalid GitHub authorization"`. An unreachable GitHub, a 5xx, a `429` or a secondary-rate-limit `403` throws `DomainServiceUnavailableException` → `503 "GitHub sign-in is temporarily unavailable"`. Nothing is stored on either path.
  - **Resolution, creation and token**: identical to Google's, through the shared `ProviderUserResolver` and `SessionOpener` (§3.5); the account is matched by the numeric id first (never the login name), then by email.
  - **Configuration and tests**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `GITHUB_REDIRECT_URI` are required in every mode; without them the application does not start. The production adapter has no test shortcut: acceptance tests register `FakeGithubIdentityProvider` through the `overrides` option (production passes none).
  - **Logs**: exchange and email-read failures are logged by shape only (error name/code or HTTP status); the code, verifier, access token and email are never logged.
- **`RefreshToken`** (`POST /auth/refresh`, [Iteration 30c](../../roadmap.md#iteration-30c-keep-the-sessions-in-the-database)): renews the session of the request and signs a token of that same session with the stored roles (§4.3). A removed or unvalidated account, one waiting to be deleted (§7.1), a session closed meanwhile and a token that already expires at the 30-day limit get the same `401 "Invalid token"` as a bad token.
- **`AuthenticateSession`:** decides every request with a Bearer token against the stored session and account (§4.2).
- **`SignOut`** (`POST /auth/logout`) and **`SignOutAll`** (`POST /auth/logout/all`): close the session of the request, or every session of the account (§4.3). Both answer `204` with no body.
- **`ForgotPassword`** (`POST /auth/password/forgot`, body `{ email }`, [Iteration 26b](../../roadmap.md#iteration-26b-implement-password-reset-by-email)): every well-formed email answers `202` with an empty body. The request only looks the account up; for an existing one, a background task issues a `passwordReset` token (30 minutes, replacing any previous one) and sends the reset email. Within 2 minutes of the last reset token nothing is issued or sent (`User.hasRecentResetToken`). If the token write loses a race (`stale`) no email is sent. An unknown email, or an account waiting to be deleted (§7.1), schedules nothing. Background failures are only logged (recipient domain and reason). Guarded by `passwordResetLimiter`.
- **`ResetPassword`** (`POST /auth/password/reset`, body `{ token, password, repeatPassword }`, [Iteration 26b](../../roadmap.md#iteration-26b-implement-password-reset-by-email)): checks the password rules and the confirmation first, so a password `400` leaves the token usable; then finds the account by the token hash and applies `User.resetPassword`: stores the new hash (adding the `local` auth method if missing, keeping linked providers), sets `emailValidated: true`, removes the reset token and any activation token, and closes every session of the account (§4.3), in one write. If another change of the account is stored meanwhile, it searches by the token again and repeats, at most 3 times, and then answers `409`. Answers `204` with no body and no session token, and emails the "password changed" notice. Any token that cannot reset (unknown, used, expired, replaced, an activation token, the loser of a concurrent reset, whose token is already used) gets `400 { "message": "Invalid or expired token" }`. Failed attempts count towards `authLimiter`.
- **`UpdatePasswordLocal`:** safely updates a user's password through `User.changePassword`, verifying the old password matches first, and closes every other session of the account in the same write (§4.3). A missing account or a session that the account no longer admits gets the usual `401`; a concurrent change of the same account is a `409`.

`GET /auth/validate/:token` and `ValidateMail` were removed in [Iteration 26](../../roadmap.md#iteration-26-implement-email-account-activation-flow). `POST /auth/register` uses `registrationLimiter` and `POST /auth/password/forgot` uses `passwordResetLimiter`; both count every request (5 per IP every 15 minutes) because every request answers the same success and may send an email.

### 3.2 Planned Features

- **Stateless OAuth Multi-provider:** Facebook sign-in, reusing the shared user-resolution step (§3.5) that Google and GitHub already share. **`[TARGET STATE]`**

### 3.3 Request Validation _(CURRENTLY IMPLEMENTED)_

Auth routes validate input with Zod through `validateRequest` (validation.md §3.2–§3.3); schemas live in `src/apps/agroApi/controllers/Auth/requestSchemas.ts`. Every route below also declares an empty strict `query`, so any query parameter gets `"Unknown field"`, and any body field not listed gets `"Unknown field"` too. Field order is the order of the error keys.

| Route                        | Validated input                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register`        | body `id` (RFC UUID), `email` (email), `username` (string), `password` and `repeatPassword` (strings, must match) |
| `POST /auth/login`           | body `email` (email), `password` (string)                                                                         |
| `POST /auth/google`          | body `idToken` (string)                                                                                           |
| `POST /auth/github`          | body `code` (string), `codeVerifier` (string); unknown fields rejected                                            |
| `POST /auth/activate`        | body `token` (string, 1 to 512 characters)                                                                        |
| `POST /auth/password/forgot` | body `email` (email)                                                                                              |
| `POST /auth/password/reset`  | body `token` (string, 1 to 512 characters), `password` and `repeatPassword` (strings, must match)                 |
| `POST /auth/update`          | body `password` and `repeatPassword` (strings, must match), `oldPassword` (string)                                |
| `POST /auth/refresh`         | no client input, no schema                                                                                        |
| `POST /auth/logout`          | no body, or an empty one                                                                                          |
| `POST /auth/logout/all`      | no body, or an empty one                                                                                          |

- **Strength rule** lives only in the domain value object `PlainPassword`: 8 to 64 characters (counted in code points, so an emoji is one) and at most 72 bytes in UTF-8, because bcrypt ignores every byte after the 72nd, with at least one uppercase letter, one lowercase letter, one digit and one non-alphanumeric character (ASCII letters and digits; anything else, such as `ñ` or a space, counts as the special character). `RegisterUserLocal`, `UpdatePasswordLocal` and `ResetPassword` build it before any repository lookup, so a weak password is always a `400` with a top-level `message` (e.g. `"<PlainPassword> must include at least one digit"`), never a `409` or `401`. The schemas only check that both fields are strings.
- **Match rule:** `"Passwords do not match"` under `repeatPassword`, reported together with other field errors. The use cases check it again with the same text and answer `400` (`InvalidArgumentException`) if called without the schema. A new password equal to the old one is also a `400` (`"New password must be different from old password"`), checked after the old password is verified.
- **Stricter formats:** `email` uses Zod's email format and `id` an RFC UUID (version and variant digits checked). Examples now answered `400`: email `a!b@example.com`, id `12345678-1234-1234-1234-123456789012`. The domain value object `Email` uses the same pattern as Zod, so any entry point (not only HTTP) rejects the same addresses; `User.fromPrimitives` builds `Email` too, so a stored user whose email no longer matches can no longer be loaded.
- No message contains the submitted value.

### 3.4 Mailer Infrastructure _(CURRENTLY IMPLEMENTED, [Iteration 25](../../roadmap.md#iteration-25-implement-mailer-port-and-local-bypass))_

- **Port:** `Mailer.send(message: EmailMessage): Promise<MailReceipt>` (`src/Contexts/shared/application/mailer`), injected as `mailer`. `EmailMessage.create({ to, subject, text, html? })` validates before any channel is used: `to` follows the shared `Email` rules, `subject` is trimmed, non-empty and has no line breaks, `text` is non-empty, `html` is optional but non-empty when present. Violations throw `InvalidArgumentException` with one entry per field.
- **Channels, picked once at start-up from `NODE_ENV` and `RESEND_API_KEY`** (`src/Contexts/shared/infrastructure/mailer/createMailer.ts`):

  | `NODE_ENV`    | `RESEND_API_KEY` | Channel                                                      |
  | ------------- | ---------------- | ------------------------------------------------------------ |
  | `test`        | any              | `InMemoryMailer`: records messages, never leaves the process |
  | `development` | empty            | `ConsoleMailer`: logs `[SIMULATED EMAIL]`, sends nothing     |
  | `development` | set              | `ResendMailer`: real delivery, with a start-up warning       |
  | `production`  | any              | `ResendMailer`: real delivery                                |
  | anything else | any              | start-up fails                                               |

- **Simulated email and masking:** the development console shows each simulated email in full (recipient, subject, text, HTML and its one-time links). This is the only exception to [masking](observability-pipeline.md#4-boundary-rules-critical): the JSON console of deployed processes and the OTLP export receive only the event and `recipientDomain`.

- **Settings:** `RESEND_API_KEY` (secret), `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME` (optional, sent quoted as `"Name" <address>`), `MAIL_SEND_TIMEOUT_MS` (default 5000, 1–10000). They are checked only when the real channel is selected: a missing key or sender, a malformed sender, a name with line breaks or an out-of-range time-out stops start-up with an error that names the variable, never its value.
- **Failures:** `ResendMailer` rejects with `MailDeliveryException` and a `reason`: `unauthorized` (401/403), `rateLimited` (429), `rejected` (other 4xx), `unavailable` (5xx or network error), `timeout`. It is not mapped to an HTTP status yet. A `2xx` whose body cannot be read still resolves (without id). A `timeout` or network failure does not prove the message was not delivered, so a retry may send it twice. `ResendMailer` logs carry the recipient's domain, the provider id or status, never the API key or the body. `ConsoleMailer` shows the whole message on the development console only (the developer needs its links).
- **Acceptance tests:** `settledMailbox()` (`tests/apps/agroApi/features/step_definitions/utils/mailbox.ts`) waits for the application's `BackgroundTasks.idle()` and returns its `InMemoryMailer` (`sentMessages()`, `clear()`); steps that read mail use it, and the Cucumber `Before` hook clears it for every scenario.

### 3.4.1 Account Emails _(CURRENTLY IMPLEMENTED, [Iteration 26](../../roadmap.md#iteration-26-implement-email-account-activation-flow))_

Built by `MailerAccountNotifier` (`src/Contexts/Auth/application/notifications`), Spanish only, with `text` and a minimal `html`. None contains a password; only the activation and password reset emails contain a token, and only inside the link's fragment.

| Kind                  | Sent when                                                    | Subject                                         |
| --------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| `activation`          | Registration creates or replaces a pending account           | `Activa tu cuenta de MiBancal`                  |
| `registrationAttempt` | Registration with the email of an ACTIVE account             | `Alguien ha intentado registrarse con tu email` |
| `providerLinked`      | A provider sign-in links an ACTIVE account                   | `Se ha vinculado <Proveedor> a tu cuenta`       |
| `passwordReset`       | A reset is requested for an existing account (Iteration 26b) | `Restablece tu contraseña de MiBancal`          |
| `passwordChanged`     | A password reset is completed (Iteration 26b)                | `Tu contraseña de MiBancal ha sido cambiada`    |

- **Links:** `${FRONTEND_BASE_URL}/activate#token=<token>` and `${FRONTEND_BASE_URL}/reset-password#token=<token>` (valid 30 minutes, said in the email, which also tells whoever did not ask for it to ignore it). `FRONTEND_BASE_URL` is a required URL setting (one trailing `/` dropped); a missing or malformed value stops start-up in every mode. Fragments never reach servers, proxies or `Referer`.
- **Activation token:** 32 random bytes as base64url (43 characters) from `OneTimeTokenTool` (`node:crypto`), valid 24 hours, single use. The account stores only `SHA-256(token)` in hex inside `emailTokens: [{ purpose, tokenHash, expiresAt }]` (absent when empty, never `[]` or `null`; at most one token per purpose; `passwordReset` tokens are built the same way and live 30 minutes). Unique partial index `users_email_token_hash_unique` on `emailTokens.tokenHash` (migration `20261016120000-create-users-email-token-index`).
- **Background sending:** the notifier builds the message at once and hands `mailer.send` to `BackgroundTasks` (`InProcessBackgroundTasks`): no request waits for the mailer. A failure is logged at `warn` as `Account email <kind> to <recipient domain> failed: <reason>` (`MailDeliveryException.reason` or the error class name), never the address, token, link or body. The HTTP server stop waits for pending sends up to `MAIL_SEND_TIMEOUT_MS`. An email in flight is lost if the process crashes (accepted; no queue).

### 3.5 Account Linking and Pre-Hijacking Protection _(CURRENTLY IMPLEMENTED, [Iteration 26](../../roadmap.md#iteration-26-implement-email-account-activation-flow))_

One person has one `User`, whatever the ways they sign in: each one is an entry in `authMethods` (`local` with a password hash, or a provider with its `providerUserId`). An OAuth sign-in finds the user by provider id first, then by email, and links or creates the account.

**The risk.** An attacker registers locally with the victim's email and a password of their own. They cannot open the activation link, so the account stays unvalidated. Before Iteration 26, when the victim later signed in with Google, Google was linked to that account and the attacker's password kept working.

**Rules**, owned by `User.linkProvider` (outcomes `alreadyLinked`, `securedPendingAccount`, `linkedToActiveAccount`) so every OAuth provider reuses them:

1. **No session before validation.** `LoginUserLocal` and `RefreshToken` refuse a user whose `emailValidated` is false, in every mode (§7). The answer is the one of wrong credentials in the first and the one of a bad token in the second, so it does not reveal the account.
2. **Linking to an unvalidated account removes its password.** The provider has just proved who owns the email; whoever chose the password did not. The `local` auth method and the stored hash are removed (unset, never stored as `null`) in the same write that links the provider and validates the email.
3. **Linking to a validated account keeps the existing sign-in methods and tells the owner.** The owner gets an email naming the provider that was linked, so a link they did not expect is visible. The notice uses one reusable, method-agnostic wording ("Tus accesos anteriores siguen funcionando como hasta ahora.") that never mentions a password and never names which methods the account holds, so it is correct and reveals nothing for a password, Google-only or any account.
4. **A pending account cannot hold an email forever.** A registration with the email of an unvalidated account whose activation token has expired replaces that account. While the token is valid, the registration gets the same answer as any other (no account enumeration, §3.2) and nothing changes.
5. **The activation email** tells whoever did not create the account not to open the link: opening it would validate an account whose password someone else chose.

A user whose password was removed by rule 2 signs in through the provider only, until they set a new one with the password reset (`ResetPassword`, §3.1, [Iteration 26b](../../roadmap.md#iteration-26b-implement-password-reset-by-email)). A reset also validates the email, so the real owner of a pre-hijacked account takes it back with it.

**Open sessions.** Linking a provider closes no session: those that the account already had stay open (decided on 2026-12-25, [Iteration 30c](../../roadmap.md#iteration-30c-keep-the-sessions-in-the-database)). Whoever suspects a stolen one signs out of all devices or resets the password by email (§4.3).

### 3.6 Terms Acceptance at Sign-Up _(CURRENTLY IMPLEMENTED, [Iteration 93](../../roadmap.md#iteration-93-record-terms-acceptance-at-sign-up))_

Every account created from now on keeps which version of the terms of use its owner accepted, and when.

- **Request field.** `POST /auth/register`, `POST /auth/google` and `POST /auth/github` require `acceptedTermsVersion` on every call. The GitHub body stays strict, so front end and back end deploy together.
- **Check order.** The request schema (Zod) checks only the shape: a non-empty string. The equality with the published version is a business rule in the application service `TermsOfUse.ensureCurrent`, the first step of `RegisterUserLocal`, `AuthenticateWithGoogle` and `AuthenticateWithGithub`: it runs before any account lookup and before the password hash, Google's token check or GitHub's code exchange. A wrong version is a `400` with `The accepted terms version is not the current one`, the same whatever the email, and a GitHub `code` is not used up by it. The comparison is exact: no trimming, no case change.
- **Configuration.** `TERMS_VERSION` holds the published version. It is opaque (no format is imposed), required, and has no default: the application refuses to start when it is unset or empty. Set it in every environment (local `.env`, dev, prod) before deploying the version that requires it, and deploy the front end at the same time.
- **Record.** `User.register` and `User.registerWithProvider` take the version and store `termsAcceptance { version, acceptedAt }` with `acceptedAt` equal to `metadata.createdAt`; the client never sends a date. It is stored only when the account is created: replacing an expired pending registration stores the new registration's acceptance, while signing in to an existing account, linking a provider to it, or the retry after a lost creation race store nothing. No other method of the aggregate sets, replaces or removes it.
- **Write-only.** No response and no session token carries it: the user views (`userResponse.ts`) and the token claims (`SessionTokenSigner`) pick their fields by hand, and acceptance tests check that profile, lookup and role answers hold exactly their fields. The personal data export (§3.7) is the only answer that includes it, since it is the user's own data.
- **Existing accounts** keep no `termsAcceptance` (the key is absent, never `null`); there is no migration and no backfill, since a date made up afterwards would have no legal value. No IP address or user agent is stored.

### 3.7 Personal Data Export _(CURRENTLY IMPLEMENTED, [Iteration 92](../../roadmap.md#iteration-92-implement-personal-data-export-gdpr-right-to-portability))_

`GET /api/v1/users/me/export` (authenticated, no query and no body) returns, as one JSON document, everything the app holds about the requester (GDPR Art. 20). It is computed on every request and never stored. The user id comes from the session only: there is no way to export another user's data.

- **Where it lives.** A small bounded context, `src/Contexts/PersonalData`, that depends only on the repository interfaces of Auth and Agro; nothing depends on it. The `ExportPersonalData` use case reads the account (`AuthRepository.searchById`, a missing account is a `404`) and the nine kinds of records in parallel, each once. With the username of the account it then reads what the user did in the gardens of others, and it asks the catalog for plant names once.
- **Document.** `exportedAt` (UTC, from the injected clock), `formatVersion` (`1`, raised on any breaking change), `account`, and one array per kind, always present (`[]` when empty): `locations`, `beds`, `crops`, `seedLots`, `greenhouses`, `reminders`, `cultivationLogEntries`, `bookmarks`, `plantLikes`, the four sections of shared locations and the two of work in the gardens of others below.
  - `account`: `id`, `email`, `username`, `emailValidated`, `signInMethods` (`{ provider, linkedAt }` only), `roles`, `createdAt`, `updatedAt`, and `termsAcceptance { version, acceptedAt }` when the account has one (§3.6). An account that waits to be erased cannot export: its sessions are closed (§7.1).
  - Every state is exported: deleted gardens and beds carry `status: deleted` and `deletedAt` (beds store a boolean `deleted`; the export names it like gardens), crops export `sownHere: true` when confirmed (omitted otherwise), ended crops keep `instanceStatus`, `endReason`, `endedAt` and `removedAt`, reminders keep their status and resolution fields. After a handover to another person ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)), the giver exports the closed bed and crops (`endReason: handed_over`), and the new owner exports the new ones. Only a crop that arrived has `arrival { arrivedAt, sownAtEstimated? }`.
  - Records keep their own `id` and the ids that link them to the user's other records (`locationId`, `bedId`, `plantInstanceIds`, transplant beds and locations); ids that no longer resolve are exported as stored.
  - Bookmarks and likes are flattened to `{ plant, bookmarkedAt }` and `{ plant, likedAt }`.
  - Each section is ordered by creation time, then id (bookmarks by `bookmarkedAt`, likes by `likedAt`, then plant id; cultivation log entries by `date`, `recordedAt`, then id), so two exports of unchanged data are equal.
  - A cultivation log entry for a set of crops, the automatic kinds (`sowing`, `seedlingPlanting`, `thinning`, `prickingOut`) included, comes once, with all its crops in `plantInstanceIds`, in both sections of the log.
  - The name of the nursery comes in `boughtSeedling.nursery` of the crop and in `details.nursery` of its `seedlingPlanting` entry, in both sections of the log.
- **Shared locations.** Four sections cover both sides of [location sharing](location-sharing.md):
  - `sharedLocations`, for an editor: `locationId`, `name`, `ownerUsername`, `permission` and `since`. The content of the garden and the lots of its owner are not exported.
  - `receivedInvitations`: `id`, `locationName`, `invitedBy`, `status`, `sentAt` and `expiresAt`, declined ones included and expired ones left out.
  - `locationEditors`, for an owner: `locationId`, `username`, `permission` and `since`.
  - `invitedEmails`, for an owner: `locationId`, `email`, `sentAt` and `expiresAt`. No field tells whether the email has an account or declined. The instants of the last invitation requests are an operational limit and are not exported.
- **Work in the gardens of others** ([Iteration 94b](../../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts)). Two sections, found by the username of the account. They do not depend on current access, and a record leaves them when its owner deletes it or erases their account:
  - `sharedCultivationLogEntries`: the entries that the user recorded, the arrivals of what they handed over included, with the fields of `cultivationLogEntries` except `bedName`, `locationId`, `locationName`, `originBedName`, `originLocationId` and `originLocationName`.
  - `sharedReminders`: the reminders that the user created, as they are now. `notes` is present only while the user wrote the current ones, and `dismissedReason` only if the user made the last change. They include those that followed their crops to another bed and those separated from them, with the ids of their current bed and crops, also when the user can no longer open them ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations)).
  - **Exception: the nursery** (decided on 2027-01-01, [Iteration 72j](../../roadmap.md#iteration-72j-record-the-planting-of-bought-seedlings)). A `seedlingPlanting` of `sharedCultivationLogEntries` always holds `details.nursery`, also when another person wrote the name and when the user can no longer open the garden. The name is part of the entry of the work that the user did, the entry is exported whole, and the log does not store who wrote each name. The notes and the reasons of `sharedReminders` keep their rule.
  - No entry of these sections names the garden, a bed or another person, unless the free text of a note or a nursery does. The owner exports everything of their garden, whoever created it, without the author.
- **Catalog plants by reference.** Crops, seed lots, bookmarks, likes and the cultivation log entries that name a species (as `plant`, only on a bed entry, [cultivation-logs.md](cultivation-logs.md) §5.2) name their plant as `{ id, name, scientificName }`, resolved through the `PlantNameReader` port (implemented by the plant read repository, one `$in` query over the distinct plant ids, any status, so a soft-deleted plant keeps its names). An id the catalog no longer holds is exported with the `id` only. No other catalog field is copied.
- **Fields never exported.** Each field is picked by hand (an allowlist, never a copy of the stored record minus some keys), so a field added later stays out until someone adds it on purpose. Never present at any depth: `password`, `emailTokens`, `providerUserId`, `version` (the document version; the only `version` key is the one of the accepted terms, `account.termsAcceptance.version`), `sowingsRevision`, `userId`, `createdBy`, `updatedBy`, `recordedBy`, `notesByOther`. Optional values the record does not hold are left out; `null` is never written.
- **Headers.** `Content-Disposition: attachment; filename="agro-data-export-YYYY-MM-DD.json"` (the UTC day of `exportedAt`, no personal data in the name), `Cache-Control: no-store`, and no `ETag`: it is a computed read with no stored version. CORS exposes `Content-Disposition` next to `ETag`, so a browser client can read the file name.
- **Not exported.** Application logs and the event outbox are operational records, not data the user provided, and so are the stored sessions, which expire by themselves (§4.3); logs expire after 14 days and outbox events after 90 days (§7.1).
- **Inventory of personal data.** `ERASABLE_RECORD_KINDS` (`PersonalData/domain`) lists every kind: the nine of `USER_OWNED_RECORD_KINDS`, with one section of the document each, the four of location sharing (`sentInvitations`, `grantedAccesses`, `heldAccesses`, `invitationQuota`) and `sessions`, erased but not exported. `PERSONAL_DATA_INVENTORY` (`PersonalData/infrastructure`) maps each kind to its collection and to the field that names the account: `userId`, `ownerId`, `editorId` or `_id`. `INVITED_ACCOUNT_LINK` adds `invitation.accountId`. A kind added to `USER_OWNED_RECORD_KINDS` does not compile until the export fills it. An acceptance scenario on the fully migrated database checks that every collection with an index led by `userId`, `ownerId`, `editorId` or `invitation.accountId` is in the inventory for that field, and that every collection of the inventory exists. Account deletion (§7.1) erases by this same map.
- **Cost.** Seventeen indexed queries per export (account, nine kinds led by `userId`, four reads of shared locations, two of work in the gardens of others by its author, one name lookup by `_id`), and for a user with shared locations one read of usernames and one of locations per owner; no pagination, since a home garden holds hundreds to a few thousand records.

---

## 4. JWT & AUTHENTICATION CONTRACT

Each sign-in opens a session in the database and answers a JSON Web Token (JWT) that names it, signed with HMAC SHA-256 (`HS256`). The token proves who sends the request; the stored session and account decide whether it is served and with which roles. Reasons in [ADR 0010](../../adr/0010-sessions-in-the-database.md).

### 4.1 Token Payload Schema _(CURRENTLY IMPLEMENTED)_

The JWT payload is strictly **lightweight**, containing only the session, the minimal essential user identity and the roles. It does **not** embed variable user profile attributes (such as `postalCode`, `country`, or `hemisphere`), preventing header size bloat (avoiding 431 errors) and ensuring real-time data consistency.

The serialized payload contains exactly:

```json
{
  "sid": "string (UUID)",
  "id": "string (UUID)",
  "email": "string (email)",
  "username": "string",
  "roles": ["string"],
  "iat": 0,
  "exp": 0
}
```

_Where:_

- **`sid`:** The id of the stored session. A token without it, as those issued before [Iteration 30c](../../roadmap.md#iteration-30c-keep-the-sessions-in-the-database), gets the usual `401`.
- **`email`, `username` and `roles`:** For the client only. The API reads the stored values.
- **`exp` (Expiration):** The expiry of the session when the token was issued. A token can stop working before it.

### 4.2 Check of Each Request (`res.locals`) _(CURRENTLY IMPLEMENTED)_

`auth` and `optionalAuth` share one check, `AuthenticateSession`. The second one differs only without an `Authorization` header: the request is served as anonymous. The check verifies the token and reads the session and its account in one aggregation by `_id`, on the primary and without a cache, so a change applies at the next request. The middleware leaves:

```ts
res.locals.user = {
  id: string;         // stored account
  email: string;
  username: string;
  roles: string[];    // stored roles, never those of the token
};
res.locals.session = {
  id: string;
  tokenExpiresAt: Date;
};
```

Every refusal is the same `401 { "message": "Invalid token" }`. Only the log entry `Authentication rejected` tells the reason, the first that applies: `invalid_token`, `token_without_session`, `session_not_found` (also a session of another account), `session_expired`, `session_closed` (signed out, closed by the account, or the account waits for deletion) or `account_not_found`.

If the check fails, because the database does not answer or a stored value cannot be read, the answer is `500` and the entry `Authentication failed unexpectedly`. It is never a `401`, which a client takes for a sign-out, and the request is never served.

### 4.3 Stored Sessions _(CURRENTLY IMPLEMENTED, [Iteration 30c](../../roadmap.md#iteration-30c-keep-the-sessions-in-the-database))_

`UserSession` (collection `user_sessions`) holds `userId`, `generation`, `openedAt`, `expiresAt` and, once signed out, `closedAt`. It holds no token, address or device. An account can have any number of sessions.

- **Lifetime.** A session lasts `JWT_DEFAULT_DURATION` (2 hours by default) and each renewal gives that time again, up to 30 days after the sign-in. The renewal is refused only when the token presented already expires at that limit, so two tabs that renew in the same second are both served. MongoDB removes the expired records by itself (TTL index).
- **Closing one session.** `POST /auth/logout` sets `closedAt`. The renewal is a conditional write that needs an open session, so a sign-out wins whatever the order.
- **Closing several at once.** The account holds `sessionGeneration`, a counter, and each session the value that its account had at the sign-in. An account admits a session with the same number, and the one that the last password change exempted. Raising the counter closes the rest in the same write as the change itself, and a sign-in that read the account before that write stays closed.
- **Real time.** Sessions use `sessionClock`, not the injected `clock`, because the signature of the token and the TTL index follow the real time.

| Event                                                  | Sessions closed                |
| ------------------------------------------------------ | ------------------------------ |
| `POST /auth/logout`                                    | The one of the request         |
| `POST /auth/logout/all`                                | All                            |
| Password change                                        | All but the one of the request |
| Password reset, deletion request                       | All                            |
| `recovery:cancel-passwords`, `recovery:mark-deletions` | All those of each account      |
| Role change, provider linked, profile change           | None                           |

A password change keeps the session of the request open for every copy of its token, so it does not put out whoever copied that token. A reset and `POST /auth/logout/all` do.

Neither sign-out asks for the password. Signing out of a session already closed or expired gets the usual `401`. `POST /auth/logout/all`, a reset and a deletion request that meet another change of the account repeat, at most 3 times, and then answer `409` with nothing stored (`changeAccountWithRetry`). The log entries are `Signed out` and `Sessions closed`, by user id only, the second one with its `cause`.

---

## 5. LOCATION & HEMISPHERE CONFIGURATION — MOVED TO THE `Location` MODULE _(CURRENTLY IMPLEMENTED)_

As of [Iteration 29](../../roadmap.md#iteration-29-user-locations-aggregate-and-bed-climate-snapshot), the `User` aggregate carries **no geographic state**: no `postalCode`, `country`, `timezone` or `hemisphere` field, getter, or resolution logic. A user can own several named `Location` documents (collection `locations`), each with its own optional geography; see **Module: Location (location.md)** for the aggregate, CRUD contract and uniqueness rules.

`GetUserProfile`/`UpdateUserProfile` and their `/users/profile` routes are retained, but expose/accept identity and roles only (`id`, `username`, `email`, `roles`). `UpdateUserProfile` currently has no editable field (the body is always `{}`); the plumbing stays so a future non-geographic field has somewhere to land.

`GET /users/profile` and `GET /users/lookup` send `Cache-Control: no-store` next to their `ETag`. The tag only holds the account's version, and the same URL can name another account: the profile depends on the token, and an email can be registered again after its activation expired. A stored copy revalidated with that tag could show one account's data as another's.

`CreateBed` accepts an optional `locationId`: when present, it resolves an owned active `Location` and copies its provided geographic fields into the `Bed` document as a static, immutable snapshot (see **Module: Bed (bed.md)**). The `User` aggregate is never consulted for this — `Location` is the single source of truth.

---

## 6. ROLES & AUTHORIZATION

### 6.1 Supported Roles

- **admin:** Full system access, including catalog management, user management, and system administration. _(CURRENTLY IMPLEMENTED)_
- **collaborator:** Read-write access to shared botanical datasets (including Plants, Families, Anomalies, and GardenInputs) but restricted from system administration and user management. **`[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`** (Note: `UserRoles.ts` currently restricts values to `admin` and `user`).
- **user:** Standard user, restricted to managing their own Bed, PlantInstance, Event, and SeedLot records. _(CURRENTLY IMPLEMENTED)_

---

## 7. BOUNDARY RULES

- **No Shared State:** The authentication session state (specifically, the JWT payload) MUST NOT carry any business-oriented or operational properties (e.g., `postalCode`, `country`, `latitude`, `longitude`, or `hemisphere`) — geography lives on `Location` (see location.md), never on `User` or the token.
- **No Direct Domain Exposure:** Authentication primitives are mapped to domain-specific Value Objects and branded types (`Email`, `UserId`, etc.) only at the boundary level.
- **Audit Metadata Ownership:** every User change goes through a `User` method (`register`, `activate`, `issueEmailToken`, `changePassword`, `linkProvider`, `closeSessions`) that refreshes `updatedAt`/`updatedBy` in memory with one timestamp, the actor being the account's own username. `UserPatch` was removed. The use case keeps `before = user.toPrimitives()`, calls the method and passes both states to `AuthRepository.update(before, after)`, which writes the top-level diff (`$set`, `$unset` for removed fields, `metadata` field by field as given) and never adds audit data (persistence.md, Metadata Ownership).
- **Concurrent writes without a version:** User has no `version` / `If-Match`. `update(before, after)` is a compare-and-set: it only matches while every changed field (except `metadata`) still holds its `before` value (`$exists: false` when it was absent), and answers `written`, `unchanged` or `stale`. Two activations with the same token: the first writes, the second is `stale` and gets the uniform `400`.
- **Validated Email in Every Mode:** login and refresh require a validated email in every mode, `development` included (`User.canStartSession()`). There is no bypass: locally, the console mailer prints the activation link, so a developer activates the account like any user.

### 7.1 Account Deletion & Right to be Forgotten (GDPR) _(CURRENTLY IMPLEMENTED, [Iteration 91](../../roadmap.md#iteration-91-implement-account-deletion--right-to-be-forgotten-gdpr))_

While the agricultural lifecycle uses soft delete to keep botanical history, the account lifecycle follows the GDPR right to be forgotten (Art. 17): the account and everything it owns are hard-deleted, with no way back. Its work in the gardens of other people stays with them, without its name.

- **Request.** `DELETE /api/v1/users/me` (authenticated, no query and no body) calls `RequestAccountDeletion`, which records the request through `User.requestDeletion(at)` (an optional `deletionRequestedAt`, set from the injected clock) and answers `202` with no body. The erasure itself runs later, in the worker. The same write closes every session of the account, the one of the request included, so a second request gets the usual `401` and the first time stays. If another change of the account is stored at the same moment, the request is repeated instead of lost; after 3 attempts it is a `409`. There is no way to cancel a request. The request is logged by user id only. The account can no longer export its data (§3.7), so a person who wants a copy asks for it before.
- **Refusals while pending.** `User.isPendingDeletion()` makes `canStartSession()` false, so password login and refresh answer the same uniform `401` as other blocked accounts (§3.1). Google and GitHub sign-in refuse an account found by provider or by email with their own `401` before any link or creation, so no second account is made for the same email. A forgotten-password request for it is treated like an unknown email.
- **Waiting out the sessions.** The sessions close with the request, but a request that passed its check just before can still be writing. The erasure keeps waiting until `deletionRequestedAt` is older than the session lifetime (`JWT_DEFAULT_DURATION`, read by the worker too) plus a 1-minute margin for clock drift between processes. The margin is far longer than any request, and it also covers a return to a version that does not check the sessions. `JWT_DEFAULT_DURATION` must be a positive integer followed by `s`, `m`, `h` or `d` (default `2h`); any other form stops the API and the worker at start-up, so both always agree on the lifetime.
- **Erasure.** `EraseDueAccounts` (`PersonalData/application/services`) runs in the worker every `CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS` (default one hour, must be above zero), through the same `PeriodicTask` runner as the reconciliation sweep: a tick is skipped while the previous run is still going, and stopping the worker waits for the run in progress. Each run:
  - reads up to 100 due account ids, oldest request first (`AuthRepository.findIdsDueForErasure`, served by the partial index `users_deletionRequestedAt`); a full page is logged as a warning and the rest waits for the next run;
  - handles accounts one after another; a failure on one is logged and the run goes on with the next;
  - for each kind of `ERASABLE_RECORD_KINDS`, in order, deletes the records in batches of 100, each batch in its own short transaction (`OwnedRecordsEraser.eraseBatch`, selected only by the field that names the account), until a batch comes back short. The emails the account invited go first and the accesses to its locations second, so nobody can accept an invitation once the accesses are gone;
  - when a batch deletes plant likes, decrements `likesCount` of each liked plant in the same transaction (`PlantLikesCounterRepository.decrementMany`, never below zero), so the public count stays right without one event per deleted like;
  - removes `invitation` from the emails that others invited and that point to the account (`detachInvitations`). The entry, its email and its dates stay with its owner;
  - replaces the username with the mark `deleted-account-holder` in `metadata.createdBy` and `metadata.updatedBy` of `locations`, `greenhouses`, `beds`, `plant_instances` and `reminders`, and in `recordedBy` of `cultivation_log_entries` (`AuthorEraser`), deleted records included. Each changed record raises its version by one (an entry of the log has none until then, which counts as `0`) and keeps its dates, so an edit that read the old name is refused instead of writing it back. The mark is longer than any username, so nobody can register it;
  - keeps the account until the next run if this one ended the access of an editor, because a request of that editor could still be writing (`Account kept: access of editors just ended`);
  - checks that nothing is left, neither a record nor a name (`holdsAny`, `namesAny`); if a record was written during the erasure, the account is kept and the next run finishes it;
  - last, deletes the `User` document only if it is still due (`deleteIfDueForErasure`); the email and username can then be registered again, by anyone.
  - No domain event is published per deleted record: every owner-scoped collection is purged, so no consumer is left to keep in sync. The run logs the counts and the account ids, never an email or a username.
- **Resumable.** A crash leaves the account still due; the next run deletes what is left, kind by kind, without failing on what is already gone.
- **Records that name the user and are not deleted.**
  - **Application logs** are kept 14 days, the retention of the managed Grafana stack ([observability-pipeline.md §4](observability-pipeline.md#4-boundary-rules-critical)); that is within the 90-day erasure deadline, which is a maximum. No log is written to files or to MongoDB any more; the old `logs` collection was dropped by migration `20261215230000-drop-logs-collection`, and its entries cannot be restored.
  - **Stored change events** expire 90 days after they were stored, delivered or not (TTL index `outbox_createdAt_ttl`, event-bus.md). The `bed.deleted` payload carries the username of whoever deleted the bed, so no event may outlive the 90-day erasure deadline. The Kafka topic keeps its own copy for between 7 and about 14 days after the event is sent, because it deletes whole segments ([event-bus.md §3.3](event-bus.md)). **Accepted exception (decision of the owner, 2026-12-24):** an event that was stuck in the outbox for almost 90 days and sent late can keep that username in the broker for about 14 days after the deadline, and about 28 in the worst case, when the event also went to the dead-letter topic. Each manual replay from that topic adds a new copy of about 14 days. It needs an event stuck for more than two months in spite of an alert that fires after 5 minutes, and a deletion request in the days after the event.
  - **Encrypted backups.** The production database is copied once a day, and each copy is deleted at about 30 days ([persistence.md §5.10](persistence.md#510-backups-and-recovery)). For the privacy policy: _"After your account is deleted, your data can remain in our encrypted backup copies for up to about 30 days. We use these copies only to recover the service after a serious failure, and they are then deleted automatically."_
    - The copies hold only the change events not yet delivered. A delivered event can name the user, so it stays out.
    - After a recovery from a copy, the accounts whose deletion was requested later are marked again with `MarkAccountsForDeletion` (`npm run recovery:mark-deletions`), before the application opens. It uses the same `User.requestDeletion(at)`, so the erasure above deletes them.
  - **Work in the gardens of others.** What an editor created or changed stays with the owner of the garden under the neutral mark, also in gardens that the editor had already left.
  - **Catalog authorship** (`metadata.createdBy` / `metadata.updatedBy` on `plants`, `anomalies`, `garden_inputs`, `families`, `plant_relations`) is left as it is: only the administrator and, at most, a trusted collaborator write the catalog, and neither is expected to delete their account. If one ever did, their username would stay as author and, once freed, could be registered by someone else; an accepted risk, to be revisited if the catalog is opened to more writers.
- **Passwords after a recovery.** A restored database accepts again a password that its owner changed after the copy. `CancelAccountPasswords` (`npm run recovery:cancel-passwords`) uses `User.cancelPassword(at)`, which removes the password, the `local` method and any pending reset token. The person sets a new password through the reset email; Google and GitHub do not change. It also closes every session of the account, with or without a password. The copies hold no session ([persistence.md §5.10](persistence.md#510-backups-and-recovery)), so after a recovery everybody signs in again. No endpoint offers these actions: only the owner runs them, from the [runbook](../../runbooks/database-backup-and-recovery.md).
- **Token lifetime.** The access token lifetime is not shortened: the front end refreshes only on a timer while the tab is open, so a very short lifetime would log users out after any brief absence.
- **Out of scope.** Cancelling a request, an administrator deleting another account, and confirming the request by email or password.
