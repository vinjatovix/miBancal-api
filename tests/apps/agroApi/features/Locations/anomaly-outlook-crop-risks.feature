@locations @anomalyOutlook @outlookCropRisks
Feature: Which of my crops each pest and disease threatens, how urgently, and what to apply
  In order to protect the right crops in time
  As a grower
  I want each risk of my location's outlook to list the crops it threatens, its urgency and its remedies

  Background:
    Given today is "2026-03-10"
    And a site "Huerta" at 40.4168, -3.7038
    And site "Huerta" recorded 4 to 8 °C from "2026-01-01" to "2026-03-09"
    And site "Huerta" has a forecast of 10 to 20 °C with 8 humid hours a day for the next 16 days
    And site "Huerta" has typical temperatures of 10 to 20 °C
    And a family exists
    And a seeded pest "mosca-de-la-zanahoria" with base 5 °C counted from month 1 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 260        |
    And a seeded disease "mildiu-de-la-tomatera" with the weather risk
      """
      {
        "riskSeason": { "months": [3, 4, 5, 6, 7, 8, 9, 10], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      }
      """
    And a catalog plant "Zanahoria" names the anomalies "mosca-de-la-zanahoria"
    And a catalog plant "Tomate" names the anomalies "mildiu-de-la-tomatera"

  # Crops threatened by each risk

  Scenario: Each risk lists the crops whose plant names it, and the others list none
    Given a seeded pest "mosca-de-la-col" with base 6 °C counted from month 3 day 1 has a single flight with the thresholds:
      | point | degreeDays |
      | start | 160        |
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook should list exactly the pests "mosca-de-la-col,mosca-de-la-zanahoria"
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Zanahorias"
    And the outlook window of "mosca-de-la-col" should affect exactly the crops ""
    And the weather risk of "mildiu-de-la-tomatera" should affect exactly the crops "Tomatera"

  Scenario: Two crops of the same plant in two beds are both listed, ordered by bed
    Given an outdoor garden bed "Norte" in site "Huerta"
    And an outdoor garden bed "Sur" in site "Huerta"
    And a crop "Zanahorias del sur" of plant "Zanahoria" grows in bed "Sur"
    And a crop "Zanahorias del norte" of plant "Zanahoria" grows in bed "Norte"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Zanahorias del norte,Zanahorias del sur"

  Scenario: Removed, harvested and dead crops and crops in a deleted bed are not threatened
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And an outdoor garden bed "Viejo" in site "Huerta"
    And a crop "Viva" of plant "Zanahoria" grows in bed "Bancal"
    And a removed crop "Arrancada" of plant "Zanahoria" grows in bed "Bancal"
    And a harvested crop "Cosechada" of plant "Zanahoria" grows in bed "Bancal"
    And a dead crop "Muerta" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Olvidada" of plant "Zanahoria" grows in bed "Viejo"
    And bed "Viejo" is soft-deleted
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Viva"
    And the outlook should list exactly the crops without an anomaly list ""

  Scenario: A crop in another location of the same grower is not listed
    Given a site "Terraza" at 41.3874, 2.1686
    And an outdoor garden bed "Maceta" in site "Terraza"
    And a crop "Ajena" of plant "Zanahoria" grows in bed "Maceta"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops ""
    And the outlook should list exactly the crops without an anomaly list ""

  Scenario: Crops in an indoor bed or an indoor seedbed are never listed
    Given an indoor bed "Salón" of type container in site "Huerta"
    And an indoor bed "Semillero" of type seedbed in site "Huerta"
    And a crop "En casa" of plant "Zanahoria" grows in bed "Salón"
    And a crop "Plantel" of plant "Zanahoria" grows in bed "Semillero"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops ""

  Scenario: A greenhouse crop is warned, outdoor and unstated crops are not
    Given a greenhouse bed "Invernadero" of type in_ground in site "Huerta"
    And an outdoor garden bed "Bancal" in site "Huerta"
    And an outdoor bed "Semillero" of type seedbed in site "Huerta"
    And a bed "Sin entorno" without environment in site "Huerta"
    And a crop "Bajo plástico" of plant "Zanahoria" grows in bed "Invernadero"
    And a crop "Al aire" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Plantel" of plant "Zanahoria" grows in bed "Semillero"
    And a crop "Sin decir" of plant "Zanahoria" grows in bed "Sin entorno"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Bajo plástico,Al aire,Plantel,Sin decir"

  Scenario: A crop in a bed inside a drawn greenhouse is warned
    Given a greenhouse named "Túnel" of 600 by 300 is placed at 0, 0 in location "Huerta"
    And a bed "Dentro" with no type is placed at 50, 50 in location "Huerta"
    And the bed "Dentro" is stored with the environment "greenhouse"
    And a crop "Bajo plástico" of plant "Zanahoria" grows in bed "Dentro"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Bajo plástico"

  Scenario: A crop of a plant retired from the catalog is still listed with its plant's slug
    Given an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Antigua" of plant "Zanahoria" grows in bed "Bancal"
    And plant "Zanahoria" is retired from the catalog
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Antigua"

  # Urgency

  Scenario Outline: The urgency depends on the weather only, not on the crops
    Given a site "Vecina" at 40.4168, -3.7038
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    And a crop "Tomatera" of plant "Tomate" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/locations/<<site>>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "<carrots>"
    And the outlook attention of "mosca-de-la-zanahoria" should be "soon"
    And the outlook attention of "mildiu-de-la-tomatera" should be "now"

    Examples:
      | site   | carrots    |
      | Huerta | Zanahorias |
      | Vecina |            |

  # Remedies

  Scenario: Preventive remedies come first, each group in stored order
    Given active garden inputs "caldo-bordeles,azufre,leche" exist
    And the anomaly "mosca-de-la-zanahoria" has the remedy links:
      | input          | purposes             |
      | caldo-bordeles | curative             |
      | azufre         | preventive, curative |
      | leche          | preventive           |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook remedies of "mosca-de-la-zanahoria" should be:
      | slug           | purposes             |
      | azufre         | preventive, curative |
      | leche          | preventive           |
      | caldo-bordeles | curative             |

  Scenario: A remedy without purposes is listed after the preventive ones
    Given active garden inputs "malla-antiinsectos,leche" exist
    And the anomaly "mosca-de-la-zanahoria" has the remedy links:
      | input              | purposes   |
      | malla-antiinsectos |            |
      | leche              | preventive |
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook remedies of "mosca-de-la-zanahoria" should be:
      | slug               | purposes   |
      | leche              | preventive |
      | malla-antiinsectos |            |

  Scenario: An anomaly without remedy links lists no remedy
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook remedies of "mosca-de-la-zanahoria" should be empty
    And the outlook remedies of "mildiu-de-la-tomatera" should be empty

  Scenario: A remedy whose garden input was retired is left out
    Given active garden inputs "azufre,leche" exist
    And the anomaly "mildiu-de-la-tomatera" has the remedy links:
      | input  | purposes   |
      | azufre | preventive |
      | leche  | curative   |
    And the garden input "azufre" is retired
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook remedies of "mildiu-de-la-tomatera" should be:
      | slug  | purposes |
      | leche | curative |

  # Crops without an anomaly list

  Scenario: A crop whose plant declares no anomaly list is listed once, apart from the risks
    Given a catalog plant "Lechuga" without an anomaly list
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Lechugas" of plant "Lechuga" grows in bed "Bancal"
    And a crop "Zanahorias" of plant "Zanahoria" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook should list exactly the crops without an anomaly list "Lechugas"
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops "Zanahorias"
    And the weather risk of "mildiu-de-la-tomatera" should affect exactly the crops ""

  Scenario: A crop whose plant names only anomalies without a weather model is in no list
    Given a seeded anomaly "clorosis" in category "disorder" without an emergence model
    And a catalog plant "Hortensia" names the anomalies "clorosis"
    And an outdoor garden bed "Bancal" in site "Huerta"
    And a crop "Hortensias" of plant "Hortensia" grows in bed "Bancal"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook should list exactly the crops without an anomaly list ""
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops ""
    And the weather risk of "mildiu-de-la-tomatera" should affect exactly the crops ""

  Scenario: A greenhouse crop without an anomaly list is warned
    Given a catalog plant "Lechuga" without an anomaly list
    And a greenhouse bed "Invernadero" of type in_ground in site "Huerta"
    And a crop "Lechugas" of plant "Lechuga" grows in bed "Invernadero"
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook should list exactly the crops without an anomaly list "Lechugas"

  Scenario: A location without beds lists no crop anywhere
    When I send a GET user request to "/api/v1/locations/<Huerta>/anomaly-outlook"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the outlook window of "mosca-de-la-zanahoria" should affect exactly the crops ""
    And the weather risk of "mildiu-de-la-tomatera" should affect exactly the crops ""
    And the outlook should list exactly the crops without an anomaly list ""
