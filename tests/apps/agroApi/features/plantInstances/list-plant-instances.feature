Feature: List Plant Instances (Crops)
    As a gardener
    I want to list my active crops
    So that I can see what is planted in my beds

    Scenario: List active crops for current user
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        When I send a GET user request to "/api/v1/plant-instances"
        Then the response status code should be 200
        And response matches OpenAPI contract

    Scenario: Filter crops by bedId
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        When I send a GET user request to "/api/v1/plant-instances?filter[bedId][eq]=<bedId>"
        Then the response status code should be 200
        And response matches OpenAPI contract

    Scenario: A transplanted crop is listed with its transplant history
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567859" sown on "2026-03-01" and transplanted on the days "2026-04-01" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/plant-instances?filter[bedId][eq]=<bedId>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the listed crop "e7b0e1b2-5f11-4a12-8e12-9c1234567859" should list its moves on the days "2026-04-01"

    Scenario: Unknown query parameters are rejected with 400
        When I send a GET user request to "/api/v1/plant-instances?unknownParam=123"
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario Outline: List crops sorted by sowing day (<order>)
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop sown on "2026-03-05" exists in the bed at 10, 10
        And a crop sown on "2026-03-10" exists in the bed at 40, 40
        And a crop sown on "2026-03-01" exists in the bed at 70, 70
        When I send a GET user request to "/api/v1/plant-instances?filter[bedId][eq]=<bedId>&sort[sownAt]=<order>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the listed "sownAt" should be "<days>"

        Examples:
            | order | days                             |
            | asc   | 2026-03-01,2026-03-05,2026-03-10 |
            | desc  | 2026-03-10,2026-03-05,2026-03-01 |

    Scenario: Sorting crops by the removed planting date is rejected with 400
        When I send a GET user request to "/api/v1/plant-instances?sort[plantedAt]=asc"
        Then the response status code should be 400
        And response matches OpenAPI contract
