@locations
Feature: The work of an editor updates the shared reminders
    As the owner of a garden
    I want the work that others write down to update our agenda as mine does
    So that nobody does again what is already done

    Background:
        Given a family exists
        And the following named plants exist:
            | key    | name   | knowledge.watering.frequency |
            | tomato | Tomato | weekly                       |
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "Norte"
        And the gardener "marta" edits the location "Huerta"

    Scenario Outline: The watering that <gardener> logs completes the reminder and plans the next one for both
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | creator |
            | riego | Norte | 2026-12-10 | lucia   |
        And the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the next watering after "riego" should be due on "2026-12-17" for the bed "Norte"
        And 1 pending reminder should exist for the bed "Norte"
        And the gardener "lucia" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed", "resolutionCode": "actionLogged" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "userId": "<lucia>" }
            ] }
            """
        And the gardener "marta" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed", "resolutionCode": "actionLogged" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "userId": "<lucia>" }
            ] }
            """

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: The recovery that <gardener> logs dismisses the treatment for both
        Given a seeded anomaly "aphid" exists
        And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000001" against "aphid" due on "2026-12-20" exists for the bed "Norte"
        And the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "recovery", "date": "2026-12-10", "details": { "anomalySlug": "aphid" } }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the gardener "lucia" should read from "/api/v1/reminders/5e000000-0000-4000-8000-000000000001" a body containing
            """
            { "status": "dismissed", "resolutionCode": "anomalyRecovered" }
            """
        And the gardener "marta" should read from "/api/v1/reminders/5e000000-0000-4000-8000-000000000001" a body containing
            """
            { "status": "dismissed", "resolutionCode": "anomalyRecovered" }
            """

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario: An editor cannot delete the next watering that the system planned after theirs
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | creator |
            | riego | Norte | 2026-12-10 | marta   |
        And this work was logged with its event staged:
            | type     | bed   | date       |
            | watering | Norte | 2026-12-10 |
        And the reminders consumer has processed staged events
        And the next watering after "riego" is called "siguiente"
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<siguiente>"
        Then the response status code should be 403
        And 1 pending reminder should exist for the bed "Norte"
        And response matches OpenAPI contract

    Scenario: An editor dismisses the next watering that the system planned after theirs
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | creator |
            | riego | Norte | 2026-12-10 | marta   |
        And this work was logged with its event staged:
            | type     | bed   | date       |
            | watering | Norte | 2026-12-10 |
        And the reminders consumer has processed staged events
        And the next watering after "riego" is called "siguiente"
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<siguiente>" with body
            """
            { "status": "dismissed" }
            """
        Then the response status code should be 200
        And 0 pending reminders should exist for the bed "Norte"
        And response matches OpenAPI contract

    Scenario: The watering that an editor logs for every plant of a set completes its reminder and plans the next one for both
        Given a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "Norte"
        And a growing crop "c3" of the plant "tomato" sown on "2026-03-10" grows in bed "Norte"
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop   | day        | creator |
            | riego | Norte | c1, c2 | 2026-12-10 | lucia   |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<c1>", "<c2>"], "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the next watering after "riego" should be due on "2026-12-17" for the crops "c1, c2" of the bed "Norte"
        And the gardener "lucia" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed", "resolutionCode": "actionLogged" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "plantInstanceIds": ["<c1>", "<c2>"] }
            ] }
            """
        And the gardener "marta" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed", "resolutionCode": "actionLogged" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "plantInstanceIds": ["<c1>", "<c2>"] }
            ] }
            """
