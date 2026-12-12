@locations @spatial @bedsLayout
Feature: Location Beds Layout Batch Persistence
    As a registered gardener
    I want to update the layout of multiple beds in a single atomic request
    So that visual drag-and-drop operations persist efficiently without collisions

    Scenario: Batch update beds layout with delta semantics and OCC ETag
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "11111111-1111-4111-8111-111111111199",
                "name": "Batch Layout Garden",
                "northAngle": 90
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should have ETag '"0"'

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222211",
                "name": "Bed 1",
                "width": 100,
                "height": 200,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111199"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222222",
                "name": "Bed 2",
                "width": 100,
                "height": 200,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111199"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222233",
                "name": "Omitted Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111199"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/11111111-1111-4111-8111-111111111199/beds-layout" with body
            """
            [
                {
                    "id": "22222222-2222-4222-8222-222222222211",
                    "position": { "x": 100, "y": 100 },
                    "rotation": 0
                },
                {
                    "id": "22222222-2222-4222-8222-222222222222",
                    "position": { "x": 400, "y": 100 },
                    "rotation": 90
                }
            ]
            """
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the response should have ETag '"1"'

        When I send a GET user request to "/api/v1/beds/22222222-2222-4222-8222-222222222211"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "id": "22222222-2222-4222-8222-222222222211",
                "position": { "x": 100, "y": 100 },
                "rotation": 0,
                "netOrientation": 90
            }
            """

        When I send a GET user request to "/api/v1/beds/22222222-2222-4222-8222-222222222222"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "id": "22222222-2222-4222-8222-222222222222",
                "position": { "x": 400, "y": 100 },
                "rotation": 90,
                "netOrientation": 180
            }
            """

    Scenario: Reject batch layout update when beds collide
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "11111111-1111-4111-8111-111111111188",
                "name": "Collision Test Garden"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222244",
                "name": "Bed C1",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111188"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222255",
                "name": "Bed C2",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111188"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/11111111-1111-4111-8111-111111111188/beds-layout" with body
            """
            [
                {
                    "id": "22222222-2222-4222-8222-222222222244",
                    "position": { "x": 100, "y": 100 },
                    "rotation": 0
                },
                {
                    "id": "22222222-2222-4222-8222-222222222255",
                    "position": { "x": 120, "y": 120 },
                    "rotation": 0
                }
            ]
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

        When I send a GET user request to "/api/v1/beds/22222222-2222-4222-8222-222222222244"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "position,rotation,netOrientation"

        When I send a GET user request to "/api/v1/beds/22222222-2222-4222-8222-222222222255"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "position,rotation,netOrientation"

        When I send a GET user request to "/api/v1/locations/11111111-1111-4111-8111-111111111188"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"0"'

    Scenario: Reject batch layout update with stale ETag
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "11111111-1111-4111-8111-111111111177",
                "name": "Stale ETag Test Garden"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222266",
                "name": "Stale Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111177"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Given I use If-Match '"999"'
        When I send a PATCH user request to "/api/v1/locations/11111111-1111-4111-8111-111111111177/beds-layout" with body
            """
            [
                {
                    "id": "22222222-2222-4222-8222-222222222266",
                    "position": { "x": 100, "y": 100 },
                    "rotation": 0
                }
            ]
            """
        Then the response status code should be 412
        And response matches OpenAPI contract

        When I send a GET user request to "/api/v1/beds/22222222-2222-4222-8222-222222222266"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "position,rotation,netOrientation"

        When I send a GET user request to "/api/v1/locations/11111111-1111-4111-8111-111111111177"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"0"'

    Scenario: Batch update beds layout placing beds at negative coordinates across quadrants
        Given a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "11111111-1111-4111-8111-111111111166",
                "name": "Negative Coordinates Layout Garden"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222255",
                "name": "Northwest Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111166"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-222222222256",
                "name": "Southwest Bed",
                "width": 100,
                "height": 100,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111166"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/11111111-1111-4111-8111-111111111166/beds-layout" with body
            """
            [
                {
                    "id": "22222222-2222-4222-8222-222222222255",
                    "position": { "x": -260.5, "y": 90.5 },
                    "rotation": 90
                },
                {
                    "id": "22222222-2222-4222-8222-222222222256",
                    "position": { "x": -150.0, "y": -300.0 },
                    "rotation": 0
                }
            ]
            """
        Then the response status code should be 204
        And response matches OpenAPI contract

        When I send a GET user request to "/api/v1/locations/11111111-1111-4111-8111-111111111166/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "placedBeds": [
                    {
                        "id": "22222222-2222-4222-8222-222222222255",
                        "position": { "x": -260.5, "y": 90.5 },
                        "rotation": 90
                    },
                    {
                        "id": "22222222-2222-4222-8222-222222222256",
                        "position": { "x": -150, "y": -300 },
                        "rotation": 0
                    }
                ]
            }
            """

    Scenario: A seedbed cannot overlap another bed on the canvas
        Given a location named "Home" exists
        And a bed "Tray" of type "seedbed" is placed at 0, 0 in location "Home"
        And a bed "Patch" with no type is placed at 300, 0 in location "Home"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Home>/beds-layout" with body
            """
            [
                {
                    "id": "<Tray>",
                    "position": { "x": 320, "y": 20 },
                    "rotation": 0
                }
            ]
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the bed "Tray" should be stored at 0, 0

    Scenario: Two round beds that only touch can sit side by side
        Given a location named "Terrace" exists
        And an unplaced round bed "Left" of 40 cm exists in location "Terrace"
        And an unplaced round bed "Right" of 40 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Left>", "position": { "x": 0, "y": 0 }, "rotation": 0 },
                { "id": "<Right>", "position": { "x": 40, "y": 0 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 204
        And the bed "Right" should be stored at 40, 0
        And response matches OpenAPI contract

    Scenario: Two round beds whose circles overlap are refused
        Given a location named "Terrace" exists
        And a round bed "Left" of 40 cm is placed at 0, 0 in location "Terrace"
        And an unplaced round bed "Right" of 40 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Right>", "position": { "x": 30, "y": 0 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: Two round beds placed diagonally fit although their bounding squares overlap
        Given a location named "Terrace" exists
        And a round bed "Left" of 40 cm is placed at 0, 0 in location "Terrace"
        And an unplaced round bed "Right" of 40 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Right>", "position": { "x": 30, "y": 30 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 204
        And the bed "Right" should be stored at 30, 30
        And response matches OpenAPI contract

    Scenario: A round bed fits in the empty corner of the bounding box of a rotated bed
        Given a location named "Terrace" exists
        And a bed "Tilted" with no type is placed at 400, 0 rotated 45 in location "Terrace"
        And an unplaced round bed "Pot" of 20 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Pot>", "position": { "x": 262, "y": 2 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 204
        And the bed "Pot" should be stored at 262, 2
        And response matches OpenAPI contract

    Scenario: A round bed that crosses the side of a rotated bed is refused
        Given a location named "Terrace" exists
        And a bed "Tilted" with no type is placed at 400, 0 rotated 45 in location "Terrace"
        And an unplaced round bed "Pot" of 40 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Pot>", "position": { "x": 310, "y": 40 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: A round bed placed wholly inside another bed is refused
        Given a location named "Terrace" exists
        And a bed "Plot" with no type is placed at 0, 0 in location "Terrace"
        And an unplaced round bed "Pot" of 20 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Pot>", "position": { "x": 40, "y": 80 }, "rotation": 0 }
            ]
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: A round bed is stored without rotation whatever rotation was sent
        Given a location named "Terrace" exists
        And an unplaced round bed "Pot" of 40 cm exists in location "Terrace"
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/<Terrace>/beds-layout" with body
            """
            [
                { "id": "<Pot>", "position": { "x": 10, "y": 10 }, "rotation": 30 }
            ]
            """
        Then the response status code should be 204
        And the stored bed should have the width 40 and the rotation 0
        And response matches OpenAPI contract
