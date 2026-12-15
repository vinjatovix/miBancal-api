@weather @history
Feature: Durable weather history for a growing site
  In order to analyze past growing conditions and seasonal trends
  As an authenticated grower
  I want to look back at daily temperature and precipitation for my site coordinates

  Scenario: Querying history for covered days returns records within date range
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-05"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-05"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Partial range reports covered days and uncovered gap
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2026-11-03" to "2026-11-05"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-05"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Never-captured cell returns empty days and full range uncovered
    When I send a GET user request to "/api/v1/weather/history?latitude=10.0000&longitude=10.0000&from=2026-11-01&to=2026-11-05"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And a weather cell is registered for coordinates 10.0000, 10.0000

  Scenario: Invalid date range where from is after to returns 422
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-05&to=2026-11-01"
    Then the response status code should be 422

  Scenario: Date range with future to date returns 422
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2099-01-01"
    Then the response status code should be 422

  Scenario: History survives cache flush and is served from durable storage
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    And the shared cache is flushed
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: History without variable selection keeps the previous day shape
    Given daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And each day should hold exactly the fields "date, temperature, precipitation"

  Scenario: An empty variable selection on history behaves like no selection
    Given daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03&variables="
    Then the response status code should be 200
    And response matches OpenAPI contract
    And each day should hold exactly the fields "date, temperature, precipitation"

  Scenario: History returns the same selection with archive soil bands
    Given daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03&variables=et0,vpd,soilTemperature,soilMoisture"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every day should hold the fields "et0, vpd, soilTemperature, soilMoisture"
    And every day should have "soilTemperature" layers "0-7,7-28,28-100,100-255"
    And every day should have "soilMoisture" layers "0-7,7-28,28-100,100-255"

  Scenario: A day without soil data omits soil moisture
    Given daily weather records without soil moisture exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-02"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-02&variables=et0,soilMoisture"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every day should hold the fields "et0"
    And no day should hold the fields "soilMoisture"

  Scenario: Forecast-only variables are omitted from history without error
    Given daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03&variables=et0,vpd,soilTemperature,soilMoisture,photoperiod,relativeHumidity,precipitationProbability,precipitationHours,wind,solarRadiation,weatherCode,leafWetness,moon"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And no day should hold the fields "precipitationProbability, leafWetness"
    And every day should hold the fields "et0, vpd, soilTemperature, soilMoisture, photoperiod, relativeHumidity, precipitationHours, wind, solarRadiation, weatherCode, moon"

  Scenario: An unknown variable is rejected on history
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03&variables=et0,banana"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "variables.1"
    And no weather cell is registered for coordinates 40.4168, -3.7038

  Scenario Outline: The retired degree-day variable is rejected on history (<variables>)
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03&variables=<variables>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<position>"
    And no weather cell is registered for coordinates 40.4168, -3.7038

    Examples:
      | variables | position    |
      | et0,gdd   | variables.1 |
      | gdd       | variables.0 |

  Scenario: Moon phase for a date is identical on forecast and history
    Given daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 for today
    When I request moon data for today from the forecast and the history of coordinates 40.4168, -3.7038
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the moon phase for today should be equal on the forecast and the history

  Scenario: History two to three years back returns every stored day with temperature and precipitation
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2023-06-01" to "2023-06-30"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2023-06-01&to=2023-06-30"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the history should hold 30 days
    And each day should hold exactly the fields "date, temperature, precipitation"
    And the history should report no uncovered days

  Scenario: Agronomic variables are omitted on days stored with base measurements only
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2023-06-01" to "2023-06-30"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2023-06-01&to=2023-06-30&variables=et0,vpd,soilTemperature,soilMoisture"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And each day should hold exactly the fields "date, temperature, precipitation"
    And no day should hold the fields "et0, vpd, soilTemperature, soilMoisture"

  Scenario: A range spanning old and recent days carries agronomic variables only on the recent ones
    Given daily weather records exist for coordinates 40.4168, -3.7038 from "2025-11-10" to "2025-11-16"
    And daily weather records with agronomic measurements exist for coordinates 40.4168, -3.7038 from "2025-11-17" to "2025-11-20"
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2025-11-10&to=2025-11-20&variables=et0,vpd,soilTemperature,soilMoisture"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the history should hold 11 days
    And the days from "2025-11-10" to "2025-11-16" should hold exactly the fields "date, temperature, precipitation"
    And the days from "2025-11-17" to "2025-11-20" should hold exactly the fields "date, temperature, precipitation, et0, vpd, soilTemperature, soilMoisture"
    And the history should report no uncovered days
