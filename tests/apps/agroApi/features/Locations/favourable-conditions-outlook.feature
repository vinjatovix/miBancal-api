@locations @anomalyOutlook @favourableConditions
Feature: Which diseases and pests have favourable weather at my site
  In order to inspect or protect my crops in time
  As a grower
  I want to see, day by day, when the weather at my location suits each disease and pest

  Background:
    Given today is "2026-11-28"
    And a site "Huerta" at 40.4168, -3.7038

  Scenario: Each day of the last week and of the forecast is judged on its mean temperature
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-23 | stored   | 15   |
      | 2026-11-24 | 2026-11-27 | stored   | 14.9 |
      | 2026-11-28 | 2026-12-05 | forecast | 25   |
      | 2026-12-06 | 2026-12-13 | forecast | 25.1 |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be available as of "2026-11-28" in the north hemisphere
    And the favourable conditions of "mildiu" should be
      """
      {
        "slug": "mildiu",
        "name": "mildiu anomaly",
        "category": "disease",
        "consecutiveDays": 2,
        "approximate": false,
        "daysWithoutWeather": 0,
        "affectedCrops": [],
        "remedies": [],
        "attention": "now"
      }
      """
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-23 | favourable    |
      | 2026-11-24 | 2026-11-27 | notFavourable |
      | 2026-11-28 | 2026-12-05 | favourable    |
      | 2026-12-06 | 2026-12-13 | notFavourable |

  Scenario: A humidity minimum rules out a day that is too dry
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "humidity": { "min": 80 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidity |
      | 2026-11-21 | 2026-11-27 | stored   | 20   | 70       |
      | 2026-11-28 | 2026-12-13 | forecast | 20   | 80       |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-27 | notFavourable |
      | 2026-11-28 | 2026-12-13 | favourable    |

  Scenario: A humidity maximum favours a pest of dry weather
    Given a seeded pest "arana-roja" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "humidity": { "max": 50 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidity |
      | 2026-11-21 | 2026-11-27 | stored   | 20   | 40       |
      | 2026-11-28 | 2026-12-13 | forecast | 20   | 60       |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "arana-roja" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-27 | favourable    |
      | 2026-11-28 | 2026-12-13 | notFavourable |

  Scenario: The expected hours of wet leaves come from the leaf-wetness probability
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "wetLeaves": { "minHours": 6 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | leafWetness |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |             |
      | 2026-11-21 | 2026-11-27 | recent   | 20   | 25          |
      | 2026-11-28 | 2026-12-05 | forecast | 20   | 30          |
      | 2026-12-06 | 2026-12-13 | forecast | 20   | 20          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-12-05 | favourable    |
      | 2026-12-06 | 2026-12-13 | notFavourable |
    And the favourable conditions of "mildiu" should be marked approximate

  Scenario: A stored past day keeps its temperature and humidity and takes the leaf wetness of the forecast service
    Given a seeded disease "mildiu" with the favourable conditions
      """
      {
        "temperature": { "min": 15, "max": 25 },
        "humidity": { "min": 80 },
        "wetLeaves": { "minHours": 6 },
        "consecutiveDays": 2
      }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidity | leafWetness |
      | 2026-11-21 | 2026-11-27 | stored   | 20   | 85       |             |
      | 2026-11-21 | 2026-11-27 | recent   | 5    | 10       | 30          |
      | 2026-11-28 | 2026-12-13 | forecast | 30   | 85       | 30          |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-27 | favourable    |
      | 2026-11-28 | 2026-12-13 | notFavourable |

  Scenario: A stretch started in the past and lasting into the forecast is under way
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 3 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-25 | stored   | 10   |
      | 2026-11-26 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-11-29 | forecast | 20   |
      | 2026-11-30 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-11-26 | 2026-11-28       | 2026-11-29 | underWay |
    And the outlook attention of "mildiu" should be "now"

  Scenario: A stretch within the forecast is expected
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 3 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 10   |
      | 2026-11-28 | 2026-12-01 | forecast | 10   |
      | 2026-12-02 | 2026-12-05 | forecast | 20   |
      | 2026-12-06 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-12-02 | 2026-12-04       | 2026-12-05 | expected |
    And the outlook attention of "mildiu" should be "soon"

  Scenario: A stretch that ended before today is reported as ended
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 3 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-24 | stored   | 20   |
      | 2026-11-25 | 2026-11-27 | stored   | 10   |
      | 2026-11-28 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing |
      | 2026-11-21 | 2026-11-23       | 2026-11-24 | ended  |
    And the outlook attention of "mildiu" should be "watch"

  Scenario: Favourable days shorter than the required run are marked but form no stretch
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 3 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-24 | stored   | 10   |
      | 2026-11-25 | 2026-11-26 | stored   | 20   |
      | 2026-11-27 | 2026-11-27 | stored   | 10   |
      | 2026-11-28 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-24 | notFavourable |
      | 2026-11-25 | 2026-11-26 | favourable    |
      | 2026-11-27 | 2026-12-13 | notFavourable |
    And the favourable conditions of "mildiu" should report no stretch
    And the outlook attention of "mildiu" should be "none"

  Scenario: Every qualifying stretch is reported in calendar order
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-22 | stored   | 20   |
      | 2026-11-23 | 2026-11-27 | stored   | 10   |
      | 2026-11-28 | 2026-11-30 | forecast | 20   |
      | 2026-12-01 | 2026-12-03 | forecast | 10   |
      | 2026-12-04 | 2026-12-05 | forecast | 20   |
      | 2026-12-06 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-11-21 | 2026-11-22       | 2026-11-22 | ended    |
      | 2026-11-28 | 2026-11-29       | 2026-11-30 | underWay |
      | 2026-12-04 | 2026-12-05       | 2026-12-05 | expected |

  Scenario: Conditions marked approximate give an approximate entry
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2, "approximate": true }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should be marked approximate

  Scenario: Only active sheets with conditions are listed, by slug
    Given a seeded disease "mildiu" with favourable conditions
    And a seeded pest "arana-roja" with favourable conditions
    And a seeded disease "oidio" with favourable conditions
    And the seeded anomaly "oidio" is soft-deleted
    And a seeded anomaly "botrytis" in category "disease" without favourable conditions
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the favourable conditions of "arana-roja,mildiu"

  Scenario: The beds and crops of the location do not change the list of conditions
    Given a family exists
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a greenhouse bed "Invernadero" of type in_ground in site "Huerta"
    And an indoor bed "Salón" of type container in site "Huerta"
    And a plant with base 10 °C and cut-off 30 °C has the milestones:
      | milestone | targetGdd | fromEvent |
      | harvest   | 1000      | sowing    |
    And a crop "Tomatera" sown 20 days ago grows in bed "Invernadero"
    And a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 3 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-25 | stored   | 10   |
      | 2026-11-26 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-11-29 | forecast | 20   |
      | 2026-11-30 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the favourable conditions of "mildiu"
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing   |
      | 2026-11-26 | 2026-11-28       | 2026-11-29 | underWay |
    And the favourable conditions of "mildiu" should affect exactly the crops ""
    And the outlook should list exactly the crops without an anomaly list "Tomatera"

  Scenario: A pest with an emergence model and conditions appears in both lists
    Given a seeded pest "arana-roja" with an emergence model and favourable conditions
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook should list exactly the pests "arana-roja"
    And the outlook should list exactly the favourable conditions of "arana-roja"

  Scenario: Another user's location is not found
    When I send a GET admin request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response should not have an ETag

  Scenario: A deleted location is not found
    Given the site "Huerta" was deleted
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response should not have an ETag

  Scenario: The outlook needs a session
    When I send a GET request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 401
    And response matches OpenAPI contract
    And the response should not have an ETag

  Scenario: Reading the outlook asks for the forecast once, whatever the number of sheets
    Given the shared cache is flushed
    And upstream weather forecast provider is monitored
    And a seeded disease "mildiu" with favourable conditions
    And a seeded disease "oidio" with favourable conditions
    And a seeded pest "arana-roja" with favourable conditions
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 1 upstream weather forecast call was made
    And the outlook should list exactly the favourable conditions of "arana-roja,mildiu,oidio"

  Scenario: A cached forecast is not asked for again
    Given upstream weather forecast provider is monitored
    And a seeded disease "mildiu" with favourable conditions
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 0 upstream weather forecast calls were made

  # Missing data and other hemispheres

  Scenario: A location without coordinates says so and lists nothing
    Given a site "Sin mapa" without coordinates
    And a seeded disease "mildiu" with favourable conditions
    When I send a GET user request to "/api/v1/locations/<Sin mapa>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be unavailable because "noSiteCoordinates"

  Scenario: A catalog without conditions gives an empty list
    Given site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly outlook should be available as of "2026-11-28" in the north hemisphere
    And the outlook should list no favourable conditions

  Scenario: Past days neither stored nor returned are without weather and end a run
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-22 | stored   | 20   |
      | 2026-11-25 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state          |
      | 2026-11-21 | 2026-11-22 | favourable     |
      | 2026-11-23 | 2026-11-24 | withoutWeather |
      | 2026-11-25 | 2026-11-27 | favourable     |
      | 2026-11-28 | 2026-12-13 | notFavourable  |
    And the favourable conditions of "mildiu" should count 2 days without weather
    And the favourable conditions of "mildiu" should report the stretches:
      | firstDay   | requirementMetOn | lastDay    | timing |
      | 2026-11-21 | 2026-11-22       | 2026-11-22 | ended  |
      | 2026-11-25 | 2026-11-26       | 2026-11-27 | ended  |

  Scenario: Without a forecast the past days are judged on the stored records alone
    Given the shared cache is flushed
    And the upstream weather provider is unavailable
    And a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And a seeded disease "botrytis" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "wetLeaves": { "minHours": 6 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source | mean |
      | 2026-11-21 | 2026-11-27 | stored | 20   |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state          |
      | 2026-11-21 | 2026-11-27 | favourable     |
      | 2026-11-28 | 2026-12-13 | withoutWeather |
    And the favourable conditions of "mildiu" should count 16 days without weather
    And the outlook attention of "mildiu" should be "watch"
    And the outlook attention of "botrytis" should be "none"
    And the favourable conditions of "botrytis" should mark the days:
      | from       | to         | state          |
      | 2026-11-21 | 2026-12-13 | withoutWeather |

  Scenario: A day without humidity is without weather only for conditions with a humidity range
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "humidity": { "min": 80 }, "consecutiveDays": 2 }
      """
    And a seeded pest "pulgones" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | humidity |
      | 2026-11-21 | 2026-11-27 | stored   | 20   | 85       |
      | 2026-11-28 | 2026-11-28 | forecast | 20   |          |
      | 2026-11-29 | 2026-12-13 | forecast | 20   | 85       |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state          |
      | 2026-11-21 | 2026-11-27 | favourable     |
      | 2026-11-28 | 2026-11-28 | withoutWeather |
      | 2026-11-29 | 2026-12-13 | favourable     |
    And the favourable conditions of "pulgones" should mark the days:
      | from       | to         | state      |
      | 2026-11-21 | 2026-12-13 | favourable |

  Scenario: A last forecast day without leaf wetness is without weather for conditions needing wet leaves
    Given a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "wetLeaves": { "minHours": 6 }, "consecutiveDays": 2 }
      """
    And site "Huerta" has the weather:
      | from       | to         | source   | mean | leafWetness |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |             |
      | 2026-11-21 | 2026-11-27 | recent   | 20   | 30          |
      | 2026-11-28 | 2026-12-12 | forecast | 20   | 30          |
      | 2026-12-13 | 2026-12-13 | forecast | 20   |             |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state          |
      | 2026-11-21 | 2026-12-12 | favourable     |
      | 2026-12-13 | 2026-12-13 | withoutWeather |
    And the favourable conditions of "mildiu" should count 1 days without weather

  Scenario: A site read for the first time starts being tracked for weather history
    Given a site "Nuevo" at 37.3891, -5.9845
    And upstream weather forecast provider is monitored
    And a seeded disease "mildiu" with favourable conditions
    When I send a GET user request to "/api/v1/locations/<Nuevo>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And a weather cell is registered for coordinates 37.3891, -5.9845

  Scenario: A southern site is judged on the same days and rules
    Given a site "Sur" at -34.6037, -58.3816
    And a seeded disease "mildiu" with the favourable conditions
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And site "Sur" has the weather:
      | from       | to         | source   | mean |
      | 2026-11-21 | 2026-11-27 | stored   | 20   |
      | 2026-11-28 | 2026-12-13 | forecast | 10   |
    When I send a GET user request to "/api/v1/locations/<Sur>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly outlook should be available as of "2026-11-28" in the south hemisphere
    And the favourable conditions of "mildiu" should mark the days:
      | from       | to         | state         |
      | 2026-11-21 | 2026-11-27 | favourable    |
      | 2026-11-28 | 2026-12-13 | notFavourable |
    And the favourable conditions of "mildiu" should be marked precise
