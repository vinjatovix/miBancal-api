@plant-relations
Feature: Public Consultation of Plant Relations Collection
  In order to plan polycultures and companion plantings
  As an anonymous visitor, gardener, or curator
  I want to list, filter, and paginate plant companion relations

  Background:
    Given seeded plant relations exist

  Scenario: Public visitor lists plant relations with pagination and default sort
    When I send a GET request to "/api/v1/plant-relations?pagination[page]=1&pagination[limit]=2"
    Then the response status code should be 200
    And the response body should contain
      """
      {
        "pagination": {
          "page": 1,
          "limit": 2
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by polarity type
    When I send a GET request to "/api/v1/plant-relations?filter[type][eq]=beneficial"
    Then the response status code should be 200
    And every item should match:
      | field | operator | value      |
      | type  | eq       | beneficial |
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by biological mechanism
    When I send a GET request to "/api/v1/plant-relations?filter[mechanism][eq]=pest_repellent"
    Then the response status code should be 200
    And every item should match:
      | field     | operator | value          |
      | mechanism | eq       | pest_repellent |
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by unified plantId
    When I send a GET request to "/api/v1/plant-relations?filter[plantId][eq]=0192e200-0000-7000-8000-000000000001"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by source scope
    When I send a GET request to "/api/v1/plant-relations?filter[sourceScope][eq]=plant"
    Then the response status code should be 200
    And every item should match:
      | field        | operator | value |
      | source.scope | eq       | plant |
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by target scope
    When I send a GET request to "/api/v1/plant-relations?filter[targetScope][eq]=plant"
    Then the response status code should be 200
    And every item should match:
      | field        | operator | value |
      | target.scope | eq       | plant |
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by genus
    When I send a GET request to "/api/v1/plant-relations?filter[genus][eq]=Solanum"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Public visitor filters relations by familyId
    Given two catalog plants exist
    When I send a GET request to "/api/v1/plant-relations?filter[familyId][eq]=<familyId>"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Public visitor lists every relation that applies to a plant across tiers
    Given a plant with companion relations across taxonomic tiers exists
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][eq]=<plantId>"
    Then the response status code should be 200
    And the response body should contain
      """
      {
        "pagination": {
          "totalItems": 4
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Public visitor embeds the family summary of family-scope relations
    Given a plant with companion relations across taxonomic tiers exists
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][eq]=<plantId>&include=sourceFamily,targetFamily"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Public visitor lists plant relations with embedded companion plants
    Given two catalog plants exist
    And a plant relation exists between the two plants
    When I send a GET request to "/api/v1/plant-relations?filter[plantId][eq]=<plantId>&include=sourcePlant,targetPlant"
    Then the response status code should be 200
    And the response body should contain
      """
      {
        "data": [
          {
            "id": "<plantRelationId>",
            "sourcePlant": {
              "id": "<sourcePlantId>"
            },
            "targetPlant": {
              "id": "<targetPlantId>"
            }
          }
        ]
      }
      """
    And response matches OpenAPI contract


  Scenario: Public visitor keeps the matched tier and side on the relations of one plant
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][eq]=<plantA>"
    Then the response status code should be 200
    And the listed relations should be exactly "A by plant,A by genus,A by family,A by genus and B by plant,broadcast"
    And every listed relation should have the fields "appliesVia,role"
    And response matches OpenAPI contract

  Scenario: Public visitor lists, in one read, every relation that applies to several plants
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][in]=<plantA>,<plantB>&pagination[limit]=100"
    Then the response status code should be 200
    And the listed relations should be exactly "A by plant,A by genus,A by family,B by plant,B by genus,B by family,A by genus and B by plant,broadcast"
    And the response body should contain
      """
      {
        "pagination": {
          "totalItems": 8
        }
      }
      """
    And no listed relation should have the fields "appliesVia,role"
    And response matches OpenAPI contract

  Scenario: Public visitor still gets the plant and broadcast relations of a plant missing from the catalogue
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][in]=<plantA>,<unknownPlant>"
    Then the response status code should be 200
    And the listed relations should be exactly "A by plant,A by genus,A by family,A by genus and B by plant,broadcast,unknown plant by plant"
    And response matches OpenAPI contract

  Scenario: Public visitor narrows the relations of several plants by polarity
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][in]=<plantA>,<plantB>&filter[type][eq]=detrimental"
    Then the response status code should be 200
    And the listed relations should be exactly "A by family"
    And response matches OpenAPI contract

  Scenario: Public visitor sorts, pages and embeds the relations of several plants
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][in]=<plantA>,<plantB>&filter[type][eq]=beneficial&sort[strength]=asc&pagination[limit]=2&include=sourcePlant"
    Then the response status code should be 200
    And the listed relations should start with "A by plant"
    And the response body should contain
      """
      {
        "data": [
          {
            "id": "<A by plant>",
            "sourcePlant": {
              "id": "<plantA>"
            }
          }
        ],
        "pagination": {
          "limit": 2,
          "totalItems": 7,
          "totalPages": 4
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Public visitor cannot ask for the relations of more than 100 plants at once
    When I list the relations that apply to 101 plants
    Then the response status code should be 400
    And the response errors should include "filter.appliesToPlantId.in"

  Scenario: Public visitor cannot combine one plant and several plants in the same filter
    Given two plants of different genus and family with relations at every tier exist
    When I send a GET request to "/api/v1/plant-relations?filter[appliesToPlantId][eq]=<plantA>&filter[appliesToPlantId][in]=<plantB>"
    Then the response status code should be 400
    And the response errors should include "filter.appliesToPlantId"

  Scenario: Public visitor fetches every page of the relations of several plants at once without repeats or gaps
    Given two plants of different genus and family with relations at every tier exist
    When I request pages 1 to 3 of "/api/v1/plant-relations?filter[appliesToPlantId][in]=<plantA>,<plantB>&pagination[limit]=3" together
    Then all responses should have status 200
    And the pages together should list each of "A by plant,A by genus,A by family,B by plant,B by genus,B by family,A by genus and B by plant,broadcast" exactly once
    And the pages together should be ordered by id
