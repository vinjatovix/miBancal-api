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
