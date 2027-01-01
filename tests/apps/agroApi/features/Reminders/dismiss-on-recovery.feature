@reminders
Feature: Dismiss the treatments that a recovery makes unnecessary
  As a gardener
  I want the pending treatments against an anomaly to leave my agenda when I log that it is over
  So that I do not spend product on crops that no longer need it

  Background:
    Given a family exists
    And the following named plants exist:
      | key     | name    | knowledge.watering.frequency |
      | tomato  | Tomato  | weekly                       |
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-10"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c3" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a seeded anomaly "aphid" exists

  Scenario: The recovery of a bed dismisses its treatments against the anomaly, whatever their day
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005001" against "aphid" due on "2026-12-01" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005002" against "aphid" due on "2027-01-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And exactly 1 "cultivation-log-entry.recorded" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000005001" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | anomalyRecovered         |
      | resolvedAt         | eq       | 2026-12-10T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | anomalySlug        | eq       | aphid                    |
      | scheduledDate      | eq       | 2026-12-01               |
    And the stored reminder "5e000000-0000-4000-8000-000000005001" should hold no null
    And the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005002" because the anomaly is over

  Scenario: Treatments that the system and the gardener planned are both dismissed
    Given a pending system treatment with id "5e000000-0000-4000-8000-000000005011" for anomaly "aphid" due on "2026-12-12" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005012" against "aphid" due on "2026-12-12" exists for the bed "North"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminders "5e000000-0000-4000-8000-000000005011, 5e000000-0000-4000-8000-000000005012" because the anomaly is over

  Scenario: Treatments against another anomaly or against none stay
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005021" against "whitefly" due on "2026-12-10" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005022" due on "2026-12-10" exists for the bed "North"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000005021" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000005022" should be unchanged since it was seeded

  Scenario: The treatments of another bed stay
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005031" against "aphid" due on "2026-12-10" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005032" against "aphid" due on "2026-12-10" exists for the bed "South"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005031" because the anomaly is over
    And the stored reminder "5e000000-0000-4000-8000-000000005032" should be unchanged since it was seeded

  Scenario: The recovery of one crop leaves the treatment of the whole bed
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005041" against "aphid" due on "2026-12-10" exists for the bed "North"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005042" against "aphid" due on "2026-12-10" exists for the crops "c1"
    When I log this work:
      | type     | crop | anomaly | date       |
      | recovery | c1   | aphid   | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005042" because the anomaly is over
    And the stored reminder "5e000000-0000-4000-8000-000000005041" should be unchanged since it was seeded

  Scenario: The recovery of one of three crops leaves their treatment whole
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005051" against "aphid" due on "2026-12-10" exists for the crops "c1, c2, c3"
    When I log this work:
      | type     | crop | anomaly | date       |
      | recovery | c1   | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000005051" should be unchanged since it was seeded

  Scenario: A completed treatment stays completed
    Given a system treatment with id "5e000000-0000-4000-8000-000000005061" for anomaly "aphid" was completed by the system for the bed "North"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000005061" should be unchanged since it was seeded

  Scenario: The recovery of a bed dismisses the treatment of two of its crops
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005071" against "aphid" due on "2026-12-20" exists for the crops "c1, c2"
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005071" because the anomaly is over

  Scenario: An anomaly retired from the catalog after its recovery was logged still clears its treatments
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005081" against "aphid" due on "2026-12-20" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    And the seeded anomaly "aphid" is soft-deleted
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005081" because the anomaly is over

  Scenario: A treatment the gardener reopens stays pending until a new recovery is logged
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005091" against "aphid" due on "2026-12-20" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    And the reminders consumer has processed staged events
    And 5 minutes pass
    When I use If-Match '"1"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000005091" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000005091" should match:
      | field          | operator | value   |
      | status         | eq       | pending |
      | resolutionCode | absent   |         |
      | version        | eq       | 2       |
    When I log this work:
      | type     | bed   | anomaly | date       |
      | recovery | North | aphid   | 2026-12-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000005091" should match:
      | field          | operator | value            |
      | status         | eq       | dismissed        |
      | resolutionCode | eq       | anomalyRecovered |
      | version        | eq       | 3                |

  Scenario: The recovery of a set dismisses the treatments of its crops and leaves the one that has another crop
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005301" against "aphid" due on "2026-12-20" exists for the crops "c1, c2"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005302" against "aphid" due on "2026-12-20" exists for the crops "c2"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005303" against "aphid" due on "2026-12-20" exists for the crops "c1, c3"
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000005304" against "aphid" due on "2026-12-20" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops  | anomaly | date       |
      | recovery | North | c1, c2 | aphid   | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminders "5e000000-0000-4000-8000-000000005301, 5e000000-0000-4000-8000-000000005302" because the anomaly is over
    And the stored reminder "5e000000-0000-4000-8000-000000005303" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000005304" should be unchanged since it was seeded

  Scenario: The recovery of every plant of a bed dismisses the treatment of the bed
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000005311" against "aphid" due on "2026-12-20" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops      | anomaly | date       |
      | recovery | North | c3, c1, c2 | aphid   | 2026-12-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have dismissed the reminder "5e000000-0000-4000-8000-000000005311" because the anomaly is over
