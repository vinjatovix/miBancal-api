@locations
Feature: What a shared location does not share yet
    As the owner of a garden
    I want my alerts, reminders and log to stay mine
    So that whoever helps me in the garden does not see or change them

    Background:
        Given today is "2026-03-10"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And a site "Huerta" at 40.4168, -3.7038
        And site "Huerta" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
        And site "Huerta" has typical temperatures of 10 to 20 °C
        And an outdoor garden bed "Norte" in site "Huerta"
        And an outdoor garden bed "Sur" in site "Huerta"
        And the bed "Norte" has a crop named "Tomate" of the plant at 50, 50
        And the gardener "marta" edits the location "Huerta"

    Scenario Outline: <gardener> does not find the outlook of the location
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/anomaly-outlook"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | nora     |

    Scenario Outline: The alerts of <gardener> do not name the location
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the anomaly alerts should list no site
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | nora     |

    Scenario Outline: <gardener> does not see the work of the owner in <route>
        Given the cultivation log holds entries about the bed "Norte" and about the crop "Tomate"
        And the bed "Norte" is the current bed
        And a pending watering reminder with id "5e000000-0000-4000-8000-000000000001" exists for the bed
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                              |
            | marta    | /reminders                                         |
            | marta    | /cultivation-log-entries                           |
            | marta    | /cultivation-log-entries?filter[bedId][eq]=<Norte> |
            | nora     | /reminders                                         |
            | nora     | /cultivation-log-entries                           |
            | nora     | /cultivation-log-entries?filter[bedId][eq]=<Norte> |

    Scenario Outline: <gardener> cannot create a reminder for a bed of the location
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "watering", "scheduledDate": "2026-12-05" }
            """
        Then the response status code should be 404
        And no reminder should be stored with id "5e000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | nora     |

    Scenario Outline: <gardener> cannot log work on a bed of the location
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "watering", "date": "2026-03-09" }
            """
        Then the response status code should be 404
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | nora     |

    Scenario: The log entry of a transplant that an editor makes belongs to the owner
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-03-10", "items": [{ "id": "<Tomate>", "version": 0, "bedId": "<Sur>", "position": { "x": 50, "y": 50 } }] }
            """
        Then the response status code should be 200
        And the domain event consumers process staged events until none remain
        And the cultivation log of "lucia" should hold 1 entry
        And the cultivation log of "marta" should hold 0 entries
