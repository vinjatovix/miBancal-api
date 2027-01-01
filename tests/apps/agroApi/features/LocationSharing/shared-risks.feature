@locations @anomalyAlerts
Feature: The risks of a shared location
    As a gardener who works in the garden of another person
    I want to see which pests and diseases threaten its crops
    So that I can act in time

    Background:
        Given today is "2026-03-10"
        And a family exists
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "olga" has an activated account
        And a site "Huerta" at 40.4168, -3.7038
        And site "Huerta" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
        And site "Huerta" has typical temperatures of 10 to 20 °C
        And a seeded pest "polilla-de-la-patata" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
            | point | degreeDays |
            | start | 30         |
            | peak  | 162        |
            | end   | 500        |
        And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
            | point | degreeDays |
            | start | 260        |
        And a catalog plant "Patata" names the anomalies "polilla-de-la-patata"
        And a catalog plant "Zanahoria" names the anomalies "mosca-de-la-zanahoria"
        And an outdoor garden bed "Norte" in site "Huerta"
        And a crop "Patatas" of plant "Patata" grows in bed "Norte"
        And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Norte"
        And a site "Privada" at 40.4168, -3.7038
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "olga" has a pending invitation "invitacion" to the location "Huerta"

    Scenario Outline: <gardener> reads the risks of the crops of the shared location
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/anomaly-outlook"
        Then the response status code should be 200
        And the outlook should list exactly the pests "mosca-de-la-zanahoria, polilla-de-la-patata"
        And the outlook window of "polilla-de-la-patata" should affect exactly the crops "Patatas"
        And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Zanahorias"
        And the outlook attention of "polilla-de-la-patata" should be "now"
        And the outlook attention of "mosca-de-la-zanahoria" should be "soon"
        And the gardener "lucia" should read the same garden from "/api/v1/locations/<Huerta>/anomaly-outlook"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: <gardener> does not find the outlook of <location>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<<location>>/anomaly-outlook"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | gardener | location |
            | andres   | Huerta   |
            | nora     | Huerta   |
            | olga     | Huerta   |
            | marta    | Privada  |

    Scenario: The alerts of an editor add the own and the shared locations, by name
        Given the gardener "marta" has a location named "Zaguan"
        And the location "Zaguan" has a bed named "Maceta"
        And the bed "Maceta" has a crop named "Patatas propias" of the catalog plant "Patata"
        And the gardener "marta" has a location named "Azotea"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the anomaly alerts should list exactly the sites "Azotea, Huerta, Zaguan" in order
        And the anomaly alerts of site "Azotea" should have the permission "owner"
        And the anomaly alerts of site "Huerta" should have the permission "editor"
        And the anomaly alerts of site "Zaguan" should have the permission "owner"
        And the anomaly alerts of site "Azotea" should be 0 now and 0 soon
        And the anomaly alerts of site "Huerta" should be 1 now and 1 soon
        And the anomaly alerts of site "Zaguan" should be 1 now and 0 soon
        And the anomaly alert totals should be 2 now and 1 soon
        And response matches OpenAPI contract

    Scenario Outline: A shared location without coordinates is unavailable for <gardener>
        Given a site "Balcon" without coordinates
        And the gardener "marta" edits the location "Balcon"
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the anomaly alerts of site "Balcon" should be unavailable because "noSiteCoordinates"
        And the anomaly alerts of site "Balcon" should have the permission "<permission>"
        And the anomaly alert totals should be 1 now and 1 soon
        And response matches OpenAPI contract

        Examples:
            | gardener | permission |
            | lucia    | owner      |
            | marta    | editor     |

    Scenario: The alerts of the owner hold all their locations and nobody else's
        Given the gardener "marta" has a location named "Azotea"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the anomaly alerts should list exactly the sites "Huerta, Privada" in order
        And the anomaly alerts of site "Huerta" should have the permission "owner"
        And response matches OpenAPI contract

    Scenario Outline: The alerts of <gardener> do not name the location
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the anomaly alerts should list no site
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | andres   |
            | nora     |
            | olga     |
