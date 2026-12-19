@greenhouses @spatial
Feature: Greenhouses on a location
    As a registered gardener
    I want to draw my greenhouses on the canvas of a location
    So that the beds inside them count as greenhouse beds

    Background:
        Given a location named "Garden" exists

    Scenario: An unplaced greenhouse is created
        When I send a POST user request to "/api/v1/locations/<Garden>/greenhouses" with body
            """
            { "id": "33333333-3333-4333-8333-333333333301", "name": "Tunnel", "width": 600, "height": 300 }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should have ETag '"0"'
        And the response ETag should match the body version
        And the response body should contain
            """
            { "name": "Tunnel", "shape": { "kind": "rectangle" }, "position": null, "rotation": 0 }
            """

    Scenario: A greenhouse placed over a bed turns it into a greenhouse bed
        Given a bed "North" with no type is placed at 50, 50 in location "Garden"
        When I send a POST user request to "/api/v1/locations/<Garden>/greenhouses" with body
            """
            { "id": "33333333-3333-4333-8333-333333333302", "name": "Tunnel", "width": 600, "height": 300, "position": { "x": 0, "y": 0 } }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the stored bed "North" should have the environment "greenhouse"

    Scenario Outline: A greenhouse that cannot go where asked is refused
        Given a greenhouse named "Old" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 1550, 50 in location "Garden"
        When I send a POST user request to "/api/v1/locations/<Garden>/greenhouses" with body
            """
            { "id": "33333333-3333-4333-8333-333333333303", "name": "New", "width": 600, "height": 300, "position": { "x": <x>, "y": 0 } }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "<conflict>" } }
            """

        Examples:
            | x    | conflict          |
            | 300  | greenhouseOverlap |
            | 1000 | structureBoundary |

    Scenario: A greenhouse id already in use is refused
        Given an unplaced greenhouse named "Old" exists in location "Garden"
        When I send a POST user request to "/api/v1/locations/<Garden>/greenhouses" with body
            """
            { "id": "<Old>", "name": "New", "width": 600, "height": 300 }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract

    Scenario Outline: A greenhouse with invalid data is refused
        When I send a POST user request to "/api/v1/locations/<Garden>/greenhouses" with body
            """
            { "id": "33333333-3333-4333-8333-333333333304", <fields> }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

        Examples:
            | fields                                                                  |
            | "name": "  ", "width": 600, "height": 300                               |
            | "name": "Tunnel", "width": 0, "height": 300                             |
            | "name": "Tunnel", "width": 600, "height": 300, "rotation": 1.5          |
            | "name": "Tunnel", "width": 600, "height": 300, "shape": { "kind": "circle" } |

    Scenario: A greenhouse is read back with its tag
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And the greenhouse "Tunnel" is stored at version 3
        When I send a GET user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"3"'
        And the response ETag should match the body version

    Scenario: Another user's greenhouse is not found
        Given another user's greenhouse named "Theirs" points at location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/greenhouses/<Theirs>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Only the active greenhouses of the user are listed
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And the greenhouse "Tunnel" is stored at version 3
        And a soft-deleted greenhouse named "Gone" exists in location "Garden"
        And another user's greenhouse named "Theirs" points at location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/greenhouses"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain a paginated list
        And the listed "name" should be "Tunnel"
        And the response body should contain
            """
            { "data": [{ "id": "<Tunnel>", "version": 3 }] }
            """

    Scenario: The layout lists the greenhouses
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "greenhouses": [{ "id": "<Tunnel>", "position": { "x": 0, "y": 0 }, "rotation": 0 }] }
            """

    Scenario: A greenhouse is moved
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "position": { "x": 100, "y": 100 } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the response ETag should match the body version
        And the greenhouse "Tunnel" should be stored at 100, 100

    Scenario Outline: An update that changes nothing keeps the version
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            <body>
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"0"'

        Examples:
            | body                |
            | {}                  |
            | { "name": "Tunnel" } |

    Scenario Outline: An invalid update is refused
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            <body>
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

        Examples:
            | body                                                       |
            | { "locationId": "11111111-1111-4111-8111-111111111111" }   |
            | { "name": null }                                           |
            | { "rotation": 90 }                                         |

    Scenario Outline: A greenhouse cannot leave a bed across its wall
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 400, 50 in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            <body>
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "structureBoundary", "bedId": "<North>", "greenhouseId": "<Tunnel>" } }
            """
        And the greenhouse "Tunnel" should be stored at 0, 0

        Examples:
            | body                             |
            | { "width": 450 }                 |
            | { "position": { "x": 450, "y": 0 } } |
            | { "rotation": 10 }               |

    Scenario: A greenhouse can move away leaving its bed outside
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "position": { "x": 2000, "y": 2000 } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored bed "North" should have the environment "greenhouse"

    Scenario: Taking a greenhouse away leaves its beds as they are
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the stored bed "North" should have the environment "greenhouse"

    Scenario: A deleted greenhouse keeps its record
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the stored greenhouse "Tunnel" should have status "deleted"

    Scenario: A stale tag does not delete a greenhouse
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And I use If-Match '"5"'
        When I send a DELETE user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>"
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the stored greenhouse "Tunnel" should have status "active"

    Scenario: A greenhouse cannot be changed without If-Match
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "name": "New" }
            """
        Then the response status code should be 428
        And response matches OpenAPI contract

    Scenario: Greenhouses are listed in pages
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And an unplaced greenhouse named "Shed" exists in location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/greenhouses?pagination[limit]=1"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain a paginated list

    Scenario: A greenhouse is not found under another location of the grower
        Given a location named "Orchard" exists
        And an unplaced greenhouse named "Tunnel" exists in location "Garden"
        When I send a GET user request to "/api/v1/locations/<Orchard>/greenhouses/<Tunnel>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A deleted greenhouse is not found
        Given a soft-deleted greenhouse named "Gone" exists in location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/greenhouses/<Gone>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A stale tag does not change a greenhouse
        Given an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And I use If-Match '"5"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "name": "New" }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract

    Scenario: A greenhouse taken off the canvas leaves its beds as they are
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "position": null }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the greenhouse "Tunnel" should not be stored on the canvas
        And the bed "North" should be stored at 50, 50
        And the stored bed "North" should have the environment "greenhouse"

    Scenario: An unplaced greenhouse changes no bed
        Given a bed "North" with no type is placed at 50, 50 in location "Garden"
        And an unplaced greenhouse named "Tunnel" exists in location "Garden"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Garden>/greenhouses/<Tunnel>" with body
            """
            { "width": 900 }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored bed "North" should have no environment

    Scenario: A bed whose greenhouse was deleted can take another environment
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And a bed "North" with no type is placed at 50, 50 in location "Garden"
        And the bed "North" is stored with the environment "greenhouse"
        And the greenhouse "Tunnel" is deleted
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/beds/<North>" with body
            """
            { "environment": "outdoor" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
