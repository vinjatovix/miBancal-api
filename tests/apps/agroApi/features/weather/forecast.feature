@weather @forecast
Feature: Weather forecast for a growing site
  In order to plan sowing, watering, and harvest
  As an authenticated grower
  I want to get upcoming temperature and precipitation for my site coordinates

  Scenario: Authenticated user gets 7-day forecast
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=7"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "cache": { "stale": false }
      }
      """

  Scenario: Second request in the same cell is served from cache without upstream call
    Given upstream weather forecast provider is monitored
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=7"
    Then the response status code should be 200
    And exactly 1 upstream weather forecast call was made
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4170&longitude=-3.7035&days=7"
    Then the response status code should be 200
    And exactly 1 upstream weather forecast call was made

  Scenario: Request without coordinates returns 422
    When I send a GET user request to "/api/v1/weather/forecast"
    Then the response status code should be 422
    And response matches OpenAPI contract

  Scenario: Unauthenticated request returns 401
    When I send a GET request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038"
    Then the response status code should be 401

  Scenario: Forecast without variable selection keeps the previous day shape
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=3"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And each day should hold exactly the fields "date, temperature, precipitation"

  Scenario: An empty variable selection behaves like no selection
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=3&variables="
    Then the response status code should be 200
    And response matches OpenAPI contract
    And each day should hold exactly the fields "date, temperature, precipitation"

  Scenario: Forecast returns water balance and soil layers when selected
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=3&variables=et0,vpd,soilTemperature,soilMoisture"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every day should hold the fields "vpd, soilTemperature, soilMoisture"
    And the first day should have "et0" equal to 0.69
    And every day should have "soilTemperature" layers "0-0,6-6,18-18,54-54"
    And every day should have "soilMoisture" layers "0-1,1-3,3-9,9-27,27-81"

  Scenario: Forecast returns planning variables when selected
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=3&variables=precipitationProbability,precipitationHours,gdd,photoperiod,wind,solarRadiation,weatherCode,relativeHumidity,leafWetness"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every day should hold the fields "precipitationProbability, precipitationHours, gdd, photoperiod, wind, solarRadiation, weatherCode, relativeHumidity, leafWetness"
    And the first day should have "gdd" equal to 11.58

  Scenario: An unknown variable is rejected without calling the provider
    Given upstream weather forecast provider is monitored
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&variables=et0,banana"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "variables.1"
    And exactly 0 upstream weather forecast calls were made
