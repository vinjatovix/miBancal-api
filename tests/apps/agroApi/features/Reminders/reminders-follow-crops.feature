@reminders
Feature: Reminders follow the crops that I transplant
    As a gardener
    I want the pending reminders of a plant to go with it when I transplant it
    So that my agenda tells me the work of each bed where the plants are now

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Garden"
        And the location "Garden" has a bed named "North"
        And the location "Garden" has a bed named "South" at 500, 500
        And the gardener "lucia" has a location named "Balcony"
        And the location "Balcony" has a bed named "Pot"
        And the gardener "lucia" is signed in

    Scenario Outline: A pending reminder goes with its crop to the bed <bed>, and nothing else changes
        Given the bed "North" has a crop named "c1" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name        | bed   | crop | type    | status    |
            | mine        | North | c1   | pruning | pending   |
            | done        | North | c1   | pruning | completed |
            | set aside   | North | c1   | pruning | dismissed |
            | bed left    | North |      | pruning | pending   |
            | bed entered | <bed> |      | pruning | pending   |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | c1    | <bed> |
        Then the response status code should be 200
        And the stored reminder "mine" should match:
            | field              | operator | value   |
            | bedId              | eq       | <<bed>> |
            | status             | eq       | pending |
            | version            | eq       | 1       |
            | metadata.updatedBy | eq       | system  |
        And the reminders "done, set aside, bed left, bed entered" should be stored as they were seeded
        And response matches OpenAPI contract

        Examples:
            | bed   |
            | South |
            | Pot   |

    Scenario Outline: A reminder follows its crop again to the bed <bed>
        Given the crop "c1" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-01 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop | type    | editor | version |
            | mine | South | c1   | pruning | system | 1       |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | c1    | <bed> |
        Then the response status code should be 200
        And the stored reminder "mine" should match:
            | field   | operator | value   |
            | bedId   | eq       | <<bed>> |
            | status  | eq       | pending |
            | version | eq       | 2       |
        And 0 pending reminders should exist for the bed "South"
        And response matches OpenAPI contract

        Examples:
            | bed   |
            | Pot   |
            | North |

    Scenario Outline: A transplant refused with <status> changes no reminder
        Given the bed "North" has a crop named "c1" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name | bed   | crop | type    |
            | mine | North | c1   | pruning |
            | bed  | North |      | pruning |
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-12-10", "items": [{ "id": "<c1>", "version": <version>, "bedId": "<South>", "position": { "x": <x>, "y": 50 } }] }
            """
        Then the response status code should be <status>
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status | version | x   |
            | 412    | 7       | 50  |
            | 409    | 0       | 900 |

    Scenario: The original goes with the first growing crop of its set when the crops go to two beds
        Given the bed "North" has 1 dead crop of the plant called "dead"
        And the bed "North" has 2 growing crops of the plant called "a"
        And the bed "North" has 3 growing crops of the plant called "b"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop       | type    |
            | mine | North | dead, a, b | pruning |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | b     | South |
            | a     | Pot   |
        Then the response status code should be 200
        And the stored reminder "mine" should hold the crops "a" in order
        And the stored reminder "mine" should match:
            | field   | operator | value |
            | bedId   | eq       | <Pot> |
            | version | eq       | 1     |
        And the only pending pruning reminder for the crops "b" in the bed "South" is called "part"
        And 0 pending reminders should exist for the bed "North"
        And response matches OpenAPI contract

    Scenario: The harvested crops that stay leave the reminder that goes with the growing ones
        Given the bed "North" has 15 harvested crops of the plant called "done"
        And the bed "North" has 5 growing crops of the plant called "growing"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop          | type    |
            | mine | North | done, growing | pruning |
        When the signed-in gardener transplants on "2026-12-10":
            | crops   | bed   |
            | growing | South |
        Then the response status code should be 200
        And the stored reminder "mine" should hold the crops "growing" in order
        And the stored reminder "mine" should match:
            | field | operator | value   |
            | bedId | eq       | <South> |
        And 1 pending reminder should exist for the bed "South"
        And 0 pending reminders should exist for the bed "North"
        And response matches OpenAPI contract

    Scenario: The harvested crops stay in the reminder of those that still grow in their bed
        Given the bed "North" has 10 growing crops of the plant called "stay"
        And the bed "North" has 5 harvested crops of the plant called "done"
        And the bed "North" has 5 growing crops of the plant called "leave"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop              | type    |
            | mine | North | stay, done, leave | pruning |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | leave | South |
        Then the response status code should be 200
        And the stored reminder "mine" should hold the crops "stay, done" in order
        And the stored reminder "mine" should match:
            | field | operator | value   |
            | bedId | eq       | <North> |
        And the only pending pruning reminder for the crops "leave" in the bed "South" is called "part"
        And response matches OpenAPI contract

    Scenario: The reminders of crops that move one by one are not joined when they meet again
        Given the bed "North" has a crop named "last" of the plant at 20, 20
        And the crop "first" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-09 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop  | type    | editor | version |
            | mine | North | last  | pruning | system | 1       |
            | part | South | first | pruning | system | 1       |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | last  | South |
        Then the response status code should be 200
        And 2 pending reminders should exist for the bed "South"
        And the stored reminder "mine" should hold the crops "last" in order
        And the reminder "part" should be stored as it was seeded
        And response matches OpenAPI contract

    Scenario: Work on all the crops of one part completes only that one
        Given the crop "moved" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-09 |
        And the bed "North" has a crop named "stays" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name | bed   | crop  | day        | editor | version |
            | mine | North | stays | 2026-12-10 | system | 1       |
            | part | South | moved | 2026-12-10 | system | 1       |
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000002", "scope": "bed", "bedId": "<South>", "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "part" should match:
            | field          | operator | value        |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the reminder "mine" should be stored as it was seeded

    Scenario: A reminder left in the old bed of a crop goes to the new one when its move is processed
        Given the crop "c1" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-10 |
        And the bed "North" has a crop named "c2" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | type       | day        |
            | late | North | c1     | pruning    | 2026-12-20 |
            | both | North | c1, c2 | transplant | 2026-12-10 |
        And the move of the crop "c1" from bed "North" to bed "South" on "2026-12-10" is staged
        When the reminders consumer processes staged events
        And the reminders consumer processes staged events again
        Then the stored reminder "late" should match:
            | field              | operator | value   |
            | bedId              | eq       | <South> |
            | status             | eq       | pending |
            | version            | eq       | 1       |
            | metadata.updatedBy | eq       | system  |
        And the stored reminder "both" should hold the crops "c2" in order
        And the stored reminder "both" should match:
            | field   | operator | value   |
            | bedId   | eq       | <North> |
            | version | eq       | 1       |
        And the only pending transplant reminder for the crops "c1" in the bed "South" is called "part"
