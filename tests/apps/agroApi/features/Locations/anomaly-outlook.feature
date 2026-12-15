@locations @anomalyOutlook
Feature: When are spring pests due at my site
  In order to net, trap or inspect in time
  As a grower
  I want to see, for each spring pest, when its first adults are expected at my location

  Background:
    Given today is "2026-03-10"
    And a site "Huerta" at 40.4168, -3.7038
    And site "Huerta" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
    And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
    And site "Huerta" has typical temperatures of 10 to 20 °C

  Scenario: The accumulated degree days are those of the completed days since the count-from day
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be available as of "2026-03-10" in the north hemisphere
    And the outlook window of "mosca-de-la-zanahoria" should be
      """
      {
        "slug": "mosca-de-la-zanahoria",
        "name": "mosca-de-la-zanahoria anomaly",
        "countFrom": "2026-01-01",
        "started": true,
        "accumulatedDegreeDays": 102,
        "daysWithoutWeather": 0,
        "approximate": false,
        "flights": [
          {
            "generation": 1,
            "state": "expected",
            "thresholds": [
              {
                "point": "start",
                "degreeDays": 260,
                "approximate": false,
                "state": "expected",
                "projection": { "kind": "forecast", "expectedAt": "2026-03-25" }
              }
            ]
          }
        ],
        "affectedCrops": [],
        "remedies": [],
        "attention": "soon"
      }
      """

  Scenario: A threshold already exceeded shows the day it was reached
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-20"
    And flight 1 of "mosca-de-la-zanahoria" should be over
    And the outlook attention of "mosca-de-la-zanahoria" should be "none"

  Scenario: A threshold reached within the forecast gives that single day
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 162        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-03-15"
    And the outlook attention of "mosca-de-la-zanahoria" should be "soon"

  Scenario: A threshold beyond the forecast gives a range from typical temperatures
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected between "2026-04-15" and "2026-04-22"
    And the outlook attention of "mosca-de-la-zanahoria" should be "watch"

  Scenario: Each point of the first flight is reached or projected on its own, in order
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
      | peak  | 162        |
      | end   | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the thresholds of flight 1 of "mosca-de-la-zanahoria" should be "start,peak,end" in order
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-20"
    And the peak threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-03-15"
    And the end threshold of flight 1 of "mosca-de-la-zanahoria" should be expected between "2026-04-15" and "2026-04-22"
    And the outlook attention of "mosca-de-la-zanahoria" should be "now"

  Scenario: A pest counted from a later day has not started and is projected from that day
    Given today is "2026-02-10"
    And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-col" with base 5 °C counted from month 3 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 100        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook window of "mosca-de-la-col" should not have started, counting from "2026-03-01"
    And the start threshold of flight 1 of "mosca-de-la-col" should be expected between "2026-03-09" and "2026-03-12"

  Scenario: A converted threshold is marked approximate
    Given a seeded pest "carpocapsa" with base 10 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays | approximate |
      | start | 97.2       | yes         |
      | peak  | 200        |             |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "carpocapsa" should be marked approximate
    And the peak threshold of flight 1 of "carpocapsa" should be marked precise

  Scenario: Only active pests with a model are listed, by slug
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    And a seeded pest "carpocapsa" with base 10 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 97         |
    And a seeded pest "mosca-retirada" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    And the seeded anomaly "mosca-retirada" is soft-deleted
    And a seeded anomaly "pulgon" in category "pest" without an emergence model
    And a seeded anomaly "mildiu" in category "disease" without an emergence model
    And a seeded anomaly "clorosis" in category "disorder" without an emergence model
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the pests "carpocapsa,mosca-de-la-zanahoria"
    And every item should match:
      | field              | operator | value      |
      | countFrom          | eq       | 2026-01-01 |
      | daysWithoutWeather | eq       | 0          |
      | approximate        | eq       | false      |

  Scenario: The beds and crops of the location do not change the list of pests
    Given a family exists
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a greenhouse bed "Invernadero" of type in_ground in site "Huerta"
    And an indoor bed "Salón" of type container in site "Huerta"
    And a plant with base 10 °C and cut-off 30 °C has the milestones:
      | milestone | targetGdd | fromEvent |
      | harvest   | 1000      | sowing    |
    And a crop "Tomatera" sown 20 days ago grows in bed "Invernadero"
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 162        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the pests "mosca-de-la-zanahoria"
    And the outlook window of "mosca-de-la-zanahoria" should have accumulated 102 degree days from "2026-01-01"
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-03-15"
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops ""
    And the outlook should list exactly the crops without an anomaly list "Tomatera"

  Scenario: Another user's location is not found
    When I send a GET admin request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: A deleted location is not found
    Given the site "Huerta" was deleted
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: The outlook needs a session
    When I send a GET request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: Reading an outlook asks for the forecast once, whatever the number of pests
    Given the shared cache is flushed
    And upstream weather forecast provider is monitored
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    And a seeded pest "mosca-de-la-col" with base 6 °C counted from month 3 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 160        |
    And a seeded pest "carpocapsa" with base 10 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 97         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 1 upstream weather forecast call was made

  Scenario: A cached forecast is not asked for again
    Given upstream weather forecast provider is monitored
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 0 upstream weather forecast calls were made
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-03-25"

  # Missing data and other hemispheres

  Scenario: A location without coordinates says so and lists no pest
    Given a site "Sin mapa" without coordinates
    When I send a GET user request to "/api/v1/locations/<Sin mapa>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be unavailable because "noSiteCoordinates"

  Scenario: A catalog without models gives an empty outlook
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be available as of "2026-03-10" in the north hemisphere
    And the outlook should list no pest

  Scenario: Seven days without weather still give dates
    Given a site "Terraza" at 41.3874, 2.1686
    And site "Terraza" recorded 4 to 8 °C from "2026-01-08" to "2026-03-09"
    And site "Terraza" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 151.5      |
    When I send a GET user request to "/api/v1/locations/<Terraza>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook window of "mosca-de-la-zanahoria" should count 7 days without weather
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-03-15"

  Scenario: The eighth day without weather removes the dates of the points not reached yet
    Given a site "Terraza" at 41.3874, 2.1686
    And site "Terraza" recorded 4 to 8 °C from "2026-01-09" to "2026-03-09"
    And site "Terraza" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
      | peak  | 150        |
    When I send a GET user request to "/api/v1/locations/<Terraza>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook window of "mosca-de-la-zanahoria" should count 8 days without weather
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-28"
    And the peak threshold of flight 1 of "mosca-de-la-zanahoria" should not be projected because "weatherHistoryIncomplete"

  Scenario: A site read for the first time starts being tracked for weather history
    Given a site "Nuevo" at 37.3891, -5.9845
    And upstream weather forecast provider is monitored
    When I send a GET user request to "/api/v1/locations/<Nuevo>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And a weather cell is registered for coordinates 37.3891, -5.9845

  Scenario: Without a forecast the projection starts today with typical temperatures
    Given the shared cache is flushed
    And the upstream weather provider is unavailable
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 162        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be available as of "2026-03-10" in the north hemisphere
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected between "2026-03-15" and "2026-03-17"

  Scenario: A site without typical temperatures says so beyond the forecast
    Given a site "Terraza" at 41.3874, 2.1686
    And site "Terraza" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
    And site "Terraza" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 500        |
    When I send a GET user request to "/api/v1/locations/<Terraza>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should not be projected because "typicalTemperaturesUnavailable"

  Scenario: A point too far away is open-ended at the season end or not reached this season
    Given a site "Loma" at 43.3623, -8.4115
    And site "Loma" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
    And site "Loma" has a forecast of 10 to 20 °C for the next 16 days
    And site "Loma" has typical temperatures of 4 to 8 °C
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 800        |
      | peak  | 2000       |
    When I send a GET user request to "/api/v1/locations/<Loma>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected from "2026-10-27" and not before "2026-12-31"
    And the peak threshold of flight 1 of "mosca-de-la-zanahoria" should not be projected because "notReachedWithinYear"

  Scenario: A southern site counts six months later
    Given today is "2026-07-10"
    And a site "Sur" at -34.6037, -58.3816
    And site "Sur" recorded 4 to 8 °C from "2026-07-01" to "2026-07-09"
    And site "Sur" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 43.5       |
    When I send a GET user request to "/api/v1/locations/<Sur>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be available as of "2026-07-10" in the south hemisphere
    And the outlook window of "mosca-de-la-zanahoria" should have accumulated 13.5 degree days from "2026-07-01"
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should be expected on "2026-07-12"
    And every item should match:
      | field       | operator | value |
      | approximate | eq       | true  |

  Scenario: A day the shifted month does not have becomes its last day
    Given today is "2027-03-10"
    And a site "Sur" at -34.6037, -58.3816
    And site "Sur" recorded 4 to 8 °C from "2027-02-28" to "2027-03-09"
    And site "Sur" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-otono" with base 5 °C counted from month 8 day 31 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 45         |
    When I send a GET user request to "/api/v1/locations/<Sur>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook window of "mosca-de-otono" should have accumulated 15 degree days from "2027-02-28"

  Scenario: Points reached stay reached for the rest of the season
    Given today is "2026-12-20"
    And site "Huerta" recorded 4 to 8 °C from "2026-03-10" to "2026-12-19"
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
      | peak  | 60         |
      | end   | 90         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-20"
    And the peak threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-02-09"
    And the end threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-03-01"

  # Flights of the season

  Scenario: A pest whose flights have all ended needs no attention
    Given today is "2026-12-20"
    And site "Huerta" recorded 4 to 8 °C from "2026-03-10" to "2026-12-19"
    And a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
      | 2      | start | 90         |
      | 2      | end   | 120        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,over"
    And the outlook attention of "carpocapsa" should be "none"

  Scenario: A stored single flight without an end is under way for a week after its start
    Given today is "2026-01-26"
    And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-col" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-col" should have been reached on "2026-01-20"
    And flight 1 of "mosca-de-la-col" should be underway
    And the outlook attention of "mosca-de-la-col" should be "now"

  Scenario: A stored single flight without an end is over a week after its start
    Given today is "2026-01-27"
    And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
    And a seeded pest "mosca-de-la-col" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And flight 1 of "mosca-de-la-col" should be over
    And the outlook attention of "mosca-de-la-col" should be "none"

  Scenario: An end reached on the start day closes the flight the same day
    Given a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 29         |
      | end   | 30         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the start threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-20"
    And the end threshold of flight 1 of "mosca-de-la-zanahoria" should have been reached on "2026-01-20"
    And flight 1 of "mosca-de-la-zanahoria" should be over

  Scenario: The second flight due on a forecast day gives soon
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
      | 2      | start | 162        |
      | 2      | end   | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,expected"
    And the start threshold of flight 2 of "carpocapsa" should be expected on "2026-03-15"
    And the outlook attention of "carpocapsa" should be "soon"

  Scenario: The second flight projected from typical temperatures gives watch
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
      | 2      | start | 500        |
      | 2      | end   | 600        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,expected"
    And the start threshold of flight 2 of "carpocapsa" should be expected between "2026-04-15" and "2026-04-22"
    And the outlook attention of "carpocapsa" should be "watch"

  Scenario: The second flight under way gives now
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
      | 2      | start | 90         |
      | 2      | end   | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,underway"
    And the outlook attention of "carpocapsa" should be "now"

  Scenario: A first flight without an end is over once the second starts
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 2      | start | 90         |
      | 2      | end   | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,underway"
    And the outlook attention of "carpocapsa" should be "now"

  Scenario: Two overlapping flights are both under way
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 500        |
      | 2      | start | 90         |
      | 2      | end   | 600        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "underway,underway"
    And the outlook attention of "carpocapsa" should be "now"

  Scenario: A first flight ending on the day the second starts
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 90         |
      | 2      | start | 90         |
      | 2      | end   | 500        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the end threshold of flight 1 of "carpocapsa" should have been reached on "2026-03-01"
    And the start threshold of flight 2 of "carpocapsa" should have been reached on "2026-03-01"
    And the flights of "carpocapsa" should be "over,underway"

  Scenario: A pest whose first flight had no end and second flight has ended needs no attention
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 2      | start | 60         |
      | 2      | end   | 90         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,over"
    And the outlook attention of "carpocapsa" should be "none"

  Scenario: Three flights show the ones over, under way and still to come together
    Given a seeded pest "carpocapsa" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
      | 2      | start | 90         |
      | 2      | end   | 162        |
      | 3      | start | 500        |
      | 3      | end   | 600        |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the flights of "carpocapsa" should be "over,underway,expected"
    And the outlook attention of "carpocapsa" should be "now"
