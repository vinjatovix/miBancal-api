@locations @spatial @companionGraph
Feature: Cross-Bed Companion Detection
    As an ecological gardener
    I want my visual layout to detect companion relationships across adjacent beds
    So that plant synergies are calculated even when plants grow in different beds

    Scenario: Detect cross-bed companion edge between adjacent beds within proximity
        Given two catalog plants exist
        And a POST collaborator request to "/api/v1/plant-relations" with body
            """
            {
                "id": "0192e201-0000-7000-8000-000000000099",
                "sourcePlantId": "<sourcePlantId>",
                "targetPlantId": "<targetPlantId>",
                "type": "beneficial",
                "mechanism": "pest_repellent",
                "strength": 4,
                "proximity": {
                    "minDistanceCm": 0,
                    "maxDistanceCm": 100
                },
                "reason": "Repels pests across adjacent garden beds"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/locations" with body
            """
            {
                "id": "11111111-1111-4111-8111-111111111155",
                "name": "Synergistic Garden"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-2222222222aa",
                "name": "Bed A",
                "width": 120,
                "height": 200,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111155"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When a POST user request to "/api/v1/beds" with body
            """
            {
                "id": "22222222-2222-4222-8222-2222222222bb",
                "name": "Bed B",
                "width": 120,
                "height": 200,
                "depth": 30,
                "locationId": "11111111-1111-4111-8111-111111111155"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Given I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/locations/11111111-1111-4111-8111-111111111155/beds-layout" with body
            """
            [
                {
                    "id": "22222222-2222-4222-8222-2222222222aa",
                    "position": { "x": 0, "y": 0 },
                    "rotation": 0
                },
                {
                    "id": "22222222-2222-4222-8222-2222222222bb",
                    "position": { "x": 160, "y": 0 },
                    "rotation": 0
                }
            ]
            """
        Then the response status code should be 204
        And response matches OpenAPI contract

        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "33333333-3333-4333-8333-3333333333aa",
                "bedId": "22222222-2222-4222-8222-2222222222aa",
                "plantId": "<sourcePlantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 110, "y": 50 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "33333333-3333-4333-8333-3333333333bb",
                "bedId": "22222222-2222-4222-8222-2222222222bb",
                "plantId": "<targetPlantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 10, "y": 50 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        When I send a GET user request to "/api/v1/locations/11111111-1111-4111-8111-111111111155/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "location": {
                    "id": "11111111-1111-4111-8111-111111111155",
                    "name": "Synergistic Garden"
                },
                "companionGraph": [
                    {
                        "sourcePlantInstanceId": "33333333-3333-4333-8333-3333333333aa",
                        "targetPlantInstanceId": "33333333-3333-4333-8333-3333333333bb",
                        "sourceBedId": "22222222-2222-4222-8222-2222222222aa",
                        "targetBedId": "22222222-2222-4222-8222-2222222222bb",
                        "relationType": "beneficial",
                        "mechanism": "pest_repellent",
                        "strength": 4,
                        "distanceCm": 60,
                        "scope": "cross_bed"
                    }
                ]
            }
            """

    Scenario: Crops of one seedbed are never linked as companions
        Given two catalog plants exist
        And a plant relation exists between the two plants
        And a location named "Home" exists
        And a bed "Tray" of type "seedbed" is placed at 0, 0 in location "Home"
        And a crop named "first seedling" of the source plant grows in bed "Tray" at 10, 10
        And a crop named "second seedling" of the target plant grows in bed "Tray" at 13, 10
        When I send a GET user request to "/api/v1/locations/<Home>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the companion graph should be empty

    Scenario: A seedbed crop is never linked to a crop of a garden bed next to it
        Given two catalog plants exist
        And a plant relation exists between the two plants
        And a location named "Allotment" exists
        And a bed "Tray" of type "seedbed" is placed at 0, 0 in location "Allotment"
        And a bed "Patch" with no type is placed at 160, 0 in location "Allotment"
        And a crop named "seedling" of the source plant grows in bed "Tray" at 110, 50
        And a crop named "tomato" of the target plant grows in bed "Patch" at 10, 50
        When I send a GET user request to "/api/v1/locations/<Allotment>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the companion graph should not involve the crop "seedling"
