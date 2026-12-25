@seedLots
Feature: Keep a record of my seed packets
  As a gardener
  I want to register, find, correct and delete my seed packets
  So that I know which packet every sowing came from

  Background:
    Given a family exists
    And the following named plants exist:
      | name    |
      | Lettuce |
      | Carrot  |

  Scenario: Register a purchased packet with no quantity
    When I send a POST user request to "/api/v1/seed-lots" with body
      """
      {
        "id": "5a000000-0000-4000-8000-000000000001",
        "plantId": "<Lettuce>",
        "variety": "  Maravilla  ",
        "origin": "purchased",
        "supplier": "Vivero del barrio",
        "purchasedAt": "2026-02-14",
        "expiresAt": "2028-12-31",
        "notes": "Sobre abierto en marzo"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5a000000-0000-4000-8000-000000000001",
        "plantId": "<Lettuce>",
        "variety": "Maravilla",
        "origin": "purchased",
        "supplier": "Vivero del barrio",
        "purchasedAt": "2026-02-14",
        "expiresAt": "2028-12-31",
        "version": 0
      }
      """
    And the response body should not have the fields "quantity,remainingQuantity,userId,status,deletedAt"

  Scenario Outline: A packet with a wrong field is refused
    When I send a POST user request to "/api/v1/seed-lots" with body
      """
      { "id": "5a000000-0000-4000-8000-000000000002", "plantId": "<plant>", "origin": "<origin>" <extra> }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<field>"
    And no seed lot should be stored with id "5a000000-0000-4000-8000-000000000002"

    Examples:
      | plant                                | origin    | extra                    | field             |
      | 5a000000-0000-4000-8000-0000000000ff | purchased |                          | plantId           |
      | <Lettuce>                            | gift      |                          | origin            |
      | <Lettuce>                            | purchased | , "quantity": 200        | quantity          |
      | <Lettuce>                            | purchased | , "remainingQuantity": 3 | remainingQuantity |

  Scenario: A packet of a retired plant is refused
    Given a soft-deleted plant named "Retired" exists
    When I send a POST user request to "/api/v1/seed-lots" with body
      """
      { "id": "5a000000-0000-4000-8000-000000000003", "plantId": "<Retired>", "origin": "own" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "plantId"

  Scenario: List my packets of one plant, in pages and with no entity tag
    Given a seed lot of plant "Lettuce" exists for the current user
    And a seed lot of plant "Lettuce" exists for the current user
    And a seed lot of plant "Carrot" exists for the current user
    And a seed lot exists for another user
    When I send a GET user request to "/api/v1/seed-lots?filter[plantId][eq]=<Lettuce>&pagination[limit]=1"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      { "pagination": { "page": 1, "limit": 1, "totalItems": 2, "totalPages": 2 } }
      """
    And every item should match:
      | field   | operator | value     |
      | plantId | eq       | <Lettuce> |

  Scenario: Read one of my packets
    Given a complete seed lot exists for the current user
    When I send a GET user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      { "id": "<seedLotId>", "supplier": "Vivero del barrio", "season": "2026" }
      """

  Scenario: A packet already read is not sent again
    Given a complete seed lot exists for the current user
    And I use If-None-Match '"0"'
    When I send a GET user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 304
    And the response body should be empty
    And response matches OpenAPI contract

  Scenario: Correct a packet with its current version
    Given a complete seed lot exists for the current user
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "supplier": null, "expiresAt": "2029-06-30", "origin": "exchange" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the response body should contain
      """
      { "expiresAt": "2029-06-30", "origin": "exchange", "variety": "Maravilla de las cuatro estaciones", "version": 1 }
      """
    And the response body should not have the fields "supplier"

  Scenario: A correction with an outdated version is refused
    Given a seed lot exists for the current user
    When I use If-Match '"4"'
    And I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "variety": "Romana" }
      """
    Then the response status code should be 412
    And response matches OpenAPI contract

  Scenario: A correction without a version is refused
    Given a seed lot exists for the current user
    When I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "variety": "Romana" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract

  Scenario: A correction with a malformed version is refused
    Given a seed lot exists for the current user
    When I use If-Match 'zero'
    And I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "variety": "Romana" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  Scenario: The plant of a packet cannot change
    Given a seed lot exists for the current user
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "plantId": "<Carrot>" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "plantId"

  Scenario: Delete a packet: it disappears from my reads and stays stored as deleted
    Given a seed lot exists for the current user
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 204
    And the stored seed lot should have status "deleted"
    And a GET user request to "/api/v1/seed-lots/<seedLotId>" should return status 404

  Scenario: A deleted packet cannot be read
    Given a soft-deleted seed lot exists for the current user
    When I send a GET user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: Another gardener's packet cannot be read
    Given a seed lot exists for another user
    When I send a GET user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: Another gardener's packet cannot be deleted
    Given a seed lot exists for another user
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/seed-lots/<seedLotId>"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the stored seed lot should have status "active"

  Scenario: Another gardener's packet cannot be corrected
    Given a seed lot exists for another user
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "variety": "Romana" }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: Two corrections race: the outdated one is refused
    Given a seed lot exists for the current user
    And I use If-Match '"0"'
    When I send 2 concurrent PATCH user requests to "/api/v1/seed-lots/<seedLotId>" with body
      """
      { "variety": "Romana" }
      """
    Then exactly 1 response should have status 200 and the rest 412
