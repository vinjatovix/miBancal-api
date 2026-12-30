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

  Scenario: Work on a set completes the reminders of its crops and leaves the one of another crop
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004301" due on "2026-12-10" exists for the crops "c1, c2"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004302" due on "2026-12-10" exists for the crops "c2"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004303" due on "2026-12-10" exists for the crops "c1, c2, c3"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004304" due on "2026-12-10" exists for the crops "c3"
    When I log this work:
      | type          | bed   | crops  | date       |
      | fertilization | North | c2, c1 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000004301, 5e000000-0000-4000-8000-000000004302" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004303" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000004304" should be unchanged since it was seeded

  Scenario: Work on more crops than the reminder holds completes it
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004311" due on "2026-12-10" exists for the crops "c1, c3"
    When I log this work:
      | type          | bed   | crops      | date       |
      | fertilization | North | c1, c2, c3 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004311" for the logged work

  Scenario: The tomatoes of a mixed bed leave its reminder, and every plant completes it
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004321" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type          | bed   | crops  | date       |
      | fertilization | North | c1, c2 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004321" should be unchanged since it was seeded
    When I log this work:
      | type          | bed   | crops      | date       |
      | fertilization | North | c1, c2, c3 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004321" for the logged work

  Scenario Outline: Work on the only plant of a pot, <written>, completes the reminder of the pot
    Given a growing crop "lemon" of the plant "tomato" sown on "2026-03-10" grows in bed "South"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004331" due on "2026-12-10" exists for the bed "South"
    When I log this work:
      | type     | bed   | crop   | crops   | date       |
      | watering | South | <crop> | <crops> | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004331" for the logged work

    Examples:
      | written       | crop  | crops |
      | as one crop   | lemon |       |
      | as a set      |       | lemon |

  Scenario: A dead plant that is still in the bed is not needed
    Given a dead crop "d1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004341" due on "2026-12-10" exists for the crops "c1, d1"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004342" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops      | date       |
      | watering | North | c1, c2, c3 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000004341, 5e000000-0000-4000-8000-000000004342" for the logged work

  Scenario Outline: A lettuce removed before the watering of the others is written down is not needed, for work of <when>
    Given the crop "c3" was harvested on "2026-12-09"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004351" due on "2026-12-08" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops  | date   |
      | watering | North | c1, c2 | <date> |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004351" for the logged work

    Examples:
      | when           | date       |
      | today          | 2026-12-10 |
      | an earlier day | 2026-12-08 |

  Scenario: Pruning the tomatoes of a bed completes its reminder once its only lettuce was removed
    Given the crop "c3" was harvested on "2026-12-09"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000004361" due on "2026-12-08" exists for the bed "North"
    When I log this work:
      | type    | bed   | plant  | date       |
      | pruning | North | tomato | 2026-12-08 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004361" for the logged work

  Scenario: A lettuce moved to another bed after the day of the work is still needed
    Given a growing crop "moved" of the plant "lettuce" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-09"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000004371" due on "2026-12-08" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops      | date       |
      | watering | North | c1, c2, c3 | 2026-12-08 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004371" should be unchanged since it was seeded

  Scenario: The harvest of plants already marked as harvested completes its reminders
    Given a harvested crop "h1" of the plant "tomato" sown on "2026-03-10" grows in bed "South"
    And a harvested crop "h2" of the plant "tomato" sown on "2026-03-10" grows in bed "South"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000004381" due on "2026-12-10" exists for the crops "h1, h2"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000004382" due on "2026-12-10" exists for the bed "South"
    When I log this work:
      | type    | bed   | crops  | date       |
      | harvest | South | h1, h2 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000004381, 5e000000-0000-4000-8000-000000004382" for the logged work

  Scenario: Two entries that only together reach the reminder leave it pending
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004391" due on "2026-12-10" exists for the crops "c1, c2, c3"
    And this work was logged with its event staged:
      | type          | bed   | crops  | date       |
      | fertilization | North | c1, c2 | 2026-12-10 |
    And the reminders consumer has processed staged events
    When I log this work:
      | type          | bed   | crops  | date       |
      | fertilization | North | c2, c3 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000004391" should be unchanged since it was seeded

  Scenario: Correcting the crops of the entry of today leaves the fertilization of next week
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004401" due on "2026-12-10" exists for the crops "c1, c2"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000004402" due on "2026-12-17" exists for the crops "c1, c2"
    And this work was logged with its event staged:
      | name  | type          | bed   | crops      | date       |
      | wrong | fertilization | North | c1, c2, c3 | 2026-12-10 |
    And the reminders consumer has processed staged events
    And the cultivation log entry "wrong" was deleted
    When I log this work:
      | type          | bed   | crops  | date       |
      | fertilization | North | c1, c2 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004401" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004402" should be unchanged since it was seeded

  Scenario Outline: The <type> of <done on> completes its reminder
    Given a pending <type> reminder with id "5e000000-0000-4000-8000-000000004401" due on "2026-12-10" exists for the <planned for>
    When I log this work:
      | type   | bed   | crop   | crops   | date       |
      | <type> | North | <crop> | <crops> | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004401" for the logged work
    And exactly 1 reminder should be stored

    Examples:
      | type            | done on  | planned for    | crop | crops  |
      | weeding         | a bed    | bed "North"    |      |        |
      | weeding         | one crop | crops "c1"     | c1   |        |
      | weeding         | a set    | crops "c1, c2" |      | c1, c2 |
      | mulching        | a bed    | bed "North"    |      |        |
      | mulching        | one crop | crops "c1"     | c1   |        |
      | mulching        | a set    | crops "c1, c2" |      | c1, c2 |
      | staking         | a bed    | bed "North"    |      |        |
      | staking         | one crop | crops "c1"     | c1   |        |
      | staking         | a set    | crops "c1, c2" |      | c1, c2 |
      | soilPreparation | a bed    | bed "North"    |      |        |
      | soilPreparation | one crop | crops "c1"     | c1   |        |
      | soilPreparation | a set    | crops "c1, c2" |      | c1, c2 |

  Scenario: Staking every tomato of a bed with a lettuce completes the reminder of the tomatoes
    Given a pending staking reminder with id "5e000000-0000-4000-8000-000000004411" due on "2026-12-10" exists for the crops "c1, c2"
    And a pending staking reminder with id "5e000000-0000-4000-8000-000000004412" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type    | bed   | crops  | date       |
      | staking | North | c1, c2 | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004411" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000004412" should be unchanged since it was seeded

  Scenario: Preparing the soil of a bed without crops completes the preparation that was due
    Given a pending soilPreparation reminder with id "5e000000-0000-4000-8000-000000004421" due on "2026-12-08" exists for the bed "South"
    When I log this work:
      | type            | bed   | date       |
      | soilPreparation | South | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000004421" for the logged work
