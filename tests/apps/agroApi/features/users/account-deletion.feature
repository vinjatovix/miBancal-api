@users @account-deletion
Feature: Account deletion
  As a gardener
  I want to delete my account and everything it holds
  So that the app keeps nothing about me once I leave

  Scenario: A signed-in gardener asks to delete their account
    Given an active account exists with email "delete.me@aa.com"
    And the account "delete.me@aa.com" has a session "laptop" that is open
    And the account "delete.me@aa.com" has a session "phone" that is open
    And the requests use the session "laptop"
    When I send a DELETE logged-in request to "/api/v1/users/me"
    Then the response status code should be 202
    And the response body should be empty
    And response matches OpenAPI contract
    And the stored account "delete.me@aa.com" should be waiting to be deleted
    And the session "laptop" should be refused like an invalid token
    And the session "phone" should be refused like an invalid token

  Scenario: Asking again gets the answer of an invalid token and keeps the time of the first request
    Given an active account exists with email "delete.twice@aa.com"
    And a session token for the account "delete.twice@aa.com"
    And the account "delete.twice@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    When I send a DELETE logged-in request to "/api/v1/users/me"
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And the stored account "delete.twice@aa.com" should have asked to be deleted at "2026-12-10T08:00:00.000Z"

  Scenario: Asking to delete an account needs a session
    Given an active account exists with email "delete.anonymous@aa.com"
    When I send a DELETE request to "/api/v1/users/me"
    Then the response status code should be 401
    And response matches OpenAPI contract
    And the stored account "delete.anonymous@aa.com" should not be waiting to be deleted

  Scenario: An account waiting to be deleted cannot log in with its password
    Given an active account exists with email "delete.login@aa.com" and password "#aD3fe2.0%"
    And the account "delete.login@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    When a POST request to "/api/v1/auth/login" with body
      """
      {
        "email": "delete.login@aa.com",
        "password": "#aD3fe2.0%"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid credentials"
      }
      """
    And response matches OpenAPI contract

  Scenario: An account waiting to be deleted cannot renew its session
    Given an active account exists with email "delete.refresh@aa.com"
    And a session token for the account "delete.refresh@aa.com"
    And the account "delete.refresh@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    When a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: An account waiting to be deleted cannot sign in with Google
    Given an account linked to Google identity "google-sub-deleting" exists with email "delete.google@aa.com"
    And the account "delete.google@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    And the stored user "delete.google@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-deleting|delete.google%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid Google token"
      }
      """
    And response matches OpenAPI contract
    And the stored user "delete.google@aa.com" should be unchanged

  Scenario: An account waiting to be deleted cannot sign in with GitHub
    Given an account linked to GitHub identity "4000004" exists with email "delete.github@aa.com"
    And the account "delete.github@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    And the stored user "delete.github@aa.com" is recorded
    When a POST request to "/api/v1/auth/github" with body
      """
      {
        "code": "test-github|4000004|delete.github%40aa.com",
        "codeVerifier": "pkce-deleting",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid GitHub authorization"
      }
      """
    And response matches OpenAPI contract
    And the stored user "delete.github@aa.com" should be unchanged

  Scenario: A provider sign-in with the email of an account waiting to be deleted creates no account
    Given an active account exists with email "delete.taken@aa.com"
    And the account "delete.taken@aa.com" asked to be deleted at "2026-12-10T08:00:00.000Z"
    And the stored user "delete.taken@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-newcomer|delete.taken%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract
    And 1 user should be stored with email "delete.taken@aa.com"
    And the stored user "delete.taken@aa.com" should be unchanged

  Scenario: Once its sessions have expired, the account and everything it owns are erased
    Given I am signed in as a gardener
    And the gardener owns an active garden and a garden deleted at "2026-11-15T10:00:00.000Z"
    And the gardener owns an active bed and a bed deleted at "2026-11-16T10:00:00.000Z"
    And the gardener owns a growing crop and a crop harvested on "2026-09-15"
    And the gardener owns a live seed lot and a seed lot deleted at "2026-11-17T10:00:00.000Z"
    And the gardener owns a pending, a completed and a dismissed reminder
    And the gardener owns a greenhouse and a greenhouse deleted at "2026-11-18T10:00:00.000Z"
    And the gardener owns cultivation log entries for a bed, for a crop and for a set of crops
    And a family exists
    And a plant exists
    And the gardener grows, bookmarked and liked the plant
    And the plant has 3 likes
    And another gardener owns a garden, a bed, a crop, a seed lot, a greenhouse, a reminder, a cultivation log entry, a bookmark and a like
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in gardener should hold no record in any personal data collection
    And the signed-in account should no longer be stored
    And the other gardener should still hold a record in every personal data collection
    And the stored plant likesCount should be 2

  Scenario: An account whose sessions may still be valid is not erased yet
    Given I am signed in as a gardener
    And the gardener owns a pending, a completed and a dismissed reminder
    And the signed-in account asked to be deleted within the last session lifetime
    When the account erasure runs
    Then the signed-in account should still be stored
    And the signed-in gardener should still hold 3 records in "reminders"

  Scenario: An erasure stopped half-way is finished by the next run
    Given I am signed in as a gardener
    And the gardener owns an active bed and a bed deleted at "2026-11-16T10:00:00.000Z"
    And the gardener owns a pending, a completed and a dismissed reminder
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the beds of the signed-in gardener were already erased
    When the account erasure runs
    Then the signed-in gardener should hold no record in any personal data collection
    And the signed-in account should no longer be stored

  Scenario: An account that owns nothing is erased on its own
    Given I am signed in as a gardener
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should no longer be stored

  Scenario: The email and username of an erased account can register again
    Given an active account with email "erased.again@aa.com" and username "erasedagain" asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    When a POST request to "/api/v1/auth/register" with body
      """
      {
        "id": "5f0b7f2e-6a3c-4d7e-9b1a-2c3d4e5f6a7b",
        "username": "erasedagain",
        "email": "erased.again@aa.com",
        "password": "#aD3fe2.0%",
        "repeatPassword": "#aD3fe2.0%",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 202
    And response matches OpenAPI contract
    And the account stored with email "erased.again@aa.com" should have the id "5f0b7f2e-6a3c-4d7e-9b1a-2c3d4e5f6a7b"

  Scenario: Erasing an account keeps the catalog entries it wrote, with their authorship
    Given I am signed in as a gardener
    And a family exists
    And a plant exists
    And the plant was created and last edited by the signed-in gardener
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should no longer be stored
    And the plant should still be stored as created and last edited by the erased gardener

  Scenario Outline: The work of an erased editor who <access> the garden stays there without their name
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a greenhouse named "Tunel"
    And the location "Huerta" has a bed named "Norte"
    And the location "Huerta" has a bed named "Sur"
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the gardener "lucia" has these reminders:
      | name  | bed   |
      | aviso | Norte |
    And the cultivation log of the gardener "lucia" holds:
      | name     | bed   | crops  | location | author |
      | riego    | Norte |        | Huerta   | marta  |
      | en grupo | Norte | Tomate | Huerta   | marta  |
    And the gardener "marta" created and last changed everything in the gardens of "lucia"
    And the bed "Sur" was deleted
    And the gardener "marta" <access> the location "Huerta"
    And the gardener "marta" asked for 3 invitations 2 hours ago
    And the gardener "marta" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should no longer be stored
    And the signed-in gardener should hold no record in any personal data collection
    And no stored garden record should name "marta"
    And 8 stored garden records should name the mark of a deleted account
    And the gardener "lucia" should still hold 1 record in "locations"
    And the gardener "lucia" should still hold 1 record in "greenhouses"
    And the gardener "lucia" should still hold 2 records in "beds"
    And the gardener "lucia" should still hold 1 record in "crops"
    And the gardener "lucia" should still hold 1 record in "reminders"
    And the gardener "lucia" should still hold 2 records in "cultivationLogEntries"

    Examples:
      | access          |
      | edits           |
      | no longer edits |

  Scenario Outline: The owner reads <what> of an erased editor who <access> the garden, with the mark of a deleted account
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" has these reminders:
      | name  | bed   | creator | notes      |
      | aviso | Norte | marta   | Rain water |
    And the cultivation log of the gardener "lucia" holds:
      | name  | bed   | location | author | notes      | recordedAt               |
      | riego | Norte | Huerta   | marta  | Rain water | 2026-12-10T18:20:00.000Z |
    And the gardener "marta" <access> the location "Huerta"
    And the gardener "marta" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    And the gardener "lucia" is signed in
    And I use If-None-Match '"<old tag>"'
    When I send a GET logged-in request to "/api/v1/<route>"
    Then the response status code should be 200
    And the response should have ETag '"<new tag>"'
    And the response body should contain
      """
      <body>
      """
    And response matches OpenAPI contract

    Examples:
      | what         | access          | route                            | old tag         | new tag         | body                                                                                                                            |
      | the entry    | edits           | cultivation-log-entries/<riego>  | 1796926800000-0 | 1796926800000-1 | { "recordedBy": "deleted-account-holder", "notes": "Rain water" }                                                               |
      | the entry    | no longer edits | cultivation-log-entries/<riego>  | 1796926800000-0 | 1796926800000-1 | { "recordedBy": "deleted-account-holder", "notes": "Rain water" }                                                               |
      | the reminder | edits           | reminders/<aviso>                | 0               | 1               | { "notes": "Rain water", "metadata": { "createdBy": "deleted-account-holder", "updatedBy": "deleted-account-holder" } } |
      | the reminder | no longer edits | reminders/<aviso>                | 0               | 1               | { "notes": "Rain water", "metadata": { "createdBy": "deleted-account-holder", "updatedBy": "deleted-account-holder" } } |

  Scenario Outline: The email of an erased person stays invited, without their <state> invitation
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the gardener "marta" has a <state> invitation "Invitacion" to the location "Huerta"
    And the gardener "marta" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should no longer be stored
    And the entry of "marta@seeded.com" in the location "Huerta" should keep its dates without an invitation

    Examples:
      | state    |
      | pending  |
      | declined |

  Scenario: An owner whose editors just lost their access is kept until the next run
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the gardener "marta" edits the location "Huerta"
    And the location "Huerta" invited "sin.cuenta@seeded.com", which has no account
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should still be stored
    And the signed-in gardener should hold no record in any personal data collection

  Scenario: The run after the one that ended the access of the editors erases the owner
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    When the account erasure runs
    Then the signed-in account should no longer be stored

  Scenario: The garden of an erased owner leaves the list of its former editor
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/locations"
    Then the response status code should be 200
    And the list should be empty
    And response matches OpenAPI contract

  Scenario Outline: What an editor did in the garden of an erased owner leaves <route>
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" has these reminders:
      | name  | bed   | creator |
      | aviso | Norte | marta   |
    And the cultivation log of the gardener "lucia" holds:
      | name  | bed   | location | author |
      | riego | Norte | Huerta   | marta  |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/<route>"
    Then the response status code should be 200
    And the response body should identify none of "Huerta, Norte, aviso, riego"
    And response matches OpenAPI contract

    Examples:
      | route                   |
      | reminders               |
      | cultivation-log-entries |
      | users/me/export         |

  Scenario Outline: The erasure of an editor takes their name from <kind> and leaves the entry
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the location "Huerta" has a bed named "Sur"
    And a family exists
    And a plant with min spacing 10 exists
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the cultivation log of the gardener "lucia" holds:
      | name    | type   | bed   | crops  | location | author | from   | nursery   |
      | trabajo | <type> | Norte | Tomate | Huerta   | marta  | <from> | <nursery> |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "marta" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<trabajo>"
    Then the response status code should be 200
    And the response body should contain
      """
      { "type": "<type>", "recordedBy": "deleted-account-holder" }
      """
    And response matches OpenAPI contract

    Examples:
      | kind         | type             | from | nursery           |
      | sowing       | sowing           |      |                   |
      | planting     | seedlingPlanting |      | Vivero del barrio |
      | thinning     | thinning         |      |                   |
      | pricking out | prickingOut      | Sur  |                   |

  Scenario: The erasure of an owner deletes the automatic entries recorded by an editor
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the location "Huerta" has a bed named "Sur"
    And a family exists
    And a plant with min spacing 10 exists
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the cultivation log of the gardener "lucia" holds:
      | name       | type             | bed   | crops  | location | author | from | nursery           |
      | siembra    | sowing           | Norte | Tomate | Huerta   | marta  |      |                   |
      | plantacion | seedlingPlanting | Norte | Tomate | Huerta   | marta  |      | Vivero del barrio |
      | raleo      | thinning         | Norte | Tomate | Huerta   | marta  |      |                   |
      | repique    | prickingOut      | Norte | Tomate | Huerta   | marta  | Sur  |                   |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    And the account erasure has run
    When the account erasure runs
    Then the signed-in account should no longer be stored
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And the response body should identify none of "Huerta, Norte, siembra, plantacion, raleo, repique"
    And response matches OpenAPI contract

  Scenario: The erasure of an owner leaves no bought seedling, no planting and no nursery name
    Given a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plantedAt  | nursery           |
      | fresa | Norte | 2026-05-01 | Vivero del barrio |
    And the gardener "marta" planted these bought seedlings:
      | name | bed   | plantedAt  | nursery |
      | otra | Norte | 2026-05-01 | Mercado |
    And the gardener "lucia" is signed in
    And the signed-in account asked to be deleted longer ago than one session lifetime
    When the account erasure runs
    Then the signed-in account should no longer be stored
    And none of the crops "fresa, otra" should be stored
    And the log of "lucia" should hold no seedlingPlanting entry

  Scenario: Stored change events expire after 90 days, the erasure deadline
    When the indexes of the migrated "outbox" collection are read
    Then the index "outbox_createdAt_ttl" should expire documents after 90 days, the erasure deadline

  Scenario: The application log collection no longer exists once the migrations have run
    When the collections of the migrated database are listed
    Then the migrated database should have no "logs" collection

  Scenario: A deletion request with an unknown query parameter is refused and the account stays
    Given an active account exists with email "delete.unknown@aa.com"
    And a session token for the account "delete.unknown@aa.com"
    When I send a DELETE logged-in request to "/api/v1/users/me?unknown=1"
    Then the response status code should be 400
    And the response errors should include "unknown"
    And response matches OpenAPI contract
    And the stored account "delete.unknown@aa.com" should not be waiting to be deleted
