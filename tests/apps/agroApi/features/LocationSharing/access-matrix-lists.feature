@locations
Feature: Lists that name a place of a shared location
    As a gardener who works in the garden of another person
    I want its beds, crops, stays and seed lots when I name them
    So that my own lists stay mine and the shared garden is one filter away

    Background:
        Given today is "2026-06-30"
        And a family exists
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And a site "Huerta" at 40.4168, -3.7038
        And an outdoor garden bed "Norte" in site "Huerta"
        And a site "Privada" at 40.4168, -3.7038
        And an outdoor garden bed "Secreto" in site "Privada"
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 1000      | sowing    |
        And a crop "Tomate" sown 20 days ago grows in bed "Norte"
        And a crop "Ajo" sown 20 days ago grows in bed "Secreto"
        And site "Huerta" has a forecast of 10 to 20 °C for the next 16 days
        And site "Huerta" recorded 14 to 26 °C on each of the last 20 days
        And the gardener "marta" has a location named "Balcon"
        And the location "Balcon" has a bed named "Maceta"
        And the bed "Maceta" has a crop named "Lechuga" of the plant at 50, 50
        And the gardener "lucia" has a seed lot named "Sobre" of the plant
        And the gardener "marta" has a seed lot named "Bote" of the plant
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"

    Scenario Outline: <gardener> lists <route> and gets <names>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<names>"
        And response matches OpenAPI contract

        Examples: No place named
            | gardener | route            | names           |
            | lucia    | /locations       | Huerta, Privada |
            | marta    | /locations       | Balcon, Huerta  |
            | andres   | /locations       |                 |
            | nora     | /locations       |                 |
            | lucia    | /beds            | Norte, Secreto  |
            | marta    | /beds            | Maceta          |
            | andres   | /beds            |                 |
            | nora     | /beds            |                 |
            | lucia    | /plant-instances | Tomate, Ajo     |
            | marta    | /plant-instances | Lechuga         |
            | andres   | /plant-instances |                 |
            | nora     | /plant-instances |                 |
            | lucia    | /seed-lots       | Sobre           |
            | marta    | /seed-lots       | Bote            |
            | andres   | /seed-lots       |                 |
            | nora     | /seed-lots       |                 |

        Examples: A place of the shared location
            | gardener | route                                                                    | names  |
            | lucia    | /beds?filter[locationId]=<Huerta>                                        | Norte  |
            | marta    | /beds?filter[locationId]=<Huerta>                                        | Norte  |
            | andres   | /beds?filter[locationId]=<Huerta>                                        |        |
            | nora     | /beds?filter[locationId]=<Huerta>                                        |        |
            | lucia    | /plant-instances?filter[bedId][eq]=<Norte>                               | Tomate |
            | marta    | /plant-instances?filter[bedId][eq]=<Norte>                               | Tomate |
            | andres   | /plant-instances?filter[bedId][eq]=<Norte>                               |        |
            | nora     | /plant-instances?filter[bedId][eq]=<Norte>                               |        |
            | lucia    | /seed-lots?filter[locationId][eq]=<Huerta>                               | Sobre  |
            | marta    | /seed-lots?filter[locationId][eq]=<Huerta>                               | Sobre  |
            | andres   | /seed-lots?filter[locationId][eq]=<Huerta>                               |        |
            | nora     | /seed-lots?filter[locationId][eq]=<Huerta>                               |        |
            | lucia    | /seed-lots?filter[locationId][eq]=<Huerta>&filter[plantId][eq]=<plantId> | Sobre  |
            | marta    | /seed-lots?filter[locationId][eq]=<Huerta>&filter[plantId][eq]=<plantId> | Sobre  |
            | andres   | /seed-lots?filter[locationId][eq]=<Huerta>&filter[plantId][eq]=<plantId> |        |
            | nora     | /seed-lots?filter[locationId][eq]=<Huerta>&filter[plantId][eq]=<plantId> |        |

        Examples: A place of a location that is not shared
            | gardener | route                                        | names |
            | marta    | /beds?filter[locationId]=<Privada>           |       |
            | marta    | /plant-instances?filter[bedId][eq]=<Secreto> |       |
            | marta    | /seed-lots?filter[locationId][eq]=<Privada>  |       |

        Examples: Own and shared beds together
            | gardener | route                                                         | names           |
            | marta    | /plant-instances?filter[bedId][in]=<Norte>,<Maceta>,<Secreto> | Tomate, Lechuga |

    Scenario: An editor gets the beds of the shared location with their crops and location
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/beds?filter[locationId]=<Huerta>&include=plantInstances,location"
        Then the response status code should be 200
        And a GET user request to "/api/v1/beds?filter[locationId]=<Huerta>&include=plantInstances,location" should return the same body
        And the listed ids should be exactly those of "Norte"
        And response matches OpenAPI contract

    Scenario Outline: An editor gets the thermal progress that the owner gets from <route>
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And a GET user request to "/api/v1<route>" should return the same body
        And the response body matches "tracked" for field "<field>"
        And response matches OpenAPI contract

        Examples:
            | route                                                              | field                         |
            | /plant-instances?filter[bedId][eq]=<Norte>&include=thermalProgress | data.0.thermalProgress.status |
            | /plant-instances/<Tomate>?include=thermalProgress                  | thermalProgress.status        |

    Scenario Outline: <gardener> lists the past stays of the beds <beds>
        Given the crop "Tomate" was harvested on "2026-06-29"
        And the crop "Ajo" was harvested on "2026-06-29"
        And the crop "Lechuga" was harvested on "2026-06-29"
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][in]=<beds>"
        Then the response status code should be 200
        And the history should hold only the crops of "<names>"
        And response matches OpenAPI contract

        Examples:
            | gardener | beds                       | names           |
            | lucia    | <Norte>,<Secreto>          | Tomate, Ajo     |
            | marta    | <Norte>,<Maceta>,<Secreto> | Tomate, Lechuga |
            | andres   | <Norte>                    |                 |
            | nora     | <Norte>                    |                 |
