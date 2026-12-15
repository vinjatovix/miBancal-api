@locations @anomalyAlerts
Feature: How many pests and diseases threaten my crops now or soon, per location
  In order to know at a glance whether any of my crops needs attention
  As a grower
  I want one summary of the urgent risks of each of my locations

  Background:
    Given today is "2026-03-10"
    And a site "Huerta" at 40.4168, -3.7038
    And site "Huerta" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
    And site "Huerta" has a forecast of 10 to 20 °C with 8 humid hours a day for the next 16 days
    And site "Huerta" has typical temperatures of 10 to 20 °C
    And a family exists
    And a seeded pest "polilla-de-la-patata" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
      | peak  | 162        |
      | end   | 500        |
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    And a seeded pest "mosca-de-la-col" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 30         |
    And a seeded pest "pulgon-negro" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 100000     |
    And a seeded disease "mildiu-de-la-tomatera" with the weather risk
      """
      {
        "riskSeason": { "months": [3, 4, 5, 6, 7, 8, 9, 10], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And a catalog plant "Patata" names the anomalies "polilla-de-la-patata"
    And a catalog plant "Zanahoria" names the anomalies "mosca-de-la-zanahoria"
    And a catalog plant "Col" names the anomalies "mosca-de-la-col"
    And a catalog plant "Haba" names the anomalies "pulgon-negro"
    And a catalog plant "Tomate" names the anomalies "mildiu-de-la-tomatera"

  # Counts of each location with coordinates

  Scenario: Each risk at now or soon that threatens a crop is counted at its level
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Bancal"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 2 now and 1 soon
    And the anomaly alert totals should be 2 now and 1 soon

  Scenario: A risk at now that threatens no crop of the site is not counted
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 1 soon

  Scenario: Risks to watch or with nothing expected are not counted, even when they threaten crops
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Coles" of plant "Col" grows in bed "Bancal"
    And a crop "Habas" of plant "Haba" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 0 soon

  Scenario: A pest whose season is over gives no alert, even when it threatens a crop
    Given a seeded pest "gusano-de-alambre" with base 5 °C counted from month 1 day 1 has the flights:
      | flight | point | degreeDays |
      | 1      | start | 30         |
      | 1      | end   | 60         |
    And a catalog plant "Nabo" names the anomalies "gusano-de-alambre"
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Nabos" of plant "Nabo" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly alerts of site "Huerta" should be 0 now and 0 soon

  Scenario: A risk that threatens several crops is counted once
    Given an outdoor garden bed "Norte" in site "Huerta"
    And an outdoor garden bed "Sur" in site "Huerta"
    And a crop "Zanahorias del norte" of plant "Zanahoria" grows in bed "Norte"
    And a crop "Zanahorias del sur" of plant "Zanahoria" grows in bed "Sur"
    And a crop "Zanahorias tardías" of plant "Zanahoria" grows in bed "Sur"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 1 soon

  Scenario: A pest due soon that is also in season is counted once, soon
    Given a seeded pest "arana-roja" due soon with the risk season
      """
      { "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "meanTemperature": { "min": 10, "max": 20 } }
      """
    And a catalog plant "Judía" names the anomalies "arana-roja"
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Judías" of plant "Judía" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 1 soon

  Scenario: A disease with an infection event under way that threatens a crop is counted now
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 1 now and 0 soon

  Scenario: The totals add up the counts of every site
    Given a site "Vecina" at 40.4168, -3.7038
    And an outdoor garden bed "Bancal" in site "Huerta"
    And an outdoor garden bed "Terraza" in site "Vecina"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Terraza"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 1 now and 1 soon
    And the anomaly alerts of site "Vecina" should be 1 now and 0 soon
    And the anomaly alert totals should be 2 now and 1 soon

  # Unavailable is never "no risk"

  Scenario: A site without coordinates is unavailable and adds nothing to the totals
    Given a site "Balcón" without coordinates
    And an outdoor garden bed "Bancal" in site "Huerta"
    And an outdoor garden bed "Jardinera" in site "Balcón"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    And a crop "Patatas del balcón" of plant "Patata" grows in bed "Jardinera"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Balcón" should be unavailable because "noSiteCoordinates"
    And the anomaly alerts of site "Huerta" should be 1 now and 0 soon
    And the anomaly alert totals should be 1 now and 0 soon

  Scenario: A site with coordinates and no living crop reports no alert
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 0 soon
    And the anomaly alert totals should be 0 now and 0 soon

  Scenario: Crops in an indoor bed are never counted
    Given an indoor bed "Salón" of type container in site "Huerta"
    And a crop "En casa" of plant "Patata" grows in bed "Salón"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 0 now and 0 soon

  Scenario: Crops in a greenhouse are counted
    Given a greenhouse bed "Invernadero" of type in_ground in site "Huerta"
    And a crop "Bajo plástico" of plant "Patata" grows in bed "Invernadero"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 1 now and 0 soon

  Scenario: Crops in a bed inside a drawn greenhouse are counted
    Given a greenhouse named "Túnel" of 600 by 300 is placed at 0, 0 in location "Huerta"
    And a bed "Dentro" with no type is placed at 50, 50 in location "Huerta"
    And the bed "Dentro" is stored with the environment "greenhouse"
    And a crop "Bajo plástico" of plant "Patata" grows in bed "Dentro"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the anomaly alerts of site "Huerta" should be 1 now and 0 soon

  # Only my own active sites, in a stable order

  Scenario: A grower whose only site was deleted gets no site and no alert
    Given the site "Huerta" was deleted
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts should list no site
    And the anomaly alert totals should be 0 now and 0 soon

  Scenario: A deleted site is not listed and adds nothing to the totals
    Given a site "Vieja" at 40.4168, -3.7038
    And an outdoor garden bed "Bancal" in site "Vieja"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    And the site "Vieja" was deleted
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts should list exactly the sites "Huerta" in order
    And the anomaly alert totals should be 0 now and 0 soon

  Scenario: The site of another grower is not listed
    Given a site "Ajena" of another user at 40.4168, -3.7038
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts should list exactly the sites "Huerta" in order
    And the anomaly alert totals should be 1 now and 0 soon

  Scenario: Sites are listed by name, ignoring case and accents
    Given a site "zanja" without coordinates
    And a site "ébano" at 40.4168, -3.7038
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts should list exactly the sites "ébano,Huerta,zanja" in order

  Scenario: An anonymous request is rejected
    When I send a GET request to "/api/v1/anomaly-alerts"
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: A query parameter is rejected
    When I send a GET user request to "/api/v1/anomaly-alerts" with query:
      """
      {"filter":{"locationId":"any"}}
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  Scenario: A body is rejected
    When I send a GET user request to "/api/v1/anomaly-alerts" with body:
      """
      {"locationId":"any"}
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  # One weather read per weather cell

  Scenario: Sites in the same weather cell share one forecast request
    Given the shared cache is flushed
    And upstream weather forecast provider is monitored
    And a site "Vecina" at 40.4171, -3.7035
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And exactly 1 upstream weather forecast call was made

  Scenario: Sites in different weather cells get one forecast request each
    Given the shared cache is flushed
    And upstream weather forecast provider is monitored
    And a site "Vigo" at 42.2406, -8.7207
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And exactly 2 upstream weather forecast calls were made

  Scenario: A weather provider failure still answers, counting with the weather that is available
    Given the shared cache is flushed
    And the upstream weather provider is unavailable
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Patatas" of plant "Patata" grows in bed "Bancal"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/anomaly-alerts"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the anomaly alerts of site "Huerta" should be 1 now and 0 soon
