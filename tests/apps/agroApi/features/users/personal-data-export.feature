@users @personal-data-export
Feature: Personal data export
  As a gardener
  I want to download a copy of all the data the app holds about me
  So that I can keep it or take it to another service

  Scenario: The export holds the account and every record the gardener owns, in every state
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
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export holds the account of the signed-in gardener
    And the export section "locations" lists exactly "active garden, deleted garden"
    And the export section "beds" lists exactly "active bed, deleted bed"
    And the export section "crops" lists exactly "growing crop, harvested crop, plant crop"
    And the export section "seedLots" lists exactly "live seed lot, deleted seed lot"
    And the export section "reminders" lists exactly "pending reminder, completed reminder, dismissed reminder"
    And the export section "cultivationLogEntries" lists exactly "bed entry, crop entry, set entry"
    And the export section "greenhouses" lists exactly "active greenhouse, deleted greenhouse"
    And the export section "bookmarks" names exactly the plant
    And the export section "plantLikes" names exactly the plant

  Scenario: Deleted gardens and beds are marked deleted with their deletion time
    Given I am signed in as a gardener
    And the gardener owns an active garden and a garden deleted at "2026-11-15T10:00:00.000Z"
    And the gardener owns an active bed and a bed deleted at "2026-11-16T10:00:00.000Z"
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "deleted garden" of section "locations" should contain
      """
      { "status": "deleted", "deletedAt": "2026-11-15T10:00:00.000Z" }
      """
    And the export entry "active garden" of section "locations" should contain
      """
      { "status": "active" }
      """
    And the export entry "deleted bed" of section "beds" should contain
      """
      { "status": "deleted", "deletedAt": "2026-11-16T10:00:00.000Z" }
      """
    And the export entry "active bed" of section "beds" should not have the field "deletedAt"
    And the export entry "active bed" of section "beds" should contain
      """
      { "shape": { "kind": "rectangle" } }
      """
    And response matches OpenAPI contract

  Scenario: An ended crop appears next to the growing one with how and when it ended
    Given I am signed in as a gardener
    And the gardener owns a growing crop and a crop harvested on "2026-09-15"
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "harvested crop" of section "crops" should contain
      """
      {
        "instanceStatus": "removed",
        "growthStatus": "harvested",
        "endReason": "harvested",
        "endedAt": "2026-09-15"
      }
      """
    And the export entry "growing crop" of section "crops" should contain
      """
      { "instanceStatus": "active" }
      """
    And response matches OpenAPI contract

  Scenario: Seed lots appear in every state, the deleted ones with their deletion time
    Given I am signed in as a gardener
    And the gardener owns a live seed lot and a seed lot deleted at "2026-11-17T10:00:00.000Z"
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "deleted seed lot" of section "seedLots" should contain
      """
      { "status": "deleted", "deletedAt": "2026-11-17T10:00:00.000Z" }
      """
    And the export entry "live seed lot" of section "seedLots" should contain
      """
      { "status": "active" }
      """
    And the export entry "live seed lot" of section "seedLots" should not have the field "deletedAt"
    And response matches OpenAPI contract

  Scenario: A crop sown from a seed lot keeps its lot, hole and germination day
    Given I am signed in as a gardener
    And the gardener owns a crop sown from a seed lot in a hole that germinated on "2026-03-09"
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "sown crop" of section "crops" should name its seed lot, its hole and the germination day "2026-03-09"
    And response matches OpenAPI contract

  Scenario: Reminders appear in every status with their resolution
    Given I am signed in as a gardener
    And the gardener owns a pending, a completed and a dismissed reminder
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "pending reminder" of section "reminders" should contain
      """
      { "status": "pending" }
      """
    And the export entry "completed reminder" of section "reminders" should contain
      """
      { "status": "completed", "resolvedAt": "2026-12-04T10:00:00.000Z" }
      """
    And the export entry "dismissed reminder" of section "reminders" should contain
      """
      { "status": "dismissed", "dismissedReason": "Too much rain" }
      """
    And response matches OpenAPI contract

  Scenario: Cultivation log entries appear with the work, its day and when it was recorded
    Given I am signed in as a gardener
    And the gardener owns cultivation log entries for a bed, for a crop and for a set of crops
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "bed entry" of section "cultivationLogEntries" should contain
      """
      {
        "scope": "bed",
        "type": "watering",
        "date": "2026-12-10",
        "details": { "amountLiters": 10 },
        "notes": "Under the leaves",
        "recordedAt": "2026-12-10T18:20:00.000Z"
      }
      """
    And the export entry "bed entry" of section "cultivationLogEntries" should not have the field "plantInstanceId"
    And the export entry "bed entry" of section "cultivationLogEntries" should not have the field "plant"
    And the export entry "crop entry" of section "cultivationLogEntries" should not have the field "plant"
    And the export entry "crop entry" of section "cultivationLogEntries" should contain
      """
      {
        "scope": "instance",
        "type": "pruning",
        "details": { "kind": "maintenance", "intensity": "low" }
      }
      """
    And response matches OpenAPI contract

  Scenario: Every type of logged work appears in the export
    Given I am signed in as a gardener
    And the gardener logged every type of work in each scope it allows, with and without its optional details, and with every choice of detail
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "cultivationLogEntries" holds all that work with its details
    And response matches OpenAPI contract

  Scenario: A recent account exports the terms it accepted at sign-up
    Given I am signed in as a gardener
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the exported account should hold the current terms acceptance
    And response matches OpenAPI contract

  Scenario: An older account without a recorded terms acceptance still exports
    Given I am signed in as a gardener whose account predates the terms acceptance
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the exported account should hold no terms acceptance
    And response matches OpenAPI contract

  Scenario: An account waiting to be deleted can no longer export its data
    Given I am signed in as a gardener
    And the signed-in account asked to be deleted at "2026-12-10T08:00:00.000Z"
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: A new gardener gets the account and every section empty
    Given I am signed in as a gardener
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And every section of the export should be empty
    And response matches OpenAPI contract

  Scenario: The export needs a session
    When I send a GET request to "/api/v1/users/me/export"
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: The answer is offered as a dated file that no cache keeps
    Given today is "2026-12-10"
    And I am signed in as a gardener
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export should be offered as the file "agro-data-export-2026-12-10.json"
    And the response header "Cache-Control" should include "no-store"
    And the response should not have an ETag
    And response matches OpenAPI contract

  Scenario: A browser on an allowed origin can read the file name
    Given I am signed in as a gardener
    When I send a GET logged-in request to "/api/v1/users/me/export" from origin "http://localhost:3377"
    Then the response status code should be 200
    And the response header "Access-Control-Expose-Headers" should include "Content-Disposition"
    And response matches OpenAPI contract

  Scenario: The export never holds another gardener's records
    Given another gardener owns a garden, a bed, a crop, a seed lot, a greenhouse, a reminder, a cultivation log entry, a bookmark and a like
    And I am signed in as a gardener
    And the gardener owns an active garden and a garden deleted at "2026-11-15T10:00:00.000Z"
    And the gardener owns a pending, a completed and a dismissed reminder
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "locations" lists exactly "active garden, deleted garden"
    And the export section "reminders" lists exactly "pending reminder, completed reminder, dismissed reminder"
    And no record of the other gardener should appear in the export
    And response matches OpenAPI contract

  Scenario: Credentials, tokens, provider ids, versions and owner ids never leave the server
    Given I am signed in as a gardener with a pending password reset and a linked Google account
    And the gardener owns an active bed and a bed deleted at "2026-11-16T10:00:00.000Z"
    And the gardener owns a pending, a completed and a dismissed reminder
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the exported account should list the sign-in methods "local, google"
    And the export section "beds" lists exactly "active bed, deleted bed"
    And the export section "reminders" lists exactly "pending reminder, completed reminder, dismissed reminder"
    And no key named "password, emailTokens, providerUserId, version, userId, createdBy, updatedBy, recordedBy, notesByOther, sowingsRevision" should appear anywhere in the export besides the version of the accepted terms
    And response matches OpenAPI contract

  Scenario: Crops, bookmarks and likes name their plant and nothing else from the catalog
    Given I am signed in as a gardener
    And a family exists
    And a plant exists with primary name "Tomate" and scientific name "solanum lycopersicum"
    And the gardener grows, bookmarked and liked the plant
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And every crop, bookmark and like of the export should name the plant with its catalog names only
    And response matches OpenAPI contract

  Scenario: A soft-deleted plant keeps its names in the export
    Given I am signed in as a gardener
    And a family exists
    And a soft-deleted plant exists
    And the gardener grows, bookmarked and liked the plant
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And every crop, bookmark and like of the export should name the plant with its catalog names only
    And response matches OpenAPI contract

  Scenario: A plant the catalog no longer holds is named by its id only
    Given I am signed in as a gardener
    And the gardener liked a plant the catalog does not hold
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the like of the unknown plant should name it by its id only
    And response matches OpenAPI contract

  Scenario: A bed harvest names its plant with its catalog names
    Given I am signed in as a gardener
    And a family exists
    And a plant exists
    And the gardener harvested the plant from a bed
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "bed harvest" of section "cultivationLogEntries" should name the plant with its catalog names only
    And response matches OpenAPI contract

  Scenario: A bed harvest of a soft-deleted plant keeps the names of its plant
    Given I am signed in as a gardener
    And a family exists
    And a soft-deleted plant exists
    And the gardener harvested the plant from a bed
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "bed harvest" of section "cultivationLogEntries" should name the plant with its catalog names only
    And response matches OpenAPI contract

  Scenario: A bed harvest whose plant the catalog no longer holds names it by its id only
    Given I am signed in as a gardener
    And the gardener harvested from a bed a plant the catalog does not hold
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "bed harvest" of section "cultivationLogEntries" should name the unknown plant by its id only
    And response matches OpenAPI contract

  Scenario: Every collection keyed by user belongs to the personal data inventory
    When the collections of the migrated database are inspected
    Then every collection with an index led by "userId" should belong to the personal data inventory
    And every collection with an index led by "ownerId" should belong to the personal data inventory
    And every collection with an index led by "editorId" should belong to the personal data inventory
    And every collection with an index led by "invitation.accountId" should belong to the personal data inventory
    And every collection of the personal data inventory should exist

  Scenario: An editor exports the shared locations and the invitations received, and nothing of the garden
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a greenhouse named "Tunel"
    And the location "Huerta" has a bed named "Norte" at 100, 100
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the gardener "lucia" has a seed lot named "Semillas" of the plant
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" has a location named "Terraza"
    And the gardener "marta" has a declined invitation "Rechazada" to the location "Terraza"
    And the gardener "lucia" has a location named "Balcon"
    And the gardener "marta" has an expired invitation "Caducada" to the location "Balcon"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "sharedLocations" should hold in order, dates aside:
      """
      [{ "locationId": "<Huerta>", "name": "Huerta", "ownerUsername": "lucia", "permission": "editor" }]
      """
    And each entry of the export section "sharedLocations" should hold exactly the fields "locationId, name, ownerUsername, permission, since"
    And the export section "receivedInvitations" should hold in order, dates aside:
      """
      [{ "id": "<Rechazada>", "locationName": "Terraza", "invitedBy": "lucia", "status": "declined" }]
      """
    And each entry of the export section "receivedInvitations" should hold exactly the fields "id, locationName, invitedBy, status, sentAt, expiresAt"
    And the export section "locations" lists exactly ""
    And the export section "locationEditors" should hold in order, dates aside:
      """
      []
      """
    And the export should not mention "lucia, Tunel, Norte, Tomate, Semillas"
    And response matches OpenAPI contract

  Scenario Outline: A person who <access> a garden exports what they did there, and nothing that names it
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the gardener "lucia" has a location named "Terraza"
    And the location "Terraza" has a bed named "Maceta"
    And the cultivation log of the gardener "lucia" holds:
      | name     | type       | bed   | crop   | location | from   | origin  | author | date       | recordedAt               | notes      |
      | tarde    | watering   | Norte |        | Huerta   |        |         | marta  | 2026-05-03 | 2026-05-04T10:00:00.000Z | Rain water |
      | pronto   | watering   | Norte |        | Huerta   |        |         | marta  | 2026-05-03 | 2026-05-03T10:00:00.000Z | Rain water |
      | traslado | transplant | Norte | Tomate | Huerta   | Maceta | Terraza | marta  | 2026-05-01 | 2026-05-05T10:00:00.000Z | Rain water |
      | ajena    | watering   | Norte |        | Huerta   |        |         | lucia  | 2026-05-02 | 2026-05-02T10:00:00.000Z | Rain water |
    And the gardener "lucia" has these reminders:
      | name  | bed   | creator | day        | notes      |
      | aviso | Norte | marta   | 2026-12-05 | Rain water |
      | otro  | Norte | lucia   | 2026-12-05 | Rain water |
    And the gardener "marta" <access> the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the response body should contain
      """
      { "formatVersion": 1, "cultivationLogEntries": [], "reminders": [] }
      """
    And the export section "sharedCultivationLogEntries" should list in order "traslado, pronto, tarde"
    And the export entry "traslado" of section "sharedCultivationLogEntries" should contain
      """
      {
        "id": "<traslado>", "scope": "instance", "bedId": "<Norte>", "plantInstanceId": "<Tomate>", "type": "transplant", "date": "2026-05-01",
        "details": { "fromBedId": "<Maceta>", "toBedId": "<Norte>" }, "notes": "Rain water", "recordedAt": "2026-05-05T10:00:00.000Z"
      }
      """
    And the fields of the export entry "traslado" of section "sharedCultivationLogEntries" should be "id, scope, bedId, plantInstanceId, type, date, details, notes, recordedAt"
    And the export section "sharedReminders" should list in order "aviso"
    And each entry of the export section "sharedReminders" should hold exactly the fields "id, scope, bedId, type, scheduledDate, notes, status, origin, createdAt, updatedAt"
    And the export section "sharedCultivationLogEntries" should contain none of the texts "lucia, Huerta, Terraza, Maceta, Norte"
    And the export section "sharedReminders" should contain none of the texts "lucia, Huerta, Norte"
    And the export should not mention "ajena, otro, Terraza"
    And response matches OpenAPI contract

    Examples:
      | access          |
      | edits           |
      | no longer edits |

  Scenario: The owner exports the nursery of a bought seedling in the crop and in its planting
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plantedAt  | nursery           |
      | fresa | Norte | 2026-06-08 | Vivero del barrio |
    And the planting of the crop "fresa" is called "plantacion"
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export entry "fresa" of section "crops" should contain
      """
      { "boughtSeedling": { "plantedAt": "2026-06-08", "nursery": "Vivero del barrio" } }
      """
    And the export entry "plantacion" of section "cultivationLogEntries" should contain
      """
      { "scope": "crops", "type": "seedlingPlanting", "date": "2026-06-08", "details": { "nursery": "Vivero del barrio" }, "plantInstanceIds": ["<fresa>"] }
      """

  Scenario: An editor exports the planting they recorded, with its nursery
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "marta" edits the location "Huerta"
    And the gardener "marta" planted these bought seedlings:
      | name  | bed   | plantedAt  | nursery           |
      | fresa | Norte | 2026-06-08 | Vivero del barrio |
    And the gardener "lucia" planted these bought seedlings:
      | name | bed   | plantedAt  | nursery |
      | otra | Norte | 2026-06-08 | Mercado |
    And the planting of the crop "fresa" is called "plantacion"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export section "sharedCultivationLogEntries" should list in order "plantacion"
    And the export entry "plantacion" of section "sharedCultivationLogEntries" should contain
      """
      { "type": "seedlingPlanting", "date": "2026-06-08", "details": { "nursery": "Vivero del barrio" } }
      """
    And the export section "sharedCultivationLogEntries" should contain none of the texts "Mercado"

  Scenario Outline: A person who <access> a garden exports the nursery that the owner wrote later in their planting
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "marta" planted these bought seedlings:
      | name  | count | bed   | plantedAt  |
      | fresa | 6     | Norte | 2026-06-08 |
    And the gardener "lucia" later named "Vivero del barrio" as the nursery of the crops "fresa"
    And the planting of the crop "fresa1" is called "plantacion"
    And the gardener "marta" <access> the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export section "sharedCultivationLogEntries" should list in order "plantacion"
    And the export entry "plantacion" of section "sharedCultivationLogEntries" should contain
      """
      { "type": "seedlingPlanting", "date": "2026-06-08", "details": { "nursery": "Vivero del barrio" } }
      """
    And the export section "sharedCultivationLogEntries" should contain none of the texts "lucia, Huerta, Norte"

    Examples:
      | access          |
      | edits           |
      | no longer edits |

  Scenario: What an editor planned for crops that left the shared garden is still theirs, with the bed and the crops of now
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" has a location named "Terraza"
    And the location "Terraza" has a bed named "Maceta"
    And the crop "Tomate" of the plant stood in these beds:
      | bed    | since      |
      | Norte  |            |
      | Maceta | 2026-12-01 |
    And the crop "Pepino" of the plant stood in these beds:
      | bed    | since      |
      | Norte  |            |
      | Maceta | 2026-12-01 |
    And the bed "Norte" has a crop named "Lechuga" of the plant at 20, 20
    And the gardener "lucia" has these reminders:
      | name     | bed    | crop    | creator | editor | version | day        |
      | entero   | Maceta | Tomate  | marta   | system | 1       | 2026-12-05 |
      | queda    | Norte  | Lechuga | marta   | system | 1       | 2026-12-06 |
      | separado | Maceta | Pepino  | marta   | system | 1       | 2026-12-07 |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the response body should contain
      """
      { "formatVersion": 1, "reminders": [] }
      """
    And the export section "reminders" lists exactly ""
    And the export section "sharedReminders" should list in order "entero, queda, separado"
    And each entry of the export section "sharedReminders" should hold exactly the fields "id, scope, bedId, plantInstanceIds, type, scheduledDate, status, origin, createdAt, updatedAt"
    And the export entry "entero" of section "sharedReminders" should contain
      """
      { "bedId": "<Maceta>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
      """
    And the export entry "queda" of section "sharedReminders" should contain
      """
      { "bedId": "<Norte>", "plantInstanceIds": ["<Lechuga>"], "status": "pending" }
      """
    And the export entry "separado" of section "sharedReminders" should contain
      """
      { "bedId": "<Maceta>", "plantInstanceIds": ["<Pepino>"], "status": "pending" }
      """
    And the export section "sharedReminders" should contain none of the texts "lucia, Huerta, Terraza, Maceta, Norte"
    And response matches OpenAPI contract

  Scenario: The words that the owner wrote in the reminder of an editor are not of its creator
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" has these reminders:
      | name       | bed   | creator | editor | day        | status    | notes       | notesByOther | reason     |
      | reescrito  | Norte | marta   | lucia  | 2026-12-24 | dismissed | Owner notes | yes          | Owner idea |
      | descartado | Norte | marta   | marta  | 2026-12-25 | dismissed | Rain water  |              | It rained  |
    And the gardener "marta" no longer edits the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "reescrito" of section "sharedReminders" should contain
      """
      { "scheduledDate": "2026-12-24", "type": "watering", "status": "dismissed" }
      """
    And the export entry "reescrito" of section "sharedReminders" should not have the field "notes"
    And the export entry "reescrito" of section "sharedReminders" should not have the field "dismissedReason"
    And the export entry "descartado" of section "sharedReminders" should contain
      """
      { "scheduledDate": "2026-12-25", "notes": "Rain water", "dismissedReason": "It rained" }
      """
    And response matches OpenAPI contract

  Scenario: An owner exports the work and the plans of their editors as part of the garden, without who did them
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the gardener "lucia" has a location named "Terraza"
    And the location "Terraza" has a bed named "Maceta"
    And the cultivation log of the gardener "lucia" holds:
      | name     | type       | bed   | crop   | location | from   | origin  | author |
      | traslado | transplant | Norte | Tomate | Huerta   | Maceta | Terraza | marta  |
    And the gardener "lucia" has these reminders:
      | name  | bed   | creator |
      | aviso | Norte | marta   |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export entry "traslado" of section "cultivationLogEntries" should contain
      """
      {
        "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta",
        "originBedName": "Maceta", "originLocationId": "<Terraza>", "originLocationName": "Terraza"
      }
      """
    And the export section "reminders" lists exactly "aviso"
    And the export section "cultivationLogEntries" should contain none of the texts "marta"
    And the export section "reminders" should contain none of the texts "marta"
    And the export section "sharedCultivationLogEntries" lists exactly ""
    And the export section "sharedReminders" lists exactly ""
    And response matches OpenAPI contract

  Scenario Outline: A person who gave plants and <access> the garden exports what left, and what arrived without naming the garden
    Given today is "2026-05-20"
    And a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "marta" has a location named "Terraza"
    And the location "Terraza" has these beds:
      | name   | type      |
      | Tiesto | container |
      | Cajon  | seedbed   |
    And the bed "Tiesto" has these crops of the plant:
      | name  | status  | sownAt     |
      | menta | growing | 2026-03-01 |
    And the bed "Cajon" has these crops of the plant:
      | name   | status  | sownAt     |
      | tomate | growing | 2026-03-01 |
    And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "maceta" on "2026-05-11"
    And the gardener "marta" handed over the crop "tomate" to the bed "Norte" as "llegado" on "2026-05-12"
    And the departure entry of "marta" about "Tiesto" is called "salida1"
    And the departure entry of "marta" about "tomate" is called "salida2"
    And the arrival entry of "lucia" about "maceta" is called "llegada1"
    And the arrival entry of "lucia" about "llegado" is called "llegada2"
    And the gardener "marta" <access> the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "crops" lists exactly "menta, tomate"
    And the export entry "tomate" of section "crops" should contain
      """
      { "bedId": "<Cajon>", "instanceStatus": "removed", "endReason": "handed_over", "endedAt": "2026-05-12", "growthStatus": "growing" }
      """
    And the export entry "tomate" of section "crops" should not have the field "arrival"
    And the export section "cultivationLogEntries" lists exactly "salida1, salida2"
    And the export entry "salida1" of section "cultivationLogEntries" should contain
      """
      { "type": "handover", "scope": "bed", "bedId": "<Tiesto>", "bedName": "Tiesto", "locationName": "Terraza", "details": { "direction": "departure" } }
      """
    And the export entry "salida1" of section "cultivationLogEntries" should not have the field "cropsSnapshot"
    And the export section "sharedCultivationLogEntries" lists exactly "llegada1, llegada2"
    And the fields of the export entry "llegada1" of section "sharedCultivationLogEntries" should be "id, scope, bedId, type, date, details, recordedAt"
    And the export entry "llegada1" of section "sharedCultivationLogEntries" should contain
      """
      { "type": "handover", "scope": "bed", "bedId": "<maceta>", "date": "2026-05-11", "details": { "direction": "arrival" } }
      """
    And the fields of the export entry "llegada2" of section "sharedCultivationLogEntries" should be "id, scope, bedId, plantInstanceId, type, date, details, recordedAt"
    And the export section "cultivationLogEntries" should contain none of the texts "lucia, Huerta, Norte"
    And the export section "sharedCultivationLogEntries" should contain none of the texts "lucia, Huerta, Norte, Tiesto"
    And response matches OpenAPI contract

    Examples:
      | access          |
      | edits           |
      | no longer edits |

  Scenario: A person who received plants exports the new records with the day they arrived
    Given today is "2026-05-20"
    And a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "marta" has a location named "Terraza"
    And the location "Terraza" has these beds:
      | name  | type    |
      | Cajon | seedbed |
    And the gardener "marta" edits the location "Huerta"
    And the bed "Cajon" has these crops of the plant:
      | name     | status  | sownAt     | boughtOn   | estimated |
      | tomate   | growing | 2026-03-01 |            |           |
      | comprado | growing | 2026-03-01 | 2026-04-01 | yes       |
    And the bed "Norte" has these crops of the plant:
      | name   | status  | sownAt     |
      | propio | growing | 2026-03-01 |
    And the gardener "marta" handed over the crop "tomate" to the bed "Norte" as "llegado" on "2026-05-12"
    And the gardener "marta" handed over the crop "comprado" to the bed "Norte" as "estimado" on "2026-05-13"
    And the arrival entry of "lucia" about "llegado" is called "llegada1"
    And the arrival entry of "lucia" about "estimado" is called "llegada2"
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the response body should contain
      """
      { "formatVersion": 1 }
      """
    And the export section "crops" lists exactly "propio, llegado, estimado"
    And the export entry "llegado" of section "crops" should contain
      """
      { "sownAt": "2026-03-01", "arrival": { "arrivedAt": "2026-05-12" } }
      """
    And the export entry "estimado" of section "crops" should contain
      """
      { "sownAt": "2026-03-01", "arrival": { "arrivedAt": "2026-05-13", "sownAtEstimated": true } }
      """
    And the export entry "propio" of section "crops" should not have the field "arrival"
    And the export section "cultivationLogEntries" lists exactly "llegada1, llegada2"
    And the export section "cultivationLogEntries" should contain none of the texts "marta, Terraza, Cajon"
    And the export section "sharedCultivationLogEntries" lists exactly ""
    And response matches OpenAPI contract

  Scenario Outline: A <what> that the owner deletes leaves the export of its author
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the cultivation log of the gardener "lucia" holds:
      | name  | bed   | location | author |
      | riego | Norte | Huerta   | marta  |
    And the gardener "lucia" has these reminders:
      | name  | bed   | creator |
      | aviso | Norte | marta   |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in
    When I use If-Match '"0"'
    And I send a DELETE logged-in request to "/api/v1/<route>"
    Then the response status code should be 204

    Given the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "<section>" lists exactly ""
    And response matches OpenAPI contract

    Examples:
      | what                  | route                           | section                     |
      | cultivation log entry | cultivation-log-entries/<riego> | sharedCultivationLogEntries |
      | reminder              | reminders/<aviso>               | sharedReminders             |

  Scenario: An owner exports the editors and the invited emails, and nothing tells which emails have an account
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "nora" has an activated account
    And the gardener "olga" has an activated account
    And the gardener "pilar" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the gardener "marta" edits the location "Huerta"
    And the gardener "nora" has a pending invitation "Pendiente" to the location "Huerta"
    And the gardener "olga" has a declined invitation "Rechazada" to the location "Huerta"
    And the gardener "pilar" has an expired invitation "Caducada" to the location "Huerta"
    And the location "Huerta" invited "sin.cuenta@seeded.com", which has no account
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And the export section "locationEditors" should hold in order, dates aside:
      """
      [{ "locationId": "<Huerta>", "username": "marta", "permission": "editor" }]
      """
    And each entry of the export section "locationEditors" should hold exactly the fields "locationId, username, permission, since"
    And the export section "invitedEmails" should hold in order, dates aside:
      """
      [
        { "locationId": "<Huerta>", "email": "nora@seeded.com" },
        { "locationId": "<Huerta>", "email": "olga@seeded.com" },
        { "locationId": "<Huerta>", "email": "sin.cuenta@seeded.com" }
      ]
      """
    And each entry of the export section "invitedEmails" should hold exactly the fields "locationId, email, sentAt, expiresAt"
    And the export should not mention "marta, nora, olga, Pendiente, Rechazada, Caducada"
    And response matches OpenAPI contract

  Scenario: An export request with an unknown query parameter is refused
    Given I am signed in as a gardener
    When I send a GET logged-in request to "/api/v1/users/me/export?unknown=1"
    Then the response status code should be 400
    And the response errors should include "unknown"
    And response matches OpenAPI contract

  Scenario Outline: <gardener> exports a set of crops once, with all its crops in order, as "<section>"
    Given a family exists
    And a plant with min spacing 10 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
    And the bed "Norte" has a crop named "Pepino" of the plant at 50, 50
    And the bed "Norte" has a crop named "Judia" of the plant at 80, 80
    And the cultivation log of the gardener "lucia" holds:
      | name   | type     | bed   | crops                 | location | author | date       | recordedAt               | notes      |
      | juntos | watering | Norte | Pepino, Judia, Tomate | Huerta   | marta  | 2026-05-03 | 2026-05-04T10:00:00.000Z | Rain water |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "<gardener>" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export section "<section>" lists exactly "juntos"
    And the export section "<otherSection>" lists exactly ""
    And the export entry "juntos" of section "<section>" should contain
      """
      {
        "id": "<juntos>", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<Pepino>", "<Judia>", "<Tomate>"],
        "type": "watering", "date": "2026-05-03", "notes": "Rain water", "recordedAt": "2026-05-04T10:00:00.000Z"
      }
      """
    And the fields of the export entry "juntos" of section "<section>" should be "<fields>"
    And the export section "<section>" should contain none of the texts "<hidden>"

    Examples:
      | gardener | section                     | otherSection                | fields                                                                                             | hidden               |
      | lucia    | cultivationLogEntries       | sharedCultivationLogEntries | id, scope, bedId, plantInstanceIds, type, date, notes, recordedAt, bedName, locationId, locationName | marta                |
      | marta    | sharedCultivationLogEntries | cultivationLogEntries       | id, scope, bedId, plantInstanceIds, type, date, notes, recordedAt                         | lucia, Huerta, Norte |

  Scenario: The owner finds the new entries and reminders in their sections, and the mark of each crop
    Given the gardener "lucia" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the location "Huerta" has a bed named "Sur"
    And a family exists
    And a plant with min spacing 10 exists
    And the bed "Norte" has these crops of the plant:
      | name      | sownHere |
      | zanahoria | yes      |
      | tomate    | no       |
    And the cultivation log of the gardener "lucia" holds:
      | name      | type            | bed   | crops     | location | from |
      | escarda   | weeding         | Norte |           | Huerta   |      |
      | acolchado | mulching        | Norte |           | Huerta   |      |
      | tutorado  | staking         | Norte |           | Huerta   |      |
      | preparo   | soilPreparation | Norte |           | Huerta   |      |
      | siembra   | sowing          | Norte | zanahoria | Huerta   |      |
      | raleo     | thinning        | Norte | zanahoria | Huerta   |      |
      | repique   | prickingOut     | Norte | zanahoria | Huerta   | Sur  |
    And the gardener "lucia" has these reminders:
      | name      | type            | bed   |
      | r-escarda | weeding         | Norte |
      | r-acolch  | mulching        | Norte |
      | r-tutor   | staking         | Norte |
      | r-prepar  | soilPreparation | Norte |
      | r-raleo   | thinning        | Norte |
      | r-repique | prickingOut     | Norte |
    And the gardener "lucia" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export section "crops" lists exactly "zanahoria, tomate"
    And the export entry "zanahoria" of section "crops" should contain
      """
      { "sownHere": true }
      """
    And the export entry "tomate" of section "crops" should not have the field "sownHere"
    And the export section "cultivationLogEntries" lists exactly "escarda, acolchado, tutorado, preparo, siembra, raleo, repique"
    And the export section "reminders" lists exactly "r-escarda, r-acolch, r-tutor, r-prepar, r-raleo, r-repique"
    And no key named "password, emailTokens, providerUserId, version, userId, createdBy, updatedBy, recordedBy, notesByOther, sowingsRevision" should appear anywhere in the export besides the version of the accepted terms

  Scenario: An editor finds the new entries and reminders they recorded in their shared export
    Given the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the location "Huerta" has a bed named "Sur"
    And a family exists
    And a plant with min spacing 10 exists
    And the bed "Norte" has these crops of the plant:
      | name      | sownHere |
      | zanahoria | yes      |
    And the cultivation log of the gardener "lucia" holds:
      | name      | type            | bed   | crops     | location | author | from |
      | escarda   | weeding         | Norte |           | Huerta   | marta  |      |
      | acolchado | mulching        | Norte |           | Huerta   | marta  |      |
      | tutorado  | staking         | Norte |           | Huerta   | marta  |      |
      | preparo   | soilPreparation | Norte |           | Huerta   | marta  |      |
      | siembra   | sowing          | Norte | zanahoria | Huerta   | marta  |      |
      | raleo     | thinning        | Norte | zanahoria | Huerta   | marta  |      |
      | repique   | prickingOut     | Norte | zanahoria | Huerta   | marta  | Sur  |
    And the gardener "lucia" has these reminders:
      | name      | type            | bed   | creator |
      | r-escarda | weeding         | Norte | marta   |
      | r-acolch  | mulching        | Norte | marta   |
      | r-tutor   | staking         | Norte | marta   |
      | r-prepar  | soilPreparation | Norte | marta   |
      | r-raleo   | thinning        | Norte | marta   |
      | r-repique | prickingOut     | Norte | marta   |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "marta" is signed in
    When I send a GET logged-in request to "/api/v1/users/me/export"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the export section "crops" lists exactly ""
    And the export section "sharedCultivationLogEntries" lists exactly "escarda, acolchado, tutorado, preparo, siembra, raleo, repique"
    And the export section "sharedReminders" lists exactly "r-escarda, r-acolch, r-tutor, r-prepar, r-raleo, r-repique"
    And the export section "cultivationLogEntries" lists exactly ""
    And the export section "reminders" lists exactly ""
    And no key named "password, emailTokens, providerUserId, version, userId, createdBy, updatedBy, recordedBy, notesByOther, sowingsRevision" should appear anywhere in the export besides the version of the accepted terms
