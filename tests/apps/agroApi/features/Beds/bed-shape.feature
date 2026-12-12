@beds @bed-shape
Feature: Round beds and the shape of a bed
    As a gardener
    I want my beds to be round or rectangular
    So that pots and round plots are drawn and planted as they really are

    Background:
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "e1111111-1111-4111-8111-111111111101",
                "name": "Terraza",
                "latitude": 40.4168,
                "longitude": -3.7038
            }
            """
        Then the response status code should be 201

    Scenario: Create a round bed
        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "Round pot",
                "width": 40,
                "height": 40,
                "depth": 35,
                "shape": { "kind": "circle" },
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And the response body should contain
            """
            { "shape": { "kind": "circle" } }
            """
        And response matches OpenAPI contract

    Scenario: A bed created without a shape is a rectangle
        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "Plain bed",
                "width": 200,
                "height": 100,
                "depth": 35,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 201
        And the response body should contain
            """
            { "shape": { "kind": "rectangle" } }
            """
        And response matches OpenAPI contract

    Scenario Outline: A shape that is not valid is rejected
        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "Odd bed",
                "width": 40,
                "height": 40,
                "depth": 35,
                "shape": <shape>,
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And no bed should be stored with id "3d3fae8e-cd70-4190-a8c3-e144e6482403"

        Examples:
            | shape                                  |
            | { "kind": "hexagon" }                  |
            | { "kind": "circle", "radius": 20 }     |
            | {}                                     |
            | null                                   |
            | "circle"                               |

    Scenario: A round bed with different width and height is rejected
        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "3d3fae8e-cd70-4190-a8c3-e144e6482403",
                "name": "Oval pot",
                "width": 40,
                "height": 60,
                "depth": 35,
                "shape": { "kind": "circle" },
                "locationId": "e1111111-1111-4111-8111-111111111101"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And no bed should be stored with id "3d3fae8e-cd70-4190-a8c3-e144e6482403"

    Scenario: A round bed is read back with its shape
        Given a round bed of 40 cm exists
        When I get the bed
        Then the response status code should be 200
        And the response body should contain
            """
            { "shape": { "kind": "circle" }, "width": 40, "height": 40 }
            """
        And response matches OpenAPI contract

    Scenario: A square bed becomes a round one
        Given a bed of 60 by 60 cm exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" } }
            """
        Then the response status code should be 200
        And the response should have ETag '"1"'
        And the response body should contain
            """
            { "shape": { "kind": "circle" } }
            """
        And the stored bed should have the shape "circle"
        And response matches OpenAPI contract

    Scenario: A round bed becomes a rectangle again together with a new size
        Given a round bed of 40 cm exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "rectangle" }, "width": 60 }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "shape": { "kind": "rectangle" }, "width": 60, "height": 40 }
            """
        And response matches OpenAPI contract

    Scenario: A rectangle becomes round together with its new size
        Given a bed of 60 by 40 cm exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" }, "width": 40 }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "shape": { "kind": "circle" }, "width": 40, "height": 40 }
            """
        And response matches OpenAPI contract

    Scenario: A rectangle that is not square cannot become round without a new size
        Given a bed of 60 by 40 cm exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" } }
            """
        Then the response status code should be 400
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: A round bed cannot be given unequal sides by resizing one of them
        Given a round bed of 40 cm exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "width": 50 }
            """
        Then the response status code should be 400
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: Sending the shape and size the bed already has changes nothing
        Given a round bed of 40 cm exists
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" }, "width": 40, "height": 40 }
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: The shape of a bed cannot be cleared
        Given a bed exists
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": null }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: A bed with a crop in its corner cannot become round
        Given a family exists
        And a plant exists
        And a bed of 60 by 60 cm exists
        And a crop exists in the bed at 2, 2
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" } }
            """
        Then the response status code should be 409
        And the response body matches "bounds" for field "errors.conflictType"
        And the response body matches "(2, 2)" for field "errors.coordinates"
        And the response body matches "<cropId>" for field "errors.cropId"
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: A bed whose crops are inside the circle becomes round
        Given a family exists
        And a plant exists
        And a bed of 60 by 60 cm exists
        And a crop exists in the bed at 30, 30
        And a crop exists in the bed at 58, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "shape": { "kind": "circle" } }
            """
        Then the response status code should be 200
        And the stored bed should have the shape "circle"
        And response matches OpenAPI contract

    Scenario: A bed cannot shrink below a crop it holds
        Given a family exists
        And a plant exists
        And a bed of 100 by 100 cm exists
        And a crop exists in the bed at 90, 50
        And I record the current bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<bedId>" with body
            """
            { "width": 60 }
            """
        Then the response status code should be 409
        And the response body matches "bounds" for field "errors.conflictType"
        And the response body matches "<cropId>" for field "errors.cropId"
        And the bed should be unchanged
        And response matches OpenAPI contract

    Scenario: A placed bed cannot grow into its neighbour
        Given a location named "Canvas" exists
        And a bed "Mine" with no type is placed at 0, 0 in location "Canvas"
        And a bed "Neighbour" with no type is placed at 300, 0 in location "Canvas"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Mine>" with body
            """
            { "width": 400 }
            """
        Then the response status code should be 409
        And the response body matches "bedOverlap" for field "errors.conflictType"
        And the response body matches "<Neighbour>" for field "errors.bedId"
        And response matches OpenAPI contract
        And the bed "Mine" should be stored at 0, 0
        And the beds "Mine" should be stored at version 0

    Scenario: Turning a round bed next to another bed is accepted
        Given a location named "Canvas" exists
        And a round bed "Round" of 100 cm is placed at 0, 0 in location "Canvas"
        And a bed "Neighbour" with no type is placed at -125, 60 in location "Canvas"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<Round>" with body
            """
            { "rotation": 45 }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
