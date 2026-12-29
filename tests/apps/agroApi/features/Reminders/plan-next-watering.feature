@reminders
Feature: Plan the next watering by itself
  As a gardener
  I want the next watering planned when I log one that was in my agenda
  So that my agenda keeps going without planning each watering by hand

  Background:
    Given a family exists
    And the following named plants exist:
      | key     | name    | knowledge.watering.frequency |
      | tomato  | Tomato  | weekly                       |
      | basil   | Basil   | daily                        |
      | sage    | Sage    | regular                      |
      | cactus  | Cactus  | none                         |
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"

  Scenario: The next watering is counted from the day of the work, not from the day it was due
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006001" due on "2026-12-01" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006001" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006001" should be due on "2026-12-10" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: A later watering that the gardener already planned is enough
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006011" due on "2026-12-03" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006012" due on "2026-12-20" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006011" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000006012" should be unchanged since it was seeded
    And 1 pending reminder should exist for the bed "North"

  Scenario: Three overdue waterings give one next watering
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006021" due on "2026-11-20" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006022" due on "2026-11-30" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006023" due on "2026-11-25" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminders "5e000000-0000-4000-8000-000000006021, 5e000000-0000-4000-8000-000000006022, 5e000000-0000-4000-8000-000000006023" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006022" should be due on "2026-12-10" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: A watering that no reminder asked for plans nothing
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then 0 pending reminders should exist for the bed "North"

  Scenario Outline: A plant watered as "<frequency>" in the catalog gives no next watering
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "<plant>" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006031" due on "2026-12-03" exists for the crops "c1"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006031" for the logged work
    And 0 pending reminders should exist for the bed "North"

    Examples:
      | plant  | frequency |
      | sage   | regular   |
      | cactus | none      |

  Scenario: A mixed bed is watered as often as its thirstiest plant
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006041" due on "2026-12-03" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006041" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006041" should be due on "2026-12-04" for the bed "North"

  Scenario Outline: A logged <type> completes its reminder and plans no other
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending <type> reminder with id "5e000000-0000-4000-8000-000000006051" due on "2026-12-03" exists for the bed "North"
    When I log this work:
      | type   | bed   | date       |
      | <type> | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006051" for the logged work
    And 0 pending reminders should exist for the bed "North"

    Examples:
      | type          |
      | fertilization |
      | pruning       |
      | treatment     |

  Scenario: Ticking off a watering by hand plans nothing
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006061" due on "2026-12-03" exists for the bed "North"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000006061" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    When the reminders consumer processes staged events
    Then 0 pending reminders should exist for the bed "North"

  Scenario Outline: Two waterings logged before the system reacts give one next watering from the last one, <order>
    Given today is "2026-12-06"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006071" due on "2026-12-01" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    And 5 minutes pass
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-06 |
    Then the response status code should be 201
    When <reaction>
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006071" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006071" should be due on "2026-12-13" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

    Examples:
      | order            | reaction                                                        |
      | in order         | the reminders consumer processes staged events                  |
      | in reverse order | the reminders consumer processes staged events in reverse order |

  Scenario: A watering logged late does not move the agenda back
    Given today is "2026-12-06"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006081" due on "2026-12-01" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-06 |
    And the reminders consumer has processed staged events
    And 5 minutes pass
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the next watering after "5e000000-0000-4000-8000-000000006081" should be due on "2026-12-13" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: Crops that now live in two beds get one next watering per bed
    Given today is "2026-12-06"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "moved" of the plant "tomato" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-05"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006091" due on "2026-12-03" exists for the crops "c1, moved"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006091" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006091" should be due on "2026-12-10" for the crops "c1" of the bed "North"
    And the next watering after "5e000000-0000-4000-8000-000000006091" should be due on "2026-12-10" for the crops "moved" of the bed "South"

  Scenario: Work of a past day can leave the next watering already overdue
    Given today is "2026-12-20"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006101" due on "2026-12-01" exists for the bed "North"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006101" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006101" should be due on "2026-12-10" for the bed "North"

  Scenario: The next watering leaves out a crop that died
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a dead crop "c2" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006111" due on "2026-12-03" exists for the crops "c1, c2"
    When I log this work:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006111" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006111" should be due on "2026-12-10" for the crops "c1" of the bed "North"

  Scenario: A next watering that the gardener dismisses does not come back
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006121" due on "2026-12-03" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    And the reminders consumer has processed staged events
    And the next watering after "5e000000-0000-4000-8000-000000006121" is called "next"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/<next>" with body
      """
      { "status": "dismissed" }
      """
    Then the response status code should be 200
    When the reminders consumer processes staged events again
    Then 0 pending reminders should exist for the bed "North"

  Scenario: A next watering that the gardener deletes does not come back
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006131" due on "2026-12-03" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-03 |
    And the reminders consumer has processed staged events
    And the next watering after "5e000000-0000-4000-8000-000000006131" is called "next"
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/<next>"
    Then the response status code should be 204
    When the reminders consumer processes staged events again
    Then 0 pending reminders should exist for the bed "North"

  Scenario: Deleting the entry undoes nothing
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006141" due on "2026-12-03" exists for the bed "North"
    And this work was logged with its event staged:
      | name    | type     | bed   | date       |
      | watered | watering | North | 2026-12-03 |
    And the reminders consumer has processed staged events
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<watered>"
    Then the response status code should be 204
    When the reminders consumer processes staged events again
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006141" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006141" should be due on "2026-12-10" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: The watering of a set of crops plans the next one for those crops
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c3" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006301" due on "2026-12-03" exists for the crops "c1, c2"
    When I log this work:
      | type     | bed   | crops  | date       |
      | watering | North | c1, c2 | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006301" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006301" should be due on "2026-12-10" for the crops "c1, c2" of the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: The next watering of a set leaves out its dead plant
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a dead crop "d1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006311" due on "2026-12-03" exists for the crops "c1, d1, c2"
    When I log this work:
      | type     | bed   | crops  | date       |
      | watering | North | c1, c2 | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006311" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006311" should be due on "2026-12-10" for the crops "c1, c2" of the bed "North"

  Scenario: The watering of every plant of a bed plans the next one of the bed
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006321" due on "2026-12-03" exists for the bed "North"
    When I log this work:
      | type     | bed   | crops  | date       |
      | watering | North | c1, c2 | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006321" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006321" should be due on "2026-12-10" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: A later watering already planned for the same crops is enough
    Given today is "2026-12-03"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006331" due on "2026-12-03" exists for the crops "c1, c2"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006332" due on "2026-12-20" exists for the crops "c1, c2"
    When I log this work:
      | type     | bed   | crops  | date       |
      | watering | North | c1, c2 | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006331" for the logged work
    And the stored reminder "5e000000-0000-4000-8000-000000006332" should be unchanged since it was seeded
    And 1 pending reminder should exist for the bed "North"

  Scenario Outline: The watering of the only plant of a pot, <written>, plans the next one of the pot
    Given today is "2026-12-03"
    And a growing crop "lemon" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000006341" due on "2026-12-03" exists for the bed "North"
    When I log this work:
      | type     | bed       | crop   | crops   | date       |
      | watering | <bedCell> | <crop> | <crops> | 2026-12-03 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the system should have completed the reminder "5e000000-0000-4000-8000-000000006341" for the logged work
    And the next watering after "5e000000-0000-4000-8000-000000006341" should be due on "2026-12-10" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

    Examples:
      | written     | bedCell | crop  | crops |
      | as one crop |         | lemon |       |
      | as a set    | North   |       | lemon |
