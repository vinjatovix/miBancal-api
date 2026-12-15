@thermalProgress
Feature: Thermal progress of a crop
    As a grower
    I want to see how far along each crop is in degree days and when it will be ready
    So that I can plan harvests from the weather my crops actually lived through

    Background:
        Given a family exists
        And a site "Huerta" at 40.4168, -3.7038
        And an outdoor garden bed "Bancal" in site "Huerta"
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days

    # How far along is my crop

    Scenario: A harvest milestone counted from sowing matches the hand sum
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should not have an ETag
        And the crop thermal progress should be tracked as of today
        And the harvest milestone should be counting
        And the harvest milestone should count from 20 days ago
        And the harvest milestone should have accumulated 200 degree days at 20 %

    Scenario Outline: Each day adds the degree days of its clamped temperatures (<min> to <max> °C)
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded <min> to <max> °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated <sum> degree days at <percent> %

        Examples:
            | min | max | sum | percent |
            | 8   | 34  | 200 | 20      |
            | 2   | 8   | 0   | 0       |

    Scenario: A plant without cut-off only raises the temperatures to the base
        Given a plant with base 10 °C and no cut-off has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 12 to 36 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated 280 degree days at 28 %

    Scenario: A milestone past its target shows the day it was reached
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 100       | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be reached
        And the harvest milestone should have accumulated 200 degree days at 100 %
        And the harvest milestone should have been reached 11 days ago

    Scenario: Milestones from different events each start on their own day
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | flowering | 700       | sowing     |
            | harvest   | 1200      | transplant |
            | maturity  | 1500      | sowing     |
        And an outdoor bed "Semillero" of type seedbed in site "Huerta"
        And a crop "Tomatera" sown 30 days ago in bed "Semillero" was moved:
            | to     | daysAgo |
            | Bancal | 10      |
        And site "Huerta" recorded 14 to 26 °C on each of the last 30 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should count from 30 days ago
        And the harvest milestone should count from 10 days ago
        And the maturity milestone should count from 30 days ago
        And the harvest milestone should have accumulated 100 degree days at 8 %

    Scenario: The read without progress keeps its body and its ETag
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should hold exactly the fields "id, userId, bedId, plantId, position, growthStatus, instanceStatus, sownAt, metadata, version"
        And the response should have ETag '"0"'

    Scenario: The read with progress adds only the progress and sends no ETag
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should hold exactly the fields "id, userId, bedId, plantId, position, growthStatus, instanceStatus, sownAt, metadata, version, thermalProgress"
        And the response should not have an ETag

    Scenario: An unknown inclusion is rejected
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=weather"
        Then the response status code should be 400
        And response matches OpenAPI contract

    # When will it be ready

    Scenario: A target reached within the forecast gives that single day
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 290       | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        And site "Huerta" has a forecast of 20 to 30 °C for the next 16 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be expected in 5 days

    Scenario: A target beyond the forecast gives a range from the typical temperatures
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 600       | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        And site "Huerta" has a forecast of 20 to 30 °C for the next 16 days
        And site "Huerta" has typical temperatures of 16 to 26 °C
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be expected between 28 and 32 days ahead

    Scenario: Without typical temperatures the projection beyond the forecast is unavailable
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should not be projected because "typicalTemperaturesUnavailable"

    Scenario: Typical temperatures below the base never reach the target
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" has typical temperatures of 2 to 8 °C
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should not be projected because "notReachedWithinYear"

    Scenario: A cool run that does not reach the target within a year leaves the range open
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 515       | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        And site "Huerta" has a forecast of 20 to 30 °C for the next 16 days
        And site "Huerta" has typical temperatures of 7 to 10 °C
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be expected from 115 days ahead and not before 365 days ahead

    Scenario: With the provider down and nothing cached the projection starts today
        Given a site "Monte" at 42.2406, -8.7207
        And an outdoor garden bed "Ladera" in site "Monte"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 230       | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Ladera"
        And site "Monte" recorded 14 to 26 °C on each of the last 20 days
        And site "Monte" has typical temperatures of 20 to 30 °C
        And the upstream weather provider is unavailable
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be tracked as of today
        And the harvest milestone should be expected between 1 and 2 days ahead

    Scenario: A planned sowing counts from its sowing day
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 30        | sowing    |
        And a crop "Tomatera" to be sown in 5 days grows in bed "Bancal"
        And site "Huerta" has a forecast of 20 to 30 °C for the next 16 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be counting
        And the harvest milestone should count from 5 days ahead
        And the harvest milestone should have accumulated 0 degree days at 0 %
        And the harvest milestone should be expected in 6 days

    # Crops that moved between beds and sites

    Scenario: A sowing milestone uses the weather of each site the crop was at
        Given a site "Finca" at 42.2406, -8.7207
        And an outdoor garden bed "Huerto" in site "Finca"
        And site "Finca" has a forecast of 10 to 20 °C for the next 16 days
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | flowering | 10000     | sowing     |
            | harvest   | 10000     | transplant |
        And a crop "Tomatera" sown 40 days ago in bed "Bancal" was moved:
            | to     | daysAgo |
            | Huerto | 10      |
        And site "Huerta" recorded 20 to 30 °C on each of the last 40 days
        And site "Finca" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should have accumulated 500 degree days at 5 %
        And the harvest milestone should count from 40 days ago

    Scenario: A transplant milestone starts on the move into the garden and counts only the new site
        Given a site "Finca" at 42.2406, -8.7207
        And an outdoor garden bed "Huerto" in site "Finca"
        And site "Finca" has a forecast of 10 to 20 °C for the next 16 days
        And an outdoor bed "Semillero" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | transplant |
        And a crop "Tomatera" sown 40 days ago in bed "Semillero" was moved:
            | to     | daysAgo |
            | Huerto | 10      |
        And site "Huerta" recorded 20 to 30 °C on each of the last 40 days
        And site "Finca" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from 10 days ago
        And the harvest milestone should have accumulated 50 degree days at 5 %

    Scenario: Days in an indoor seedbed add nothing and are counted
        Given an indoor bed "Cocina" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | flowering | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago in bed "Cocina" was moved:
            | to     | daysAgo |
            | Bancal | 5       |
        And site "Huerta" recorded 20 to 30 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should have accumulated 75 degree days at 8 %
        And the crop thermal progress should count 15 days indoors and 0 days without weather

    Scenario: Pricking out between seedbeds does not start a transplant milestone
        Given an outdoor bed "Semillero" of type seedbed in site "Huerta"
        And an outdoor bed "Alveolos" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | transplant |
        And a crop "Tomatera" sown 20 days ago in bed "Semillero" was moved:
            | to       | daysAgo |
            | Alveolos | 15      |
            | Bancal   | 8       |
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from 8 days ago

    Scenario: Moving between garden beds does not reset a transplant milestone
        Given an outdoor garden bed "Bancal Norte" in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | transplant |
        And a crop "Tomatera" sown 20 days ago in bed "Bancal" was moved:
            | to           | daysAgo |
            | Bancal Norte | 8       |
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from 20 days ago

    Scenario: A crop only ever in seedbeds waits for its transplant
        Given an outdoor bed "Semillero" of type seedbed in site "Huerta"
        And an outdoor bed "Alveolos" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | transplant |
        And a crop "Tomatera" sown 10 days ago in bed "Semillero" was moved:
            | to       | daysAgo |
            | Alveolos | 3       |
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should be awaitingTransplant
        And the harvest milestone should hold only the fields "milestone, fromEvent, targetGdd, approximate, state"
        And the crop thermal progress should count 0 days indoors and 0 days without weather

    Scenario: A crop sown in a garden bed counts transplant milestones from sowing
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | transplant |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from 20 days ago

    Scenario: Days at a location deleted since still count
        Given a site "Finca" at 42.2406, -8.7207
        And an outdoor garden bed "Huerto" in site "Finca"
        And site "Finca" has a forecast of 10 to 20 °C for the next 16 days
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | flowering | 10000     | sowing    |
        And a crop "Tomatera" sown 40 days ago in bed "Bancal" was moved:
            | to     | daysAgo |
            | Huerto | 10      |
        And site "Huerta" recorded 20 to 30 °C on each of the last 40 days
        And site "Finca" recorded 10 to 20 °C on each of the last 40 days
        And the site "Huerta" was deleted
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should have accumulated 500 degree days at 5 %

    # Protected beds and missing data never break the read

    Scenario: A plant without thermal profile is reported
        Given a plant without a thermal profile exists
        And a crop "Lechuga" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances/<Lechuga>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "noThermalProfile"

    Scenario: A bed without location is reported as a site without coordinates
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And the bed "Bancal" has no location
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "noSiteCoordinates"

    Scenario: A location without coordinates is reported
        Given a site "Solar" without coordinates
        And an outdoor garden bed "Patio" in site "Solar"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Patio"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "noSiteCoordinates"

    Scenario: A crop in an indoor bed is not tracked
        Given an indoor bed "Cocina" of type container in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Cocina"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "indoor"

    Scenario: A crop in a greenhouse is tracked with a warning
        Given a greenhouse bed "Invernadero" of type raised_bed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Invernadero"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be tracked as of today
        And the crop thermal progress should warn "greenhouse"
        And the harvest milestone should have accumulated 200 degree days at 20 %

    Scenario: A crop in a bed inside a drawn greenhouse is tracked with a warning
        Given a greenhouse named "Túnel" of 600 by 300 is placed at 0, 0 in location "Huerta"
        And a bed "Dentro" with no type is placed at 50, 50 in location "Huerta"
        And the bed "Dentro" is stored with the environment "greenhouse"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Dentro"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should warn "greenhouse"

    Scenario: A crop now outdoors keeps the warning for the days it spent in a greenhouse
        Given a greenhouse bed "Invernadero" of type raised_bed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago in bed "Invernadero" was moved:
            | to     | daysAgo |
            | Bancal | 10      |
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should warn "greenhouse"

    Scenario: An outdoor crop has no warnings
        Given a bed "Era" without environment in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Era"
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should have no warnings

    Scenario: A harvested crop has no milestones
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And the crop "Tomatera" is harvested
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "harvested"

    Scenario: A dead crop has no milestones
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And the crop "Tomatera" died
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should be unavailable because "dead"

    Scenario: Gaps in the stored days add nothing and are counted
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C from 20 to 6 days ago
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated 150 degree days at 15 %
        And the crop thermal progress should count 0 days indoors and 5 days without weather

    Scenario: A site never asked for becomes a registered weather cell
        Given a site "Monte" at 42.2406, -8.7207
        And an outdoor garden bed "Ladera" in site "Monte"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Ladera"
        And no weather cell is registered for coordinates 42.2406, -8.7207
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And a weather cell is registered for coordinates 42.2406, -8.7207

    Scenario: The days after the last stored day come from the forecast's recent days
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C from 20 to 6 days ago
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days and recent days of 20 to 30 °C for the last 7 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated 225 degree days at 23 %
        And the crop thermal progress should count 0 days indoors and 0 days without weather

    Scenario: A day found neither stored nor among the recent days counts as without weather
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C from 20 to 6 days ago
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days and recent days of 20 to 30 °C for the last 3 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated 195 degree days at 20 %
        And the crop thermal progress should count 0 days indoors and 2 days without weather

    # Progress across the crop listing

    Scenario: A page of crops at two sites carries every crop's progress and asks each site's forecast once
        Given a site "Norte" at 43.3623, -8.4115
        And a site "Sur" at 37.3891, -5.9845
        And an outdoor garden bed "BancalNorte" in site "Norte"
        And an outdoor garden bed "BancalSur" in site "Sur"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "BancalNorte"
        And a crop "Haba" sown 10 days ago grows in bed "BancalNorte"
        And a crop "Ajo" sown 15 days ago grows in bed "BancalSur"
        And the shared cache is flushed
        And upstream weather forecast provider is monitored
        When I send a GET user request to "/api/v1/plant-instances?include=thermalProgress&pagination[limit]=100"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field                  | operator | value   |
            | thermalProgress.status | eq       | tracked |
        And exactly 2 upstream weather forecast calls were made

    Scenario: The listing without progress keeps its body
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And each item should hold exactly the fields "id, userId, bedId, plantId, position, growthStatus, instanceStatus, sownAt, metadata, version"

    Scenario: Filtering, sorting and paging with progress return the same page as without it
        Given an outdoor garden bed "BancalEste" in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        And a crop "Haba" sown 10 days ago grows in bed "Bancal"
        And a crop "Ajo" sown 15 days ago grows in bed "BancalEste"
        When I send a GET user request to "/api/v1/plant-instances?filter[bedId][eq]=<Bancal>&sort[sownAt]=asc&pagination[limit]=1&include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the listed crops should be "Col" in order
        And the response body should contain
            """
            {
              "pagination": { "page": 1, "limit": 1, "totalItems": 2, "totalPages": 2 }
            }
            """
        And every item should match:
            | field                  | operator | value   |
            | thermalProgress.status | eq       | tracked |

    Scenario: Filtering by plant with progress returns only that plant's crops
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/plant-instances?filter[plantId][eq]=<plantId>&include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field   | operator | value     |
            | plantId | eq       | <plantId> |
        And the listed crops should be "Col" in order

    Scenario: Filtering by a list of beds returns only the crops of those beds
        Given an outdoor garden bed "BancalEste" in site "Huerta"
        And an outdoor garden bed "BancalOeste" in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        And a crop "Haba" sown 10 days ago grows in bed "BancalEste"
        And a crop "Ajo" sown 15 days ago grows in bed "BancalOeste"
        When I send a GET user request to "/api/v1/plant-instances?filter[bedId][in]=<Bancal>,<BancalEste>&sort[sownAt]=asc"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field | operator | value                 |
            | bedId | in       | <Bancal>,<BancalEste> |
        And the listed crops should be "Col, Haba" in order

    Scenario: The location layout never carries thermal progress
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/locations/<Huerta>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should carry no thermal progress anywhere

    Scenario: A bed read with its crops never embeds their thermal progress
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Col" sown 20 days ago grows in bed "Bancal"
        When I send a GET user request to "/api/v1/beds/<Bancal>?include=plantInstances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And no embedded crop should carry thermal progress

    # Approximate targets say so

    Scenario: A milestone with an approximate target says so in the crop progress
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent | approximate |
            | flowering | 700       | sowing    | no          |
            | harvest   | 1000      | sowing    | yes         |
        And a crop "Tomatera" sown 20 days ago grows in bed "Bancal"
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have an approximate target
        And the flowering milestone should have a precise target

    # Bought seedlings

    Scenario: A sowing milestone of a bought seedling counts its nursery days with the planting site weather
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | sowing     |
            | flowering | 1000      | transplant |
        And a bought seedling "Tomatera" sown 40 days ago and planted 10 days ago grows in bed "Bancal"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from 40 days ago
        And the harvest milestone should have accumulated 200 degree days at 20 %
        And the crop thermal progress should warn "nursery"
        And the crop thermal progress should count 0 days indoors and 0 days without weather

    Scenario: A transplant milestone of a bought seedling counts only the days since planting
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | sowing     |
            | flowering | 1000      | transplant |
        And a bought seedling "Tomatera" sown 40 days ago and planted 10 days ago grows in bed "Bancal"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should count from 10 days ago
        And the flowering milestone should have accumulated 50 degree days at 5 %
        And the flowering milestone should count from a recorded day

    Scenario: A bought seedling planted in a seedbed awaits its transplant
        Given an outdoor bed "Semillero" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | sowing     |
            | flowering | 1000      | transplant |
        And a bought seedling "Tomatera" sown 40 days ago and planted 10 days ago grows in bed "Semillero"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the flowering milestone should be awaitingTransplant
        And the harvest milestone should count from 40 days ago

    Scenario: An estimated sowing day labels only the sowing milestones
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | harvest   | 1000      | sowing     |
            | flowering | 1000      | transplant |
        And a bought seedling "Tomatera" with an estimated sowing day 40 days ago, planted 10 days ago, grows in bed "Bancal"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from an estimated sowing day
        And the flowering milestone should count from a recorded day

    Scenario: A plant with only transplant milestones raises no nursery warning
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | flowering | 1000      | transplant |
        And a bought seedling "Tomatera" sown 40 days ago and planted 10 days ago grows in bed "Bancal"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop thermal progress should have no warnings

    Scenario: Nursery days count outdoors when the seedling was planted in an indoor bed
        Given an indoor bed "Cocina" of type seedbed in site "Huerta"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a bought seedling "Tomatera" sown 40 days ago and planted 20 days ago in bed "Cocina" was moved:
            | to     | daysAgo |
            | Bancal | 10      |
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should have accumulated 150 degree days at 15 %
        And the crop thermal progress should count 10 days indoors and 0 days without weather
        And the crop thermal progress should warn "nursery"

    Scenario: The progress of a crop sown in place carries no nursery label or warning
        Given a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomatera" sown 40 days ago grows in bed "Bancal"
        And site "Huerta" recorded 10 to 20 °C on each of the last 40 days
        When I send a GET user request to "/api/v1/plant-instances/<Tomatera>?include=thermalProgress"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the harvest milestone should count from a recorded day
        And the crop thermal progress should have no warnings
