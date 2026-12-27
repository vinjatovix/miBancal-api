@plants @get-all-plants
Feature: Get All Plants

  Scenario: Get all plants when plants exist
    Given a family exists
    And a plant exists
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And the response body should contain a paginated list
    And the list should contain at least 1 item
    And response matches OpenAPI contract

  Scenario: Get all plants as an authenticated user
    Given a family exists
    And a plant exists
    When I send a GET user request to "/api/v1/plants"
    Then the response status code should be 200
    And the response body should contain a paginated list
    And the list should contain at least 1 item
    And response matches OpenAPI contract

  Scenario: Regular user does not see soft-deleted plants in the list
    Given a family exists
    And a soft-deleted plant exists
    When I send a GET user request to "/api/v1/plants"
    Then the response status code should be 200
    And the list should be empty
    And response matches OpenAPI contract

  Scenario: Admin sees soft-deleted plants in the list
    Given a family exists
    And a soft-deleted plant exists
    When I send a GET admin request to "/api/v1/plants"
    Then the response status code should be 200
    And the list should contain at least 1 item
    And response matches OpenAPI contract

  Scenario: Collaborator sees soft-deleted plants in the list
    Given a family exists
    And a soft-deleted plant exists
    When I send a GET collaborator request to "/api/v1/plants"
    Then the response status code should be 200
    And the list should contain at least 1 item
    And response matches OpenAPI contract

  Scenario: Get all plants when no plants exist
    Given no plants exist
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And the response body should contain a paginated list
    And the list should be empty
    And response matches OpenAPI contract


  Scenario Outline: Filter plants returns exactly the matching plants (<query>)
    Given a family exists
    And another family exists
    And the following plants exist:
      | name    | scientificName       | family | identity.name.aliases | traits.lifecycle | phenology.sowing.months | traits.spacingCm      | knowledge.light.type | knowledge.rootSystem.type | phenology.sowing.methods.starter | traits.ecological              |
      | Tomate  | Solanum lycopersicum | first  | ["Jitomate"]          | annual           | [3,4]                   | {"min":40,"max":50}   | full_sun             | taproot                   | {"depthCm":{"min":1,"max":2}}    | {"edible":true,"toxic":true}  |
      | Lechuga | Lactuca sativa       | other  | ["Romana"]            | biennial         | [4,9]                   | {"min":20,"max":30}   | partial_shade        | fibrous                   |                                  | {"edible":true,"toxic":false} |
      | Ajo     | Allium sativum       | other  | ["Garlic"]            | perennial        | [10]                    | {"min":10,"max":15}   | full_sun             | bulb                      | {"depthCm":{"min":1,"max":2}}    |                                |
    When I send a GET request to "/api/v1/plants?<query>"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "<plants>" in any order
    And response matches OpenAPI contract

    Examples:
      | query                                                                  | plants             |
      | filter[identity][contains]=mat                                         | Tomate             |
      | filter[identity][eq]=jitomate                                          | Tomate             |
      | filter[identity][in]=Ajo,Lechuga                                       | Ajo,Lechuga        |
      | filter[identity][startsWith]=Lact                                      | Lechuga            |
      | filter[identity][endsWith]=sativum                                     | Ajo                |
      | filter[lifeCycle][eq]=annual                                           | Tomate             |
      | filter[lifeCycle][in]=annual,biennial                                  | Tomate,Lechuga     |
      | filter[sowingMonths][has]=4                                            | Tomate,Lechuga     |
      | filter[sowingMonths][hasAny]=3,10                                      | Tomate,Ajo         |
      | filter[spacingCm][eq]=30                                               | Lechuga,Ajo        |
      | filter[sowingMethod][eq]=starter                                       | Tomate,Ajo         |
      | filter[sowingMethod][in]=direct,starter                                | Tomate,Lechuga,Ajo |
      | filter[lightType][contains]=shade                                      | Lechuga            |
      | filter[rootSystem][in]=taproot,bulb                                    | Tomate,Ajo         |
      | filter[identity][contains]=sativ&filter[sowingMethod][in]=starter      | Ajo                |
      | filter[edible][eq]=true                                                | Tomate,Lechuga     |
      | filter[toxic][eq]=true                                                 | Tomate             |
      | filter[toxic][eq]=false                                                | Lechuga            |
      | filter[edible][eq]=true&filter[toxic][eq]=false                        | Lechuga            |


  Scenario: Filter plants by family
    Given a family exists
    And another family exists
    And the following plants exist:
      | name    | scientificName       | family |
      | Tomate  | Solanum lycopersicum | first  |
      | Lechuga | Lactuca sativa       | other  |
    When I send a GET request to "/api/v1/plants?filter[family][eq]=<familyId>"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Tomate" in any order
    And response matches OpenAPI contract

  Scenario: Filter plants by any of several families
    Given a family exists
    And another family exists
    And the following plants exist:
      | name    | scientificName       | family |
      | Tomate  | Solanum lycopersicum | first  |
      | Lechuga | Lactuca sativa       | other  |
    When I send a GET request to "/api/v1/plants?filter[family][in]=<otherFamilyId>"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Lechuga" in any order
    And response matches OpenAPI contract


  Scenario Outline: Sort plants by <key> <direction>
    Given a family exists
    And the following plants exist:
      | name    | scientificName       |
      | Tomate  | Solanum lycopersicum |
      | apio    | Apium graveolens     |
      | Lechuga | Lactuca sativa       |
    When I send a GET request to "/api/v1/plants?sort[<key>]=<direction>"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be "<plants>"
    And response matches OpenAPI contract

    Examples:
      | key            | direction | plants              |
      | name           | asc       | apio,Lechuga,Tomate |
      | scientificName | desc      | Tomate,Lechuga,apio |


  Scenario Outline: Filter plants with an unsupported filter or value is rejected (<query>)
    When I send a GET request to "/api/v1/plants?<query>"
    Then the response status code should be 400
    And the response errors should include "<path>"
    And response matches OpenAPI contract

    Examples:
      | query                                          | path                             |
      | filter[aliases][hasAny]=tomato,roma            | filter.aliases                   |
      | filter[strategicBenefits][contains]=nitrogen   | filter.strategicBenefits         |
      | filter[spacingCm][lte]=20                      | filter.spacingCm.lte             |
      | filter[lightHoursMin][gte]=6                   | filter.lightHoursMin.gte         |
      | filter[soilAvailableDepthCm][lte]=30           | filter.soilAvailableDepthCm.lte  |
      | filter[family][contains]=x                     | filter.family.contains           |
      | filter[lifeCycle][eq]=yearly                   | filter.lifeCycle.eq              |
      | filter[soilPh][eq]=abc                         | filter.soilPh.eq                 |
      | filter[sowingMonths][has]=13                   | filter.sowingMonths.has          |
      | sort[identity.name.primary]=asc                | sort.identity.name.primary       |

  Scenario: A stored field outside the contract is not listed
    Given a family exists
    And a plant exists with an extra stored field "internalNote"
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And the list should contain at least 1 item
    And the response body should not echo "internalNote"
    And response matches OpenAPI contract

  Scenario: A page holding a plant that breaks the contract answers 500 with no data
    Given a family exists
    And a stored plant is missing the required field "traits"
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 500
    And the response body should be
      """
      {
        "message": "Internal server error"
      }
      """
    And response matches OpenAPI contract


  Scenario: List plants with only their identity
    Given a family exists
    And the following plants exist:
      | name    | scientificName       |
      | Tomate  | Solanum lycopersicum |
      | apio    | Apium graveolens     |
      | Lechuga | Lactuca sativa       |
    When I send a GET request to "/api/v1/plants?fields[plants]=identity&pagination[limit]=2"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,identity"
    And the response body should contain
      """
      { "pagination": { "page": 1, "limit": 2, "totalItems": 3, "totalPages": 2 } }
      """
    And response matches OpenAPI contract

  Scenario: List plants with only their slug
    Given a family exists
    And the following named plants exist:
      | name   | scientificName       |
      | Rose   | Rosa canina          |
      | Tomato | Solanum lycopersicum |
    When I send a GET request to "/api/v1/plants?fields[plants]=slug"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,slug"
    And the response body should be
      """
      {
        "data": [
          { "id": "<Rose>", "slug": "rosa-canina" },
          { "id": "<Tomato>", "slug": "solanum-lycopersicum" }
        ],
        "pagination": { "page": 1, "limit": 25, "totalItems": 2, "totalPages": 1 }
      }
      """
    And response matches OpenAPI contract

  Scenario: A filtered, sorted and paged listing keeps its plants with a fieldset
    Given a family exists
    And the following plants exist:
      | name    | scientificName       | traits.lifecycle |
      | Tomate  | Solanum lycopersicum | annual           |
      | apio    | Apium graveolens     | biennial         |
      | Lechuga | Lactuca sativa       | annual           |
      | Ajo     | Allium sativum       | annual           |
    When I send a GET request to "/api/v1/plants?filter[lifeCycle][eq]=annual&sort[name]=desc&pagination[limit]=2&fields[plants]=identity"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be "Tomate,Lechuga"
    And each item should hold exactly the fields "id,identity"
    And the response body should contain
      """
      { "pagination": { "page": 1, "limit": 2, "totalItems": 3, "totalPages": 2 } }
      """
    And response matches OpenAPI contract

  Scenario: Without fields every plant is sent in full
    Given a family exists
    And a plant exists
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,slug,version,identity,traits,phenology,knowledge,image,metadata,status,deletedAt,likesCount"
    And response matches OpenAPI contract

  Scenario: List plants with their image and without their knowledge
    Given a family exists
    And a plant exists with the resources:
      | type  | url                             | title        | source    |
      | image | https://example.org/tomato.jpg  | Tomato plant | Wikimedia |
    When I send a GET request to "/api/v1/plants?fields[plants]=identity,image"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,identity,image"
    And every listed plant image should be:
      | url                            | title        | source    |
      | https://example.org/tomato.jpg | Tomato plant | Wikimedia |
    And response matches OpenAPI contract

  Scenario: The catalog listing fieldset sends exactly its fields
    Given a family exists
    And a plant exists with the resources:
      | type  | url                            |
      | image | https://example.org/tomato.jpg |
    When I send a GET request to "/api/v1/plants?fields[plants]=identity,traits,image,status"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,identity,traits,image,status"
    And response matches OpenAPI contract

  Scenario: The listing sends the first image resource in stored order
    Given a family exists
    And a plant exists with the resources:
      | type  | url                            | title   |
      | video | https://example.org/sowing.mp4 | Sow     |
      | image | https://example.org/first.jpg  | First   |
      | image | https://example.org/second.jpg | Second  |
    When I send a GET request to "/api/v1/plants?fields[plants]=image"
    Then the response status code should be 200
    And every listed plant image should be:
      | url                           | title |
      | https://example.org/first.jpg | First |
    And response matches OpenAPI contract

  Scenario: List plants from several families with their family
    Given plants exist from 3 families
    When I send a GET request to "/api/v1/plants?include=family"
    Then the response status code should be 200
    And every listed plant should carry the summary of its own family
    And response matches OpenAPI contract

  Scenario: Listing a sowing-free plant omits its sowing block
    Given a family exists
    And a plant without a sowing block exists
    When I send a GET request to "/api/v1/plants?fields[plants]=phenology"
    Then the response status code should be 200
    And the list should contain at least 1 item
    And every item should match:
      | field               | operator | value |
      | phenology.flowering | exists   |       |
      | phenology.sowing    | absent   |       |
    And response matches OpenAPI contract

  Scenario: The sowing-month filter excludes sowing-free plants
    Given a family exists
    And a plant that sows in 3 exists
    And a plant without a sowing block exists
    When I send a GET request to "/api/v1/plants?filter[sowingMonths][has]=3"
    Then the response status code should be 200
    And the list should contain at least 1 item
    And every item should match:
      | field                   | operator | value |
      | phenology.sowing.months | hasAny   | 3     |
    And response matches OpenAPI contract

  Scenario Outline: A malformed fields or include on the listing answers 400 (<query>)
    When I send a GET request to "/api/v1/plants?<query>"
    Then the response status code should be 400
    And the response errors should include "<path>"
    And the response body should not echo "<value>"
    And response matches OpenAPI contract

    Examples:
      | query                            | path            | value         |
      | fields[plants]=identity,colour   | fields.plants   | colour        |
      | fields[families]=highlights      | fields.families | highlights    |
      | include=seeds                    | include         | seeds         |
      | fields[plants]=                  | fields.plants   | fields[plants]= |
      | fields[plants]=identity.name     | fields.plants   | identity.name |
      | fields[plants]=Identity          | fields.plants   | Identity      |
      | fields=traits                    | fields          | traits        |

  Scenario: The listing sends each plant's thermal profile only when it has one
    Given a family exists
    And a plant without a thermal profile exists
    And a plant with a thermal profile exists
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And every listed plant should send the thermal profile it has stored
    And response matches OpenAPI contract

  Scenario: Visitor lists, in one read, the plants named by their ids
    Given a family exists
    And the following named plants exist:
      | name  |
      | Rose  |
      | Tulip |
      | Lily  |
      | Daisy |
    When I send a GET request to "/api/v1/plants?filter[id][in]=<Rose>,<Tulip>,<Lily>"
    Then the response status code should be 200
    And the listed plants should be exactly "Rose,Tulip,Lily"
    And response matches OpenAPI contract

  Scenario: Visitor reads only some fields and the family of the plants named by their ids
    Given a family exists
    And the following named plants exist:
      | name  |
      | Rose  |
      | Tulip |
    When I send a GET request to "/api/v1/plants?filter[id][in]=<Rose>,<Tulip>&fields[plants]=identity,image&include=family"
    Then the response status code should be 200
    And the listed plants should be exactly "Rose,Tulip"
    And each item should hold exactly the fields "id,identity,image"
    And every listed plant should carry the summary of its own family
    And response matches OpenAPI contract

  Scenario: Regular user only gets the active plants among the requested ids
    Given a family exists
    And the following named plants exist:
      | name |
      | Rose |
    And a soft-deleted plant named "Wilted" exists
    When I send a GET user request to "/api/v1/plants?filter[id][in]=<Rose>,<Wilted>,0190a6a0-0000-7000-8000-0000000000ff"
    Then the response status code should be 200
    And the listed plants should be exactly "Rose"
    And response matches OpenAPI contract

  Scenario: Administrator also gets the deleted plants among the requested ids
    Given a family exists
    And the following named plants exist:
      | name |
      | Rose |
    And a soft-deleted plant named "Wilted" exists
    When I send a GET admin request to "/api/v1/plants?filter[id][in]=<Rose>,<Wilted>,0190a6a0-0000-7000-8000-0000000000ff"
    Then the response status code should be 200
    And the listed plants should be exactly "Rose,Wilted"
    And response matches OpenAPI contract

  Scenario: Visitor combines the requested ids with another filter
    Given a family exists
    And the following named plants exist:
      | name    | traits.lifecycle |
      | Tomate  | annual           |
      | Lechuga | biennial         |
      | Romero  | perennial        |
    When I send a GET request to "/api/v1/plants?filter[id][in]=<Tomate>,<Lechuga>&filter[lifeCycle][eq]=annual"
    Then the response status code should be 200
    And the listed plants should be exactly "Tomate"
    And response matches OpenAPI contract

  Scenario Outline: Signed-in user intersects the requested ids with their favourites (bookmarked <bookmarked>)
    Given a family exists
    And the following named plants exist:
      | name  |
      | Rose  |
      | Tulip |
    And the plant "Rose" is in my favorites
    When I send a GET user request to "/api/v1/plants?filter[id][in]=<Rose>,<Tulip>&filter[bookmarked][eq]=<bookmarked>"
    Then the response status code should be 200
    And the listed plants should be exactly "<listed>"
    And response matches OpenAPI contract

    Examples:
      | bookmarked | listed |
      | true       | Rose   |
      | false      | Tulip  |

  Scenario: Visitor without a session cannot intersect the requested ids with favourites
    Given a family exists
    And the following named plants exist:
      | name |
      | Rose |
    When I send a GET request to "/api/v1/plants?filter[id][in]=<Rose>&filter[bookmarked][eq]=true"
    Then the response status code should be 401

  Scenario: Visitor reads one plant with filter[id][eq]
    Given a family exists
    And the following named plants exist:
      | name  |
      | Rose  |
      | Tulip |
    When I send a GET request to "/api/v1/plants?filter[id][eq]=<Rose>"
    Then the response status code should be 200
    And the listed plants should be exactly "Rose"
    And response matches OpenAPI contract

  Scenario: Visitor gets an empty page when none of the requested plants exists
    Given no plants exist
    When I send a GET request to "/api/v1/plants?filter[id][in]=0190a6a0-0000-7000-8000-0000000000fe,0190a6a0-0000-7000-8000-0000000000ff"
    Then the response status code should be 200
    And the list should be empty
    And the response body should contain
      """
      {
        "pagination": {
          "totalItems": 0
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Visitor cannot ask for more than 100 plants at once
    When I list the plants with 101 ids
    Then the response status code should be 400
    And the response errors should include "filter.id.in"

  Scenario: Visitor cannot combine eq and in on the plant ids
    When I send a GET request to "/api/v1/plants?filter[id][eq]=0190a6a0-0000-7000-8000-0000000000fe&filter[id][in]=0190a6a0-0000-7000-8000-0000000000ff"
    Then the response status code should be 400
    And the response errors should include "filter.id"

  Scenario Outline: Visitor fetches every page of the plant listing at once without repeats or gaps (<order>)
    Given a family exists
    And the following named plants exist, stored in descending id order:
      | key     | name    |
      | Rosa 1  | Rosa    |
      | Rosa 2  | rosa    |
      | Rosa 3  | Rosa    |
      | Abeto   | Abeto   |
      | Tulipán | Tulipán |
    When I request pages 1 to 3 of "/api/v1/plants?<query>pagination[limit]=2" together
    Then all responses should have status 200
    And the pages together should list each of "Rosa 1,Rosa 2,Rosa 3,Abeto,Tulipán" exactly once
    And the pages together should be ordered by <order>

    Examples:
      | query           | order                                       |
      | sort[name]=asc& | "identity.name.primary" and then by id      |
      |                 | id                                          |
