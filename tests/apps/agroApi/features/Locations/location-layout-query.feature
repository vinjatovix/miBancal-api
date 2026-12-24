@locations @spatial @layoutQuery
Feature: Location Visual Layout & Lightweight Embedding
    As a registered gardener
    I want to query my garden layout and optionally embed bed summaries
    So that my frontend canvas can render visual elements efficiently

    Scenario: The layout lists placed and unplaced beds with their canvas data
        Given a location named "Canvas" with north angle 45 exists
        And a bed "Placed" with no type is placed at 300, 200 rotated 90 in location "Canvas"
        And an unplaced bed "Unplaced" with no type exists in location "Canvas"
        When I send a GET user request to "/api/v1/locations/<Canvas>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "location": {
                    "id": "<Canvas>",
                    "name": "Canvas",
                    "northAngle": 45
                },
                "placedBeds": [
                    {
                        "id": "<Placed>",
                        "name": "Placed",
                        "width": 120,
                        "height": 200,
                        "position": { "x": 300, "y": 200 },
                        "rotation": 90,
                        "netOrientation": 135
                    }
                ],
                "unplacedBeds": [
                    {
                        "id": "<Unplaced>",
                        "name": "Unplaced",
                        "width": 120,
                        "height": 200,
                        "position": null,
                        "rotation": 0
                    }
                ]
            }
            """
        And the layout should not carry a companion graph

    Scenario: A location read with beds embedded lists both beds without an ETag
        Given a location named "Canvas" with north angle 45 exists
        And a bed "Placed" with no type is placed at 300, 200 rotated 90 in location "Canvas"
        And an unplaced bed "Unplaced" with no type exists in location "Canvas"
        When I send a GET user request to "/api/v1/locations/<Canvas>?include=beds"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should not have an ETag
        And the response body should contain
            """
            {
                "id": "<Canvas>",
                "name": "Canvas",
                "beds": [
                    {
                        "id": "<Placed>",
                        "name": "Placed",
                        "position": { "x": 300, "y": 200 },
                        "rotation": 90,
                        "netOrientation": 135
                    },
                    {
                        "id": "<Unplaced>",
                        "name": "Unplaced",
                        "position": null,
                        "rotation": 0
                    }
                ]
            }
            """

    Scenario: Return 404 for non-existent location layout
        When I send a GET user request to "/api/v1/locations/99999999-9999-4999-8999-999999999999/layout"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A seedbed at home is listed on its own location's canvas only
        Given a location named "Garden" exists
        And a location named "Home" exists
        And a bed "Vegetable patch" with no type is placed at 0, 0 in location "Garden"
        And a bed "Windowsill tray" of type "seedbed" is placed at 0, 0 in location "Home"
        And a crop sown on "2026-03-01" exists in the bed at 10, 10
        When I send a GET user request to "/api/v1/locations/<Home>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout should list the placed bed "Windowsill tray" with type "seedbed"
        And the layout should not list the bed "Vegetable patch"

    Scenario: The garden canvas does not list the seedbed kept at home
        Given a location named "Garden" exists
        And a location named "Home" exists
        And a bed "Vegetable patch" with no type is placed at 0, 0 in location "Garden"
        And a bed "Windowsill tray" of type "seedbed" is placed at 0, 0 in location "Home"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout should list the placed bed "Vegetable patch" without a type
        And the layout should not list the bed "Windowsill tray"

    Scenario: Bed summaries tell their type only when the bed states one
        Given a location named "Home" exists
        And a bed "Placed tray" of type "seedbed" is placed at 0, 0 in location "Home"
        And an unplaced bed "Spare tray" of type "seedbed" exists in location "Home"
        And a bed "Pot" with no type is placed at 300, 0 in location "Home"
        When I send a GET user request to "/api/v1/locations/<Home>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout should list the placed bed "Placed tray" with type "seedbed"
        And the layout should list the unplaced bed "Spare tray" with type "seedbed"
        And the layout should list the placed bed "Pot" without a type

    Scenario: A placed bed lists its active crops in every growth status, earliest sown first
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Dead" that is dead grows in bed "North" at 50, 10 sown on "2026-03-05"
        And a crop named "Seeded" that is seeded grows in bed "North" at 10, 10 sown on "2026-03-01"
        And a crop named "Harvested" that is harvested grows in bed "North" at 40, 10 sown on "2026-03-04"
        And a crop named "Planted" that is planted grows in bed "North" at 20, 10 sown on "2026-03-02"
        And a crop named "Growing" that is growing grows in bed "North" at 30, 10 sown on "2026-03-03"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "North" should list the crops "Seeded, Planted, Growing, Harvested, Dead"
        And the layout crop "Growing" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt"

    Scenario: Removed crops are not listed
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And a removed crop named "Old tomato" is in bed "North"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "North" should list the crops "Tomato"

    Scenario: A placed bed without crops lists none
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "North" should list no crops

    Scenario: An unplaced bed carries no crop list even when it has crops
        Given a location named "Garden" exists
        And an unplaced bed "Spare" with no type exists in location "Garden"
        And a crop named "Seedling" that is seeded grows in bed "Spare" at 10, 10 sown on "2026-03-01"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the unplaced bed "Spare" should carry no crop list

    Scenario: A placed seedbed lists its seedlings
        Given a location named "Home" exists
        And a bed "Tray" of type "seedbed" is placed at 0, 0 in location "Home"
        And a crop named "Seedling" that is seeded grows in bed "Tray" at 10, 10 sown on "2026-03-01"
        When I send a GET user request to "/api/v1/locations/<Home>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "Tray" should list the crops "Seedling"

    Scenario: A crop without a position is listed without one
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Loose" without position grows in bed "North"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "Loose" should hold exactly the fields "id, plantId, growthStatus, version, enteredAt"

    Scenario Outline: A listed crop tells the day it entered its bed when <case>
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And <crop>
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "Tomato" should have entered its bed on "<enteredAt>"

        Examples:
            | case                            | crop                                                                                                        | enteredAt  |
            | it was sown in place            | a planted crop "Tomato" sown on "2026-03-10" grows in bed "North" at 30, 30                                 | 2026-03-10 |
            | it is a bought seedling         | a bought seedling "Tomato" sown on "2026-03-01" and planted on "2026-04-02" grows in bed "North" at 30, 30  | 2026-04-02 |
            | it was transplanted twice       | a crop "Tomato" sown on "2026-03-10" grows in bed "North" at 30, 30 after moves on "2026-04-15, 2026-05-20" | 2026-05-20 |
            | its sowing day is planned ahead | a planted crop "Tomato" sown on "2999-03-10" grows in bed "North" at 30, 30                                 | 2999-03-10 |

    Scenario: Only the caller's crops are listed
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And another user's crop named "Intruder" points at bed "North"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "North" should list the crops "Tomato"

    Scenario: Each placed bed lists only its own active crops
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a bed "South" with no type is placed at 200, 0 in location "Garden"
        And an unplaced bed "Spare" with no type exists in location "Garden"
        And a crop named "Late" that is growing grows in bed "North" at 10, 10 sown on "2026-04-01"
        And a crop named "Early" that is planted grows in bed "North" at 20, 10 sown on "2026-03-01"
        And a crop named "Middle" that is planted grows in bed "North" at 30, 10 sown on "2026-03-02"
        And a removed crop named "Gone" is in bed "North"
        And a crop named "Bean" that is seeded grows in bed "South" at 10, 10 sown on "2026-03-15"
        And a crop named "Pea" that is dead grows in bed "South" at 20, 10 sown on "2026-03-10"
        And a crop named "Spare seedling" that is seeded grows in bed "Spare" at 10, 10 sown on "2026-03-01"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the placed bed "North" should list the crops "Early, Middle, Late"
        And the placed bed "South" should list the crops "Pea, Bean"
        And the unplaced bed "Spare" should carry no crop list

    Scenario: The layout carries no companion graph even when related crops grow side by side
        Given two catalog plants exist
        And a plant relation exists between the two plants
        And a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a bed "South" with no type is placed at 130, 0 in location "Garden"
        And a crop named "Marigold" of the source plant grows in bed "North" at 115, 50
        And a crop named "Tomato" of the target plant grows in bed "South" at 5, 50
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout should not carry a companion graph
        And the placed bed "North" should list the crops "Marigold"
        And the placed bed "South" should list the crops "Tomato"

    Scenario Outline: Revalidating after a change shown in the layout returns the new layout
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a bed "South" with no type is placed at 200, 0 in location "Garden"
        And an unplaced bed "Spare" with no type exists in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And a crop named "Spare seedling" that is seeded grows in bed "Spare" at 10, 10 sown on "2026-03-01"
        And I hold the layout tag of location "Garden"
        And <change>
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response ETag should differ from the held layout tag
        And the response ETag should be the location version extended with a digest

        Examples:
            | change                                                                                  |
            | a crop named "Basil" that is seeded grows in bed "South" at 20, 20 sown on "2026-04-01" |
            | the crop "Tomato" changes to harvested                                                  |
            | the crop "Tomato" moves to 30, 30                                                       |
            | the crop "Tomato" is removed                                                            |
            | the crop "Tomato" is transplanted to bed "South"                                        |
            | the crop "Tomato" is transplanted to bed "Spare"                                        |
            | the crop "Spare seedling" is transplanted to bed "North"                                |
            | the bed "North" is renamed to "Northern"                                                |
            | the bed "Spare" is resized to 90 by 90                                                  |
            | the bed "North" is retyped as "raised_bed"                                              |
            | an unplaced bed "New" with no type exists in location "Garden"                          |
            | the bed "South" is deleted                                                              |

    Scenario Outline: Revalidating after a change to a greenhouse returns the new layout
        Given a location named "Garden" exists
        And a greenhouse named "Tunnel" of 600 by 300 is placed at 0, 0 in location "Garden"
        And I hold the layout tag of location "Garden"
        And <change>
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response ETag should differ from the held layout tag

        Examples:
            | change                                                      |
            | the greenhouse "Tunnel" is renamed to "Polytunnel"         |
            | the greenhouse "Tunnel" is deleted                          |
            | an unplaced greenhouse named "Spare" exists in location "Garden" |

    Scenario: Revalidating after no change answers 304
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And I hold the layout tag of location "Garden"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 304

    Scenario: Revalidating after a crop of an unplaced bed changes answers 304
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And an unplaced bed "Spare" with no type exists in location "Garden"
        And a crop named "Spare seedling" that is seeded grows in bed "Spare" at 10, 10 sown on "2026-03-01"
        And I hold the layout tag of location "Garden"
        And the crop "Spare seedling" changes to growing
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 304

    Scenario: One crop removed and another placed still changes the tag
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And I hold the layout tag of location "Garden"
        And the crop "Tomato" is removed
        And a crop named "Pepper" that is planted grows in bed "North" at 10, 10 sown on "2026-03-01"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response ETag should differ from the held layout tag
        And the placed bed "North" should list the crops "Pepper"

    Scenario: A location without beds is tagged with its version alone
        Given a location named "Empty" exists
        When I send a GET user request to "/api/v1/locations/<Empty>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"0"'

    Scenario: The layout tag is accepted as If-Match by the bed-layout write
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a crop named "Tomato" that is growing grows in bed "North" at 10, 10 sown on "2026-03-01"
        And I hold the layout tag of location "Garden"
        And I use the held layout tag as If-Match
        When I send a PATCH user request to "/api/v1/locations/<Garden>/layout" with body
            """
            {
                "beds": [
                    { "id": "<North>", "position": { "x": 0, "y": 0 }, "rotation": 0 }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract

    Scenario: A layout tag naming an older location version fails the bed-layout write
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And I hold the layout tag of location "Garden"
        And the location "Garden" moves to a newer version
        And I use the held layout tag as If-Match
        When I send a PATCH user request to "/api/v1/locations/<Garden>/layout" with body
            """
            {
                "beds": [
                    { "id": "<North>", "position": { "x": 10, "y": 0 }, "rotation": 0 }
                ]
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract

    Scenario: The layout tells the shape of every bed
        Given a location named "Canvas" exists
        And a round bed "Pot" of 40 cm is placed at 10, 10 in location "Canvas"
        And an unplaced bed "Plain" with no type exists in location "Canvas"
        When I send a GET user request to "/api/v1/locations/<Canvas>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "placedBeds": [
                    { "id": "<Pot>", "width": 40, "height": 40, "shape": { "kind": "circle" } }
                ],
                "unplacedBeds": [
                    { "id": "<Plain>", "shape": { "kind": "rectangle" } }
                ]
            }
            """

    Scenario: A location read with beds embedded tells the shape of each bed
        Given a location named "Canvas" exists
        And a round bed "Pot" of 40 cm is placed at 10, 10 in location "Canvas"
        When I send a GET user request to "/api/v1/locations/<Canvas>?include=beds"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "beds": [ { "id": "<Pot>", "shape": { "kind": "circle" } } ] }
            """

    Scenario: Crops sown together in one hole share its label and their seed lot
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a seed lot exists for the current user
        And a crop named "A" grows in bed "North" at 10, 10 from the seed lot in the sowing hole "first"
        And a crop named "B" grows in bed "North" at 12, 10 from the seed lot in the sowing hole "first"
        And a crop named "C" grows in bed "North" at 10, 12 from the seed lot in the sowing hole "first"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "A" should come from the seeded lot
        And the layout crop "A" should be in the sowing hole "first"
        And the layout crop "B" should come from the seeded lot
        And the layout crop "B" should be in the sowing hole "first"
        And the layout crop "C" should come from the seeded lot
        And the layout crop "C" should be in the sowing hole "first"

    Scenario: A crop tells its seed lot and sowing hole only when it has them
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a seed lot exists for the current user
        And a crop named "A" grows in bed "North" at 10, 10 from the seed lot in the sowing hole "first"
        And a crop named "Loose" that is planted grows in bed "North" at 40, 40 sown on "2026-03-01"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "A" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt, seedLotId, holeId"
        And the layout crop "Loose" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt"

    Scenario: A crop with only a sowing hole or only a seed lot tells just that one
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a seed lot exists for the current user
        And a crop named "Holed" grows in bed "North" at 10, 10 in the sowing hole "first"
        And a crop named "Lotted" grows in bed "North" at 40, 40 from the seed lot
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "Holed" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt, holeId"
        And the layout crop "Holed" should be in the sowing hole "first"
        And the layout crop "Lotted" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt, seedLotId"
        And the layout crop "Lotted" should come from the seeded lot

    Scenario: A crop still tells its seed lot after the lot is deleted
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a soft-deleted seed lot exists for the current user
        And a crop named "A" grows in bed "North" at 10, 10 from the seed lot
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the layout crop "A" should come from the seeded lot

    Scenario: Revalidating after the seed lot of a crop is corrected returns the new lot
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a seed lot exists for the current user
        And a crop named "A" grows in bed "North" at 10, 10 from the seed lot
        And I hold the layout tag of location "Garden"
        And the crop "A" is corrected to the seed lot "other"
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response ETag should differ from the held layout tag
        And the layout crop "A" should come from the seed lot "other"

    Scenario: Revalidating after the seed lot of a crop is cleared returns a crop without one
        Given a location named "Garden" exists
        And a bed "North" with no type is placed at 0, 0 in location "Garden"
        And a seed lot exists for the current user
        And a crop named "A" grows in bed "North" at 10, 10 from the seed lot
        And I hold the layout tag of location "Garden"
        And the crop "A" loses its seed lot
        When I send a GET user request to "/api/v1/locations/<Garden>/layout"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response ETag should differ from the held layout tag
        And the layout crop "A" should hold exactly the fields "id, plantId, position, growthStatus, version, enteredAt"

    Scenario: The layout of a location with an id of a wrong format is refused
        When I send a GET user request to "/api/v1/locations/not-an-id/layout"
        Then the response status code should be 400
        And the response errors should include "id"
        And response matches OpenAPI contract
