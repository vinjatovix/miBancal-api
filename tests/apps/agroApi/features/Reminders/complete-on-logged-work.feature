@reminders
Feature: Complete the reminders of the work I log
  As a gardener
  I want the work I write in my log to complete its reminders
  So that I do not tick off by hand what I already wrote down

  Background:
    Given a family exists
    And the following named plants exist:
      | key     | name    |
      | tomato  | Tomato  |
      | lettuce | Lettuce |
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-10"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c3" of the plant "lettuce" sown on "2026-03-10" grows in bed "North"

  Scenario: Watering a bed completes its reminder for today and says why
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004001" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And exactly 1 "cultivation-log-entry.recorded" outbox records should be staged
    And exactly 1 outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004001" should match:
      | field              | operator | value                    |
      | status             | eq       | completed                |
      | resolutionCode     | eq       | actionLogged             |
      | resolvedAt         | eq       | 2026-12-10T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-10T12:00:00.000Z |
      | metadata.createdBy | eq       | test-grower              |
      | scope              | eq       | bed                      |
      | bedId              | eq       | <North>                  |
      | type               | eq       | watering                 |
      | scheduledDate      | eq       | 2026-12-10               |
      | origin             | eq       | user                     |
    And the stored reminder "5e000000-0000-4000-8000-000000004001" should hold no null

  Scenario: One watering completes every overdue watering of the bed
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004011" due on "2026-11-20" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004012" due on "2026-12-01" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004013" due on "2026-12-09" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000004011, 5e000000-0000-4000-8000-000000004012, 5e000000-0000-4000-8000-000000004013" for the logged work

  Scenario: Watering one day early completes the reminder for tomorrow
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004021" due on "2026-12-11" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004021" for the logged work

  Scenario: The watering of today leaves the one planned in three days
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004031" due on "2026-12-10" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004032" due on "2026-12-13" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004031" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004032" should be unchanged since it was seeded

  Scenario: A pruning does not complete the one planned in three months
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000004041" due on "2027-03-10" exists for the bed "North"
    When I log this work:
      | type    | bed   | date       |
      | pruning | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004041" should be unchanged since it was seeded

  Scenario: A watering does not complete a fertilization
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004051" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004051" should be unchanged since it was seeded

  Scenario: Work on the whole bed completes the reminder of two of its crops
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004061" due on "2026-12-10" exists for the crops "c1, c2"
    When I log this work:
      | type          | bed   | date       |
      | fertilization | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004061" for the logged work

  Scenario: Work on one crop leaves the reminder of the whole bed
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004071" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004072" due on "2026-12-10" exists for the crops "c1"
    When I log this work:
      | type          | crop | date       |
      | fertilization | c1   | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004072" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004071" should be unchanged since it was seeded

  Scenario: Work on one of three crops leaves their reminder whole
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004081" due on "2026-12-10" exists for the crops "c1, c2, c3"
    When I log this work:
      | type          | crop | date       |
      | fertilization | c1   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004081" should be unchanged since it was seeded

  Scenario: Work logged for three crops one by one leaves their reminder whole
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004091" due on "2026-12-10" exists for the crops "c1, c2, c3"
    And this work was logged with its event staged:
      | type          | crop | date       |
      | fertilization | c1   | 2026-12-10 |
      | fertilization | c2   | 2026-12-10 |
    And the reminders consumer has processed staged events
    When I log this work:
      | type          | crop | date       |
      | fertilization | c3   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004091" should be unchanged since it was seeded

  Scenario: Pruning the tomatoes of a mixed bed completes only their reminder
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000004101" due on "2026-12-10" exists for the crops "c1, c2"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000004102" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type    | bed   | plant  | date       |
      | pruning | North | tomato | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004101" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004102" should be unchanged since it was seeded

  Scenario: Reminders already resolved stay as they are
    Given a completed reminder with id "5e000000-0000-4000-8000-000000004111" exists for the bed "North"
    And a dismissed reminder with id "5e000000-0000-4000-8000-000000004112" and reason "Too much rain" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004111" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000004112" should be unchanged since it was seeded

  Scenario Outline: A watering reminder due in <days> days <outcome>
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004121" due on "<dueDay>" exists for the bed "<bed>"
    When I log this work:
      | type     | bed   | date       |
      | watering | <bed> | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004121" should match:
      | field   | operator | value     |
      | status  | eq       | <status>  |
      | version | eq       | <version> |

    Examples:
      | days | outcome       | bed   | dueDay     | status    | version |
      | 7    | is completed  | North | 2026-12-17 | completed | 1       |
      | 8    | stays pending | South | 2026-12-18 | pending   | 0       |

  Scenario: A treatment that names no anomaly leaves the reminder that names one
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000004131" against "aphid" due on "2026-12-10" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000004132" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type      | bed   | date       |
      | treatment | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004132" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004131" should be unchanged since it was seeded

  Scenario: A treatment that names the anomaly completes both reminders
    Given a seeded anomaly "aphid" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000004141" against "aphid" due on "2026-12-10" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000004142" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type      | bed   | anomaly | date       |
      | treatment | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000004141, 5e000000-0000-4000-8000-000000004142" for the logged work

  Scenario: A second fertilization of the same day leaves the one of next week
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004151" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004152" due on "2026-12-17" exists for the bed "North"
    And this work was logged with its event staged:
      | type          | bed   | date       |
      | fertilization | North | 2026-12-10 |
    And the reminders consumer has processed staged events
    When I log this work:
      | type          | bed   | date       |
      | fertilization | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004151" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004152" should be unchanged since it was seeded

  Scenario: Correcting the entry of today leaves the fertilization of next week
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004161" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004162" due on "2026-12-17" exists for the bed "North"
    And this work was logged with its event staged:
      | name  | type          | bed   | date       |
      | wrong | fertilization | North | 2026-12-10 |
    And the reminders consumer has processed staged events
    And the cultivation log entry "wrong" was deleted
    When I log this work:
      | type          | bed   | date       |
      | fertilization | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004161" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004162" should be unchanged since it was seeded

  Scenario: Treating two anomalies on one day completes the reminder of the second
    Given a seeded anomaly "aphid" exists
    And a seeded look-alike anomaly "whitefly" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000004171" against "whitefly" due on "2026-12-13" exists for the bed "North"
    And this work was logged with its event staged:
      | type      | bed   | anomaly | date       |
      | treatment | North | aphid   | 2026-12-10 |
    And the reminders consumer has processed staged events
    When I log this work:
      | type      | bed   | anomaly  | date       |
      | treatment | North | whitefly | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004171" for the logged work

  Scenario: A treatment logged late counts although a later one fought another anomaly
    Given a seeded anomaly "aphid" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000004181" against "aphid" due on "2026-12-10" exists for the bed "North"
    And this work was logged with its event staged:
      | type      | bed   | anomaly  | date       |
      | treatment | North | whitefly | 2026-12-06 |
    When I log this work:
      | type      | bed   | anomaly | date       |
      | treatment | North | aphid   | 2026-12-05 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004181" for the logged work

  Scenario: The reminder of another gardener does not change
    Given another user has a pending watering reminder with id "5e000000-0000-4000-8000-000000004191" due on "2026-12-10" for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004191" should be unchanged since it was seeded

  Scenario: Moving a crop completes its transplant reminder
    Given a growing crop "moved" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-09"
    And a pending transplant reminder with id "5e000000-0000-4000-8000-000000004201" due on "2026-12-10" exists for the crops "moved"
    When I log this work:
      | type       | crop  | from  | to    | date       |
      | transplant | moved | North | South | 2026-12-09 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004201" for the logged work

  Scenario: Work on a bed counts for a crop that lives there but was in another bed when its reminder was planned
    Given a growing crop "moved" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-05"
    And a pending reminder with id "5e000000-0000-4000-8000-000000004211" for the crops "moved" was planned in bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | South | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004211" for the logged work

  Scenario: A refused entry announces nothing and changes no reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004221" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-20 |
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004221" should be unchanged since it was seeded

  Scenario: A reminder that the gardener reopens is not completed again by the same entry
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004231" due on "2026-12-10" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-10 |
    And the reminders consumer has processed staged events
    When I use If-Match '"1"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000004231" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000004231" should match:
      | field          | operator | value   |
      | status         | eq       | pending |
      | resolutionCode | absent   |         |
      | resolvedAt     | absent   |         |
      | version        | eq       | 2       |

  Scenario: An entry announced twice acts once
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004241" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004242" due on "2026-12-13" exists for the bed "North"
    When I log this work:
      | type          | bed   | date       |
      | fertilization | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    And the reminders consumer processes staged events again
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004241" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004242" should be unchanged since it was seeded

  Scenario: An entry deleted before the system reacts changes no reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004251" due on "2026-12-10" exists for the bed "North"
    And this work was logged with its event staged:
      | name  | type     | bed   | date       |
      | wrong | watering | North | 2026-12-10 |
    And the cultivation log entry "wrong" was deleted
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004251" should be unchanged since it was seeded

  Scenario: An id used again after a deletion acts only for its second entry
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000004261" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004262" due on "2026-12-10" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004263" due on "2026-12-13" exists for the bed "North"
    And this work was logged with its event staged:
      | name   | type    | bed   | date       |
      | reused | pruning | North | 2026-12-10 |
    And the cultivation log entry "reused" was deleted
    And 5 minutes pass
    When I log this work:
      | name   | type          | bed   | date       |
      | reused | fertilization | North | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004262" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004261" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000004263" should be unchanged since it was seeded

  Scenario: An entry recorded before the log announced its work changes no reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000004271" due on "2026-12-10" exists for the bed "North"
    And the cultivation log of the user holds:
      | name | type     | scope | bed   | date       |
      | old  | watering | bed   | North | 2026-12-10 |
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004271" should be unchanged since it was seeded
