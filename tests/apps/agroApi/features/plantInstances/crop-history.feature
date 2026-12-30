Feature: Crop history of a bed
    As a gardener
    I want to read what grew in my beds in earlier seasons
    So that I can rotate crops and remember what worked

    Background:
        Given a family exists
        And a plant exists with scientific name "solanum lycopersicum"
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"

    Scenario: A harvested crop is listed and a growing one is not
        Given a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 20, 30
        And the crop "tomato" was harvested on "2026-09-15"
        And a growing crop "pepper" sown on "2026-04-01" grows in bed "North" at 60, 30
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should carry no ETag
        And each item should hold exactly the fields "plantInstanceId, bedId, plantId, familyId, genus, spacingCm, position, sownAt, enteredAt, endedAt, removedAt, endReason, growthStatus"
        And the history should hold the stays:
            | crop   | bed   | enteredAt  | endedAt    | endReason |
            | tomato | North | 2026-03-10 | 2026-09-15 | harvested |
        And the history entry of "tomato" should hold "\"Solanum\"" as "genus"
        And the history entry of "tomato" should hold "{\"x\":20,\"y\":30}" as "position"
        And the history entry of "tomato" should hold "\"harvested\"" as "growthStatus"

    Scenario: Only the stays that occupied the bed during the range are listed
        Given a planted crop "last-year" sown on "2025-03-01" grows in bed "North" at 20, 20
        And the crop "last-year" was harvested on "2025-07-30"
        And a planted crop "winter" sown on "2025-11-01" grows in bed "North" at 40, 20
        And the crop "winter" was dead on "2026-01-01"
        And a planted crop "summer" sown on "2026-04-01" grows in bed "North" at 60, 20
        And the crop "summer" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[occupiedOn][gte]=2026-01-01&filter[occupiedOn][lte]=2026-12-31"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should list the crops "summer, winter" in order

    Scenario: The stays that occupied the bed on a single day are listed
        Given a planted crop "last-year" sown on "2025-03-01" grows in bed "North" at 20, 20
        And the crop "last-year" was harvested on "2025-07-30"
        And a planted crop "winter" sown on "2025-11-01" grows in bed "North" at 40, 20
        And the crop "winter" was dead on "2026-01-01"
        And a planted crop "summer" sown on "2026-04-01" grows in bed "North" at 60, 20
        And the crop "summer" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[occupiedOn][gte]=2025-12-01&filter[occupiedOn][lte]=2025-12-01"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field     | operator | value      |
            | enteredAt | lte      | 2025-12-01 |
            | endedAt   | gte      | 2025-12-01 |
        And the history should list the crops "winter" in order

    Scenario Outline: The stays that occupied the bed <when> are listed
        Given a planted crop "last-year" sown on "2025-03-01" grows in bed "North" at 20, 20
        And the crop "last-year" was harvested on "2025-07-30"
        And a planted crop "winter" sown on "2025-11-01" grows in bed "North" at 40, 20
        And the crop "winter" was dead on "2026-01-01"
        And a planted crop "summer" sown on "2026-04-01" grows in bed "North" at 60, 20
        And the crop "summer" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[occupiedOn][<bound>]=<day>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field   | operator | value |
            | <field> | <bound>  | <day> |
        And the history should list the crops "<crops>" in order

        Examples:
            | when             | bound | day        | field     | crops             |
            | from a first day | gte   | 2025-12-01 | endedAt   | summer, winter    |
            | until a last day | lte   | 2025-12-01 | enteredAt | winter, last-year |

    Scenario: A range that starts after it ends is refused
        Given a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[occupiedOn][gte]=2026-08-01&filter[occupiedOn][lte]=2026-05-01"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "filter.occupiedOn"

    Scenario: A crop removed by mistake is listed only when mistakes are asked for
        Given a planted crop "wrong" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "wrong" was removed by mistake on "2026-03-11"
        And a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 60, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And the history should list the crops "tomato" in order

    Scenario: Mistakes are returned when named in the reason filter
        Given a planted crop "wrong" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "wrong" was removed by mistake on "2026-03-11"
        And a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 60, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[endReason][eq]=mistake"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop  | bed   | enteredAt  | endedAt | endReason |
            | wrong | North | 2026-03-10 |         | mistake   |

    Scenario: Seeds that did not sprout or were thinned stay out of the history unless asked for
        Given a seeded crop "dud" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "dud" was removed as not_germinated on "2026-03-25"
        And a growing crop "extra" sown on "2026-03-10" grows in bed "North" at 40, 20
        And the crop "extra" was removed as thinned on "2026-03-25"
        And a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 60, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And the history should list the crops "tomato" in order

    Scenario: Seeds that did not sprout are returned when named in the reason filter
        Given a seeded crop "dud" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "dud" was removed as not_germinated on "2026-03-25"
        And a growing crop "extra" sown on "2026-03-10" grows in bed "North" at 40, 20
        And the crop "extra" was removed as thinned on "2026-03-25"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[endReason][eq]=not_germinated"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop | bed   | enteredAt  | endedAt | endReason      |
            | dud  | North | 2026-03-10 |         | not_germinated |

    Scenario: A stored thinning without an end day is read as before
        Given a growing crop "extra" sown on "2026-03-10" grows in bed "North" at 40, 20
        And the crop "extra" was removed as thinned on "2026-03-25"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[endReason][eq]=thinned"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop  | bed   | enteredAt  | endedAt | endReason |
            | extra | North | 2026-03-10 |         | thinned   |

    Scenario Outline: A crop handed over to another person keeps its history <case>
        Given a growing crop "gift" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "gift" was handed over on "2026-05-12"
        And a planted crop "wrong" sown on "2026-03-10" grows in bed "North" at 60, 20
        And the crop "wrong" was removed by mistake on "2026-03-11"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North><filter>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop | bed   | enteredAt  | endedAt    | endReason   |
            | gift | North | 2026-03-10 | 2026-05-12 | handed_over |
        And the history entry of "gift" should hold "\"growing\"" as "growthStatus"

        Examples:
            | case                       | filter                             |
            | without a filter           |                                    |
            | when its reason is asked   | &filter[endReason][eq]=handed_over |

    Scenario: A crop removed before end reasons existed is listed without them
        Given a planted crop "old" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "old" was removed on "2026-06-01" before end reasons existed
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop | bed   | enteredAt  | endedAt | endReason |
            | old  | North | 2026-03-10 |         |           |
        And the history entry of "old" should hold "\"2026-06-01T18:00:00.000Z\"" as "removedAt"

    Scenario: The beds of another user give no entries
        Given a raised_bed bed "Neighbour" of 100 by 100 cm exists in location "Garden"
        And the bed "Neighbour" belongs to another user
        And a planted crop "theirs" sown on "2026-03-10" grows in bed "Neighbour" at 20, 20
        And the crop "theirs" was harvested on "2026-09-01"
        And a planted crop "north" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "north" was harvested on "2026-09-15"
        And a planted crop "south" sown on "2026-03-10" grows in bed "South" at 20, 20
        And the crop "south" was dead on "2026-08-01"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][in]=<North>,<South>,<Neighbour>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field  | operator | value           |
            | bedId  | in       | <North>,<South> |
        And the history should list the crops "north, south" in order

    Scenario Outline: Paging through the history lists each stay once in order
        Given a planted crop "a" sown on "2026-03-01" grows in bed "North" at 10, 10
        And the crop "a" was harvested on "2026-09-15"
        And a planted crop "b" sown on "2026-04-01" grows in bed "North" at 30, 10
        And the crop "b" was harvested on "2026-09-15"
        And a planted crop "c" sown on "2026-03-01" grows in bed "North" at 50, 10
        And the crop "c" was dead on "2026-07-01"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&pagination[page]=<page>&pagination[limit]=2"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should list the crops "<crops>" in order

        Examples:
            | page | crops |
            | 1    | b, a  |
            | 2    | c     |

    Scenario Outline: The page size can go up to 500
        Given a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&pagination[limit]=<limit>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | limit | status |
            | 500   | 200    |
            | 501   | 400    |

    Scenario: The history requires a bed filter
        When I send a GET user request to "/api/v1/plant-instances/history"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "filter.bedId"

    Scenario: A deleted bed gives no entries
        Given a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "tomato" was harvested on "2026-09-15"
        And the bed "North" has been deleted
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the list should be empty

    Scenario: A crop without a position is listed without one
        Given a planted crop "loose" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "loose" has no position
        And the crop "loose" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history entry of "loose" should have no "position"

    Scenario: A plant retired from the catalogue still gives its family, genus and spacing
        Given a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 20, 20
        And the crop "tomato" was harvested on "2026-09-15"
        And the plant of the crop "tomato" has been deleted
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And each item should hold exactly the fields "plantInstanceId, bedId, plantId, familyId, genus, spacingCm, position, sownAt, enteredAt, endedAt, removedAt, endReason, growthStatus"

    # --------------------------------------------------------------------------
    # Crops that moved between beds
    # --------------------------------------------------------------------------

    Scenario: A crop still growing elsewhere has left its first bed
        Given a crop "tomato" sown on "2026-03-01" in bed "North" moved to the beds "South" on the days "2026-04-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][in]=<North>,<South>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop   | bed   | enteredAt  | endedAt    | endReason    |
            | tomato | North | 2026-03-01 | 2026-04-15 | transplanted |
        And the history entry of "tomato" should hold "\"growing\"" as "growthStatus"
        And the history entry of "tomato" should have no "position"
        And the history entry of "tomato" should have no "removedAt"

    Scenario: A transplanted crop harvested later is listed in both beds
        Given a crop "tomato" sown on "2026-03-01" in bed "North" moved to the beds "South" on the days "2026-04-15"
        And the crop "tomato" was harvested on "2026-08-20"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][in]=<North>,<South>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop   | bed   | enteredAt  | endedAt    | endReason    |
            | tomato | South | 2026-04-15 | 2026-08-20 | harvested    |
            | tomato | North | 2026-03-01 | 2026-04-15 | transplanted |

    Scenario: Every stay of a transplanted crop removed by mistake is a mistake
        Given a crop "wrong" sown on "2026-03-01" in bed "North" moved to the beds "South" on the days "2026-04-15"
        And the crop "wrong" was removed by mistake on "2026-04-20"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][in]=<North>,<South>&filter[endReason][in]=mistake,transplanted"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should hold the stays:
            | crop  | bed   | enteredAt  | endedAt    | endReason |
            | wrong | South | 2026-04-15 |            | mistake   |
            | wrong | North | 2026-03-01 | 2026-04-15 | mistake   |

    Scenario: Asking for transplants lists only the stays left by a transplant
        Given a crop "moved" sown on "2026-03-01" in bed "North" moved to the beds "South" on the days "2026-04-15"
        And a crop "wrong" sown on "2026-03-01" in bed "North" moved to the beds "South" on the days "2026-04-16"
        And the crop "wrong" was removed by mistake on "2026-04-20"
        And a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 60, 20
        And the crop "tomato" was harvested on "2026-09-15"
        When I send a GET user request to "/api/v1/plant-instances/history?filter[bedId][eq]=<North>&filter[endReason][eq]=transplanted"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the history should list the crops "moved" in order
