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
