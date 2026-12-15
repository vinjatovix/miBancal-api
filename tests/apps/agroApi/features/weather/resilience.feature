@weather @resilience
Feature: Weather resilience and fault tolerance
  In order to maintain site operations during third-party weather provider outages
  As an authenticated grower
  I want resilient caching, graceful stale degradation, and clean failure modes

  Scenario: Concurrent cold-cell requests issue exactly one upstream call
    Given upstream weather forecast provider is monitored
    When I send 5 concurrent GET user requests to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=7"
    Then all concurrent responses should have status 200
    And all concurrent responses should have the same body
    And exactly 1 upstream weather forecast call was made

  Scenario: Provider unavailable with an in-grace cached cell serves stale forecast while history remains functional
    Given a cached weather forecast exists for coordinates 40.4168, -3.7038 that is expired but within grace
    And daily weather records exist for coordinates 40.4168, -3.7038 from "2026-11-01" to "2026-11-03"
    And the upstream weather provider is unavailable
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=7"
    Then the response status code should be 200
    And the response body should contain
      """
      {
        "cache": { "stale": true }
      }
      """
    When I send a GET user request to "/api/v1/weather/history?latitude=40.4168&longitude=-3.7038&from=2026-11-01&to=2026-11-03"
    Then the response status code should be 200

  Scenario: Provider unavailable with nothing servable returns 503 without leaking provider internals
    Given the upstream weather provider is unavailable
    When I send a GET user request to "/api/v1/weather/forecast?latitude=25.0000&longitude=25.0000&days=7"
    Then the response status code should be 503
    And response matches OpenAPI contract

  Scenario: Redis down falls back to in-memory cache
    Given upstream weather forecast provider is monitored
    And the cache repository is using in-memory fallback
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4168&longitude=-3.7038&days=7"
    Then the response status code should be 200
    And exactly 1 upstream weather forecast call was made
    When I send a GET user request to "/api/v1/weather/forecast?latitude=40.4170&longitude=-3.7035&days=7"
    Then the response status code should be 200
    And exactly 1 upstream weather forecast call was made
