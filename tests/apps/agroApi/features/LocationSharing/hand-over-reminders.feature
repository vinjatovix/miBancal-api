@locations
Feature: The pending work of what was handed over
    As someone who gave plants to another person
    I want the reminders for them to leave my agenda, and to give none to the other person
    So that nobody has pending work for things that are not theirs

    Background:
        Given today is "2026-12-10"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has these beds:
            | name  | type       |
            | Norte | raised_bed |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name    | type      | x   | y |
            | Bandeja | seedbed   | 0   | 0 |
            | Tiesto  | container | 300 | 0 |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "nora" edits the location "Huerta"
        And the bed "Bandeja" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | mata1 | growing | 2026-03-01 | 10 | 10 |
            | mata2 | growing | 2026-03-01 | 25 | 10 |
            | mata3 | growing | 2026-03-01 | 40 | 10 |
            | mata4 | growing | 2026-03-01 | 55 | 10 |
            | mata5 | growing | 2026-03-01 | 70 | 10 |
            | mata6 | growing | 2026-03-01 | 85 | 10 |
        And the bed "Tiesto" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | menta | growing | 2026-03-01 | 10 | 10 |
        And the gardener "marta" is signed in

    Scenario: The reminder of six crops stays pending for the four that did not leave
        Given the gardener "marta" has these reminders:
            | name  | bed     | crop                                     | type      | day        |
            | todas | Bandeja | mata1, mata2, mata3, mata4, mata5, mata6 | treatment | 2026-12-15 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-12-10",
              "items": [
                { "id": "<mata1>", "version": 0, "bedId": "<Norte>" },
                { "id": "<mata2>", "version": 0, "bedId": "<Norte>" }
              ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "todas" should match:
            | field              | operator | value      |
            | userId             | eq       | <marta>    |
            | bedId              | eq       | <Bandeja>  |
            | status             | eq       | pending    |
            | scheduledDate      | eq       | 2026-12-15 |
            | version            | eq       | 2          |
            | metadata.updatedBy | eq       | system     |
        And the stored reminder "todas" should hold the crops "mata3, mata4, mata5, mata6" in order
        And the gardener "marta" should read "todas" in order from "/api/v1/reminders" in pages of 5
        And the gardener "lucia" should find an empty list in "/api/v1/reminders"
        And the gardener "nora" should find an empty list in "/api/v1/reminders"
        And the gardener "lucia" should get a 404 from "/api/v1/reminders/<todas>"
        And the gardener "nora" should get a 404 from "/api/v1/reminders/<todas>"

    Scenario Outline: The reminders for crops that all left are dismissed by the system, with the events in <order>
        Given the gardener "marta" has these reminders:
            | name | bed     | crop         | type      | day        |
            | dos  | Bandeja | mata1, mata2 | treatment | 2026-12-15 |
            | otra | Bandeja | mata3        | pruning   | 2026-12-16 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-12-10",
              "items": [
                { "id": "<mata1>", "version": 0, "bedId": "<Norte>" },
                { "id": "<mata2>", "version": 0, "bedId": "<Norte>" }
              ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events <order step>
        Then the stored reminder "dos" should match:
            | field              | operator | value                    |
            | userId             | eq       | <marta>                  |
            | status             | eq       | dismissed                |
            | resolutionCode     | eq       | instanceRemoved          |
            | resolvedAt         | eq       | 2026-12-10T12:00:00.000Z |
            | metadata.updatedBy | eq       | system                   |
        And the reminder "otra" should be stored as it was seeded
        And the gardener "lucia" should find an empty list in "/api/v1/reminders"

        Examples:
            | order          | order step        |
            | shuffled order | in shuffled order |
            | reverse order  | in reverse order  |

    Scenario: The work of a container is dismissed with it and the finished one stays with its giver
        Given the bed "Tiesto" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | ralea | growing | 2026-03-01 | 20 | 10 |
        And the crop "ralea" was removed as thinned on "2026-03-25"
        And the gardener "marta" has these reminders:
            | name   | bed    | crop  | type     | day        | status    |
            | riego  | Tiesto |       | watering | 2026-12-15 |           |
            | poda   | Tiesto | menta | pruning  | 2026-12-16 |           |
            | raleo  | Tiesto | ralea | thinning | 2026-12-17 |           |
            | hecho  | Tiesto |       | watering | 2026-12-01 | completed |
            | podado | Tiesto | menta | pruning  | 2026-12-01 | completed |
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-12-10" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "riego" should match:
            | field              | operator | value      |
            | userId             | eq       | <marta>    |
            | bedId              | eq       | <Tiesto>   |
            | status             | eq       | dismissed  |
            | resolutionCode     | eq       | bedRemoved |
            | metadata.updatedBy | eq       | system     |
        And the stored reminder "poda" should match:
            | field              | operator | value           |
            | userId             | eq       | <marta>         |
            | status             | eq       | dismissed       |
            | resolutionCode     | eq       | instanceRemoved |
            | metadata.updatedBy | eq       | system          |
        And the stored reminder "raleo" should match:
            | field              | operator | value      |
            | userId             | eq       | <marta>    |
            | status             | eq       | dismissed  |
            | resolutionCode     | eq       | bedRemoved |
            | metadata.updatedBy | eq       | system     |
        And the reminders "hecho, podado" should be stored as they were seeded
        And the gardener "lucia" should find an empty list in "/api/v1/reminders"
        And the gardener "nora" should find an empty list in "/api/v1/reminders"
        And the gardener "lucia" should get a 404 from "/api/v1/reminders/<riego>"
        And the gardener "lucia" should get a 404 from "/api/v1/reminders/<hecho>"
        And the gardener "nora" should get a 404 from "/api/v1/reminders/<poda>"
        And the gardener "nora" should get a 404 from "/api/v1/reminders/<podado>"
        And the gardener "nora" should get a 404 from "/api/v1/reminders/<raleo>"

    Scenario Outline: A pending <type> of a bed left empty <outcome>
        Given the location "Terraza" has these beds:
            | name  | type    | x   | y |
            | Cajon | seedbed | 600 | 0 |
        And the bed "Cajon" has these crops of the plant:
            | name | status  | sownAt     | x  | y  |
            | sola | growing | 2026-03-01 | 10 | 10 |
        And the gardener "marta" has these reminders:
            | name  | bed   | type   | day        |
            | tarea | Cajon | <type> | 2026-12-15 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-12-10", "items": [{ "id": "<sola>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "tarea" should match:
            | field   | operator | value     |
            | userId  | eq       | <marta>   |
            | bedId   | eq       | <Cajon>   |
            | status  | eq       | <status>  |
            | version | eq       | <version> |

        Examples:
            | type      | outcome                    | status    | version |
            | pruning   | is dismissed               | dismissed | 1       |
            | treatment | is dismissed               | dismissed | 1       |
            | harvest   | is dismissed               | dismissed | 1       |
            | watering  | stays to care for the soil | pending   | 0       |

    Scenario: The pending work that the receiver already had stays with the receiver
        Given the gardener "lucia" has these reminders:
            | name | bed   | type     | day        |
            | suyo | Norte | watering | 2026-12-15 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-12-10", "items": [{ "id": "<mata1>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminders should be unchanged since they were seeded
