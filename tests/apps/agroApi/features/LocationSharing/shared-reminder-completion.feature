@locations
Feature: Complete the reminders of a shared location
    As a gardener who works in the garden of another person
    I want to complete our reminders and leave the work in our log
    So that the owner knows what was done and who did it

    Background:
        Given a family exists
        And the following named plants exist:
            | key    | name   | knowledge.watering.frequency |
            | tomato | Tomato | weekly                       |
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "Norte"
        And the gardener "marta" edits the location "Huerta"

    Scenario: The watering that an editor completes is in the log and the agenda of both
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | creator |
            | riego | Norte | 2026-12-10 | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/reminders/<riego>/completion" with body
            """
            { "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the completion should have recorded 1 entry and planned 1 next reminder
        And the only stored cultivation log entry should belong to "lucia" and name "marta" as its author
        And the stored reminder "riego" should match:
            | field              | operator | value   |
            | userId             | eq       | <lucia> |
            | metadata.updatedBy | eq       | marta   |
        And the next watering after "riego" should be due on "2026-12-17" for the bed "Norte"
        And the gardener "lucia" should read from "/api/v1/cultivation-log-entries?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [{ "type": "watering", "date": "2026-12-10", "recordedBy": "marta" }] }
            """
        And the gardener "lucia" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "userId": "<lucia>" }
            ] }
            """
        And the gardener "marta" should read from "/api/v1/cultivation-log-entries?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [{ "type": "watering", "date": "2026-12-10", "recordedBy": "marta" }] }
            """
        And the gardener "marta" should read from "/api/v1/reminders?filter[bedId][eq]=<Norte>" a body containing
            """
            { "data": [
                { "id": "<riego>", "status": "completed" },
                { "status": "pending", "origin": "system", "scheduledDate": "2026-12-17", "userId": "<lucia>" }
            ] }
            """

    Scenario: An editor cannot complete the work of a day when the crop stood in a place not shared with them
        Given a growing crop "Pimiento" of the plant "tomato" sown on "2026-03-10" grows in bed "Norte" after a move from bed "Secreto" on "2026-12-05"
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop     | day        | creator |
            | riego | Norte | Pimiento | 2026-12-10 | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/reminders/<riego>/completion" with body
            """
            { "type": "watering", "date": "2026-12-03" }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the response body should identify none of "Privada, Secreto"
        And the stored reminders should be unchanged since they were seeded
        And the cultivation log of "lucia" should hold 0 entries

    Scenario: A person without access does not find the reminder to complete
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | creator |
            | riego | Norte | 2026-12-10 | lucia   |
        And the gardener "nora" is signed in
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/reminders/<riego>/completion" with body
            """
            { "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the stored reminders should be unchanged since they were seeded
        And the cultivation log of "lucia" should hold 0 entries
