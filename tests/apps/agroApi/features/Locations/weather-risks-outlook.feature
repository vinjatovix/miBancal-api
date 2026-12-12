@locations @anomalyOutlook @weatherRisks
Feature: Which diseases and pests are in season or have infection conditions at my site
  In order to inspect my crops in season and protect them when an infection period comes
  As a grower
  I want to see, day by day, when a disease or a pest is in season and when the weather meets its infection criteria

  Background:
    Given a site "Huerta" at 40.4168, -3.7038

  # In season: watch, never permanent alerts in summer

  Scenario: A pest of every month is in season in summer and only asks to watch
    Given today is "2026-07-15"
    And a seeded pest "arana-roja" with the weather risk
      """
      {
        "riskSeason": {
          "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          "meanTemperature": { "min": 12, "max": 32 }
        }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 25   |
      | 2026-07-15 | 2026-07-30 | forecast | 26   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be available as of "2026-07-15" in the north hemisphere
    And the weather risk of "arana-roja" should be
      """
      {
        "slug": "arana-roja",
        "name": "arana-roja anomaly",
        "category": "pest",
        "approximate": false,
        "daysWithoutWeather": 0,
        "affectedCrops": [],
        "remedies": [],
        "attention": "watch"
      }
      """
    And the weather risk of "arana-roja" should mark the days:
      | from       | to         | inSeason |
      | 2026-07-08 | 2026-07-30 | true     |
    And the weather risk of "arana-roja" should report no infection event

  Scenario: A pest without infection criteria is never at now or soon, whatever the past, today or forecast days
    Given today is "2026-07-15"
    And a seeded pest "mosca-blanca" with the weather risk
      """
      {
        "riskSeason": {
          "months": [5, 6, 7, 8, 9, 10],
          "meanTemperature": { "min": 15, "max": 30 }
        }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 22   |
      | 2026-07-15 | 2026-07-20 | forecast | 31   |
      | 2026-07-21 | 2026-07-30 | forecast | 24   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mosca-blanca" should mark the days:
      | from       | to         | inSeason |
      | 2026-07-08 | 2026-07-14 | true     |
      | 2026-07-15 | 2026-07-20 | false    |
      | 2026-07-21 | 2026-07-30 | true     |
    And the weather risk of "mosca-blanca" should never be at attention now or soon
    And the outlook attention of "mosca-blanca" should be "watch"

  Scenario: A disease in season whose infection criteria are met on no day only asks to watch
    Given today is "2026-07-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-07-08 | 2026-07-14 | stored   | 25   | 2          |
      | 2026-07-15 | 2026-07-30 | forecast | 26   | 3          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should mark the days:
      | from       | to         | inSeason | infection |
      | 2026-07-08 | 2026-07-30 | true     | notMet    |
    And the weather risk of "mildiu" should report no infection event
    And the outlook attention of "mildiu" should be "watch"

  # Infection events: soon, now, then watch

  Scenario: Two qualifying forecast days after today are an expected infection event
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-06-08 | 2026-06-14 | stored   | 20   | 2          |
      | 2026-06-15 | 2026-06-17 | forecast | 20   | 2          |
      | 2026-06-18 | 2026-06-19 | forecast | 20   | 8          |
      | 2026-06-20 | 2026-06-30 | forecast | 20   | 2          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should mark the days:
      | from       | to         | inSeason | infection |
      | 2026-06-08 | 2026-06-17 | true     | notMet    |
      | 2026-06-18 | 2026-06-19 | true     | met       |
      | 2026-06-20 | 2026-06-30 | true     | notMet    |
    And the weather risk of "mildiu" should report the infection events:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-06-18 | 2026-06-19       | 2026-06-19 | expected |
    And the outlook attention of "mildiu" should be "soon"

  Scenario: A run of qualifying days that includes today is an infection event under way
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-06-08 | 2026-06-13 | stored   | 20   | 2          |
      | 2026-06-14 | 2026-06-14 | stored   | 20   | 8          |
      | 2026-06-15 | 2026-06-15 | forecast | 20   | 9          |
      | 2026-06-16 | 2026-06-30 | forecast | 20   | 2          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should report the infection events:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-06-14 | 2026-06-15       | 2026-06-15 | underWay |
    And the outlook attention of "mildiu" should be "now"

  Scenario: An infection event that ended in the last week asks to watch
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-06-08 | 2026-06-09 | stored   | 20   | 2          |
      | 2026-06-10 | 2026-06-11 | stored   | 20   | 8          |
      | 2026-06-12 | 2026-06-14 | stored   | 20   | 2          |
      | 2026-06-15 | 2026-06-30 | forecast | 20   | 2          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should report the infection events:
      | firstDay   | requirementMetOn | lastDay    | timing |
      | 2026-06-10 | 2026-06-11       | 2026-06-11 | ended  |
    And the outlook attention of "mildiu" should be "watch"

  Scenario: Qualifying weather in a month outside the season is no infection event
    Given today is "2026-06-15"
    And a seeded disease "mildiu-tardio" with the weather risk
      """
      {
        "riskSeason": { "months": [7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-06-08 | 2026-06-14 | stored   | 20   | 9          |
      | 2026-06-15 | 2026-06-30 | forecast | 20   | 9          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu-tardio" should mark the days:
      | from       | to         | inSeason | infection |
      | 2026-06-08 | 2026-06-30 | false    | notMet    |
    And the weather risk of "mildiu-tardio" should report no infection event
    And the weather risk of "mildiu-tardio" should count 0 days without weather
    And the outlook attention of "mildiu-tardio" should be "none"

  Scenario: A day without humid hours breaks a run of qualifying days
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-06-08 | 2026-06-14 | stored   | 20   | 2          |
      | 2026-06-15 | 2026-06-17 | forecast | 20   | 2          |
      | 2026-06-18 | 2026-06-18 | forecast | 20   | 8          |
      | 2026-06-19 | 2026-06-19 | forecast | 20   |            |
      | 2026-06-20 | 2026-06-20 | forecast | 20   | 8          |
      | 2026-06-21 | 2026-06-30 | forecast | 20   | 2          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should mark the days:
      | from       | to         | inSeason | infection      |
      | 2026-06-08 | 2026-06-17 | true     | notMet         |
      | 2026-06-18 | 2026-06-18 | true     | met            |
      | 2026-06-19 | 2026-06-19 | true     | withoutWeather |
      | 2026-06-20 | 2026-06-20 | true     | met            |
      | 2026-06-21 | 2026-06-30 | true     | notMet         |
    And the weather risk of "mildiu" should report no infection event
    And the weather risk of "mildiu" should count 1 days without weather
    And the outlook attention of "mildiu" should be "watch"

  Scenario: A minimum precipitation is checked against the daily rain
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "minimumPrecipitation": 2, "consecutiveDays": 1 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours | precipitation |
      | 2026-06-08 | 2026-06-14 | stored   | 20   | 8          | 0.5           |
      | 2026-06-15 | 2026-06-15 | forecast | 20   | 8          | 3             |
      | 2026-06-16 | 2026-06-30 | forecast | 20   | 8          | 0             |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should report the infection events:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-06-15 | 2026-06-15       | 2026-06-15 | underWay |

  Scenario: A rule on rain alone ignores the humid hours of the day
    Given today is "2026-06-15"
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours | precipitation |
      | 2026-06-08 | 2026-06-14 | stored   | 20   |            | 0             |
      | 2026-06-15 | 2026-06-15 | forecast | 20   |            | 12            |
      | 2026-06-16 | 2026-06-16 | forecast | 20   |            | 5             |
      | 2026-06-17 | 2026-06-17 | forecast | 20   |            |               |
      | 2026-06-18 | 2026-06-30 | forecast | 20   |            | 0             |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mildiu" should mark the days:
      | from       | to         | inSeason | infection      |
      | 2026-06-08 | 2026-06-14 | true     | notMet         |
      | 2026-06-15 | 2026-06-15 | true     | met            |
      | 2026-06-16 | 2026-06-16 | true     | notMet         |
      | 2026-06-17 | 2026-06-17 | true     | withoutWeather |
      | 2026-06-18 | 2026-06-30 | true     | notMet         |
    And the weather risk of "mildiu" should report the infection events:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-06-15 | 2026-06-15       | 2026-06-15 | underWay |
    And the weather risk of "mildiu" should count 1 days without weather
    And the outlook attention of "mildiu" should be "now"

  # Out of season: nothing to watch

  Scenario: In January only the sheets whose season includes winter are watched
    Given today is "2026-01-15"
    And a seeded pest "mosca-blanca" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9, 10], "meanTemperature": { "min": 15, "max": 35 } } }
      """
    And a seeded disease "oidio" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And a seeded pest "caracoles-y-babosas" with the weather risk
      """
      { "riskSeason": { "months": [10, 11, 12, 1, 2, 3, 4], "meanTemperature": { "min": 5, "max": 20 } } }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidHours |
      | 2026-01-08 | 2026-01-14 | stored   | 10   | 12         |
      | 2026-01-15 | 2026-01-30 | forecast | 10   | 12         |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the weather risks of "caracoles-y-babosas,mildiu,mosca-blanca,oidio"
    And the outlook attention of "mosca-blanca" should be "none"
    And the outlook attention of "oidio" should be "none"
    And the outlook attention of "mildiu" should be "none"
    And the outlook attention of "caracoles-y-babosas" should be "watch"
    And the weather risk of "mildiu" should count 0 days without weather

  Scenario: A season month whose every day is outside the band has nothing to watch
    Given today is "2026-01-15"
    And a seeded pest "caracoles-y-babosas" with the weather risk
      """
      { "riskSeason": { "months": [1, 2, 3, 4, 10, 11, 12], "meanTemperature": { "min": 15, "max": 25 } } }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-01-08 | 2026-01-14 | stored   | 6    |
      | 2026-01-15 | 2026-01-30 | forecast | 8    |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "caracoles-y-babosas" should mark the days:
      | from       | to         | inSeason |
      | 2026-01-08 | 2026-01-30 | false    |
    And the outlook attention of "caracoles-y-babosas" should be "none"

  Scenario: A season with a minimum only is watched on every day warm enough
    Given today is "2026-07-15"
    And a seeded pest "mosca-blanca" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12.8 } } }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 12   |
      | 2026-07-15 | 2026-07-22 | forecast | 12.8 |
      | 2026-07-23 | 2026-07-30 | forecast | 35   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "mosca-blanca" should mark the days:
      | from       | to         | inSeason |
      | 2026-07-08 | 2026-07-14 | false    |
      | 2026-07-15 | 2026-07-30 | true     |
    And the outlook attention of "mosca-blanca" should be "watch"

  Scenario: A southern site moves the season six months and marks its entries approximate
    Given today is "2026-01-15"
    And a site "Sur" at -33.4489, -70.6693
    And a seeded pest "polilla" with the weather risk
      """
      { "riskSeason": { "months": [7], "meanTemperature": { "min": 15, "max": 30 } } }
      """
    And site "Sur" has the weather:
      | from       | to         | source   | mean |
      | 2026-01-08 | 2026-01-14 | stored   | 22   |
      | 2026-01-15 | 2026-01-30 | forecast | 22   |
    When I send a GET user request to "/api/v1/locations/<Sur>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be available as of "2026-01-15" in the south hemisphere
    And the weather risk of "polilla" should be marked approximate
    And the outlook attention of "polilla" should be "watch"

  # Listing and reading

  Scenario: Only active diseases and pests with a risk season are listed, by slug
    Given today is "2026-07-15"
    And a seeded disease "mildiu" with a weather risk
    And a seeded pest "arana-roja" with a weather risk
    And a seeded disease "oidio" with a weather risk
    And the seeded anomaly "oidio" is soft-deleted
    And a seeded anomaly "botrytis" in category "disease" without a weather risk
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 20   |
      | 2026-07-15 | 2026-07-30 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the weather risks of "arana-roja,mildiu"

  Scenario: A pest with an emergence model and a risk season appears in both lists
    Given today is "2026-07-15"
    And a seeded pest "arana-roja" with an emergence model and a risk season
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 20   |
      | 2026-07-15 | 2026-07-30 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the pests "arana-roja"
    And the outlook should list exactly the weather risks of "arana-roja"

  Scenario: A catalog without risk seasons gives an empty list
    Given today is "2026-07-15"
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 20   |
      | 2026-07-15 | 2026-07-30 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list no weather risk

  Scenario: Without a forecast the past days are judged on the stored records alone
    Given today is "2026-07-15"
    And the shared cache is flushed
    And the upstream weather provider is unavailable
    And a seeded pest "arana-roja" with the weather risk
      """
      { "riskSeason": { "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "meanTemperature": { "min": 12, "max": 32 } } }
      """
    And site "Huerta" has the weather:
      | from       | to         | source | mean |
      | 2026-07-08 | 2026-07-14 | stored | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "arana-roja" should mark the days:
      | from       | to         | inSeason |
      | 2026-07-08 | 2026-07-14 | true     |
      | 2026-07-15 | 2026-07-30 | false    |
    And the weather risk of "arana-roja" should count 16 days without weather
    And the outlook attention of "arana-roja" should be "watch"

  Scenario: A season marked approximate gives an approximate entry
    Given today is "2026-07-15"
    And a seeded pest "arana-roja" with the weather risk
      """
      { "riskSeason": { "months": [7], "meanTemperature": { "min": 12, "max": 32 }, "approximate": true } }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 20   |
      | 2026-07-15 | 2026-07-30 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the weather risk of "arana-roja" should be marked approximate

  Scenario: Reading the outlook asks for the forecast once, whatever the number of sheets
    Given the shared cache is flushed
    And upstream weather forecast provider is monitored
    And a seeded disease "mildiu" with a weather risk
    And a seeded disease "oidio" with a weather risk
    And a seeded pest "arana-roja" with a weather risk
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 1 upstream weather forecast call was made
    And the outlook should list exactly the weather risks of "arana-roja,mildiu,oidio"

  Scenario: A cached forecast is not asked for again
    Given today is "2026-07-15"
    And upstream weather forecast provider is monitored
    And a seeded disease "mildiu" with a weather risk
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-07-08 | 2026-07-14 | stored   | 20   |
      | 2026-07-15 | 2026-07-30 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 0 upstream weather forecast calls were made

  Scenario: A location without coordinates says so and lists nothing
    Given a site "Sin mapa" without coordinates
    And a seeded disease "mildiu" with a weather risk
    When I send a GET user request to "/api/v1/locations/<Sin mapa>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be unavailable because "noSiteCoordinates"

  Scenario: Another user's location is not found
    When I send a GET admin request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response should not have an ETag

  Scenario: The outlook needs a session
    When I send a GET request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 401
    And response matches OpenAPI contract
    And the response should not have an ETag
