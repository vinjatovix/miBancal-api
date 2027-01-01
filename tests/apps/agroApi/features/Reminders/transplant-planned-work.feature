@reminders
Feature: A transplant completes the transplant that I had planned
    As a gardener
    I want the reminder to transplant my plants to be done once I transplant them
    So that nobody is told to move them again

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Garden"
        And the location "Garden" has a bed named "North"
        And the location "Garden" has a bed named "South" at 500, 500
        And the location "Garden" has a bed named "East" at 1000, 500
        And the gardener "lucia" is signed in

    Scenario Outline: The plan of several crops due on <day> is <status> once they move
        Given the bed "North" has 3 growing crops of the plant called "seedlings"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop      | type       | day   |
            | plan | North | seedlings | transplant | <day> |
        When the signed-in gardener transplants on "2026-12-10":
            | crops     | bed   |
            | seedlings | South |
        Then the response status code should be 200
        And the stored reminder "plan" should match:
            | field              | operator | value    |
            | bedId              | eq       | <South>  |
            | status             | eq       | <status> |
            | version            | eq       | 1        |
            | metadata.updatedBy | eq       | system   |
            | resolutionCode     | <code>   | <value>  |
        And the stored reminder "plan" should hold the crops "seedlings" in order
        And the stored reminder "plan" should hold no null
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "plan" should match:
            | field   | operator | value    |
            | bedId   | eq       | <South>  |
            | status  | eq       | <status> |
            | version | eq       | 1        |

        Examples:
            | day        | status    | code   | value        |
            | 2026-11-20 | completed | eq     | actionLogged |
            | 2026-12-10 | completed | eq     | actionLogged |
            | 2026-12-11 | completed | eq     | actionLogged |
            | 2026-12-17 | completed | eq     | actionLogged |
            | 2026-12-18 | pending   | absent |              |

    Scenario Outline: One move leaves the plans due on <first> and <second> as <firstStatus> and <secondStatus>
        Given the bed "North" has 3 growing crops of the plant called "seedlings"
        And the gardener "lucia" has these reminders:
            | name   | bed   | crop      | type       | day      |
            | first  | North | seedlings | transplant | <first>  |
            | second | North | seedlings | transplant | <second> |
        When the signed-in gardener transplants on "2026-12-10":
            | crops     | bed   |
            | seedlings | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "first" should match:
            | field   | operator | value         |
            | bedId   | eq       | <South>       |
            | status  | eq       | <firstStatus> |
            | version | eq       | 1             |
        And the stored reminder "second" should match:
            | field   | operator | value          |
            | bedId   | eq       | <South>        |
            | status  | eq       | <secondStatus> |
            | version | eq       | 1              |

        Examples:
            | first      | second     | firstStatus | secondStatus |
            | 2026-12-10 | 2026-12-15 | completed   | pending      |
            | 2026-12-08 | 2026-12-10 | completed   | completed    |

    Scenario: Only the crops that move have done their plan
        Given the bed "North" has 15 growing crops of the plant called "stay"
        And the bed "North" has 5 growing crops of the plant called "leave"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop        | type       | day        |
            | plan | North | stay, leave | transplant | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | leave | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the only completed transplant reminder for the crops "leave" in the bed "South" is called "part"
        And the stored reminder "part" should match:
            | field              | operator | value        |
            | resolutionCode     | eq       | actionLogged |
            | version            | eq       | 1            |
            | metadata.updatedBy | eq       | system       |
        And the only pending transplant reminder for the crops "stay" in the bed "North" is called "rest"
        And the stored reminder "plan" should hold the crops "stay" in order

    Scenario: The plan is done in each bed when the crops go to two
        Given the bed "North" has 2 growing crops of the plant called "a"
        And the bed "North" has 3 growing crops of the plant called "b"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop | type       | day        |
            | plan | North | a, b | transplant | 2026-12-12 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | a     | South |
            | b     | East  |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the only completed transplant reminder for the crops "a" in the bed "South" is called "original"
        And the only completed transplant reminder for the crops "b" in the bed "East" is called "part"

    Scenario: A second move on one day does not complete a plan for later that week
        Given the crop "c1" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-10 |
        And the crop "c2" of the plant stood in these beds:
            | bed   | since      |
            | North |            |
            | South | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | type       | day        | editor | version |
            | plan | South | c1, c2 | transplant | 2026-12-14 | system | 1       |
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed  |
            | c1, c2 | East |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "plan" should match:
            | field   | operator | value   |
            | bedId   | eq       | <East>  |
            | status  | eq       | pending |
            | version | eq       | 2       |

    Scenario: The log entry of the move completes the plan of one crop, and only once
        Given the bed "North" has a crop named "alone" of the plant at 20, 20
        And the bed "North" has a crop named "leaves" of the plant at 60, 20
        And the bed "North" has a crop named "stays" of the plant at 20, 60
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop          | type       | day        |
            | solo  | North | alone         | transplant | 2026-12-10 |
            | later | North | alone         | transplant | 2026-12-14 |
            | both  | North | stays, leaves | transplant | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops         | bed   |
            | alone, leaves | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored reminder "solo" should match:
            | field   | operator | value   |
            | bedId   | eq       | <South> |
            | status  | eq       | pending |
            | version | eq       | 1       |
        And the only pending transplant reminder for the crops "leaves" in the bed "South" is called "part"
        When the reminders consumer processes staged events
        Then the stored reminder "solo" should match:
            | field          | operator | value        |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
            | version        | eq       | 2            |
        And the stored reminder "part" should match:
            | field   | operator | value     |
            | status  | eq       | completed |
            | version | eq       | 2         |
        And the stored reminder "later" should match:
            | field   | operator | value   |
            | bedId   | eq       | <South> |
            | status  | eq       | pending |
            | version | eq       | 1       |
        And the stored reminder "both" should match:
            | field  | operator | value   |
            | bedId  | eq       | <North> |
            | status | eq       | pending |

    Scenario: Other work of the crops goes with them pending, and the plan of the whole bed stays
        Given the bed "North" has 3 growing crops of the plant called "seedlings"
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop      | type       | day        |
            | water | North | seedlings | watering   | 2026-12-10 |
            | bed   | North |           | transplant | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops     | bed   |
            | seedlings | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "water" should match:
            | field   | operator | value   |
            | bedId   | eq       | <South> |
            | status  | eq       | pending |
            | version | eq       | 1       |
        And the reminder "bed" should be stored as it was seeded

    Scenario Outline: The move of a plant completes one of the plans that it shares with a dead one in <deadIn>
        Given the bed "North" has a crop named "moves" of the plant at 20, 20
        And the bed "<deadIn>" has 1 dead crop of the plant called "dead"
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop        | type       | day        |
            | due   | North | moves, dead | transplant | 2026-12-10 |
            | later | North | moves, dead | transplant | 2026-12-14 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | moves | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "due" should match:
            | field          | operator | value        |
            | bedId          | eq       | <South>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "later" should match:
            | field  | operator | value   |
            | bedId  | eq       | <South> |
            | status | eq       | pending |

        Examples:
            | deadIn |
            | North  |
            | South  |

    Scenario: The move of the only plant of a bed leaves the transplants planned for both beds
        Given the bed "North" has a crop named "alone" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name    | bed   | type       | day        |
            | left    | North | transplant | 2026-12-10 |
            | arrived | South | transplant | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed   |
            | alone | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the reminder "left" should be stored as it was seeded
        And the reminder "arrived" should be stored as it was seeded

    Scenario: Moves to a seedbed and to a garden bed complete their due plans and leave the others
        Given the location "Garden" has these beds:
            | name  | type    | x   | y   | width | height |
            | Tray1 | seedbed | 0   | 200 | 200   | 200    |
            | Tray2 | seedbed | 300 | 200 | 200   | 200    |
            | Tray3 | seedbed | 600 | 200 | 200   | 200    |
        And the bed "Tray1" has a crop named "pSolo" of the plant at 20, 20
        And the bed "Tray1" has a crop named "pSet1" of the plant at 50, 20
        And the bed "Tray1" has a crop named "pSet2" of the plant at 80, 20
        And the bed "Tray2" has a crop named "tSolo" of the plant at 20, 20
        And the bed "Tray2" has a crop named "tSet1" of the plant at 50, 20
        And the bed "Tray2" has a crop named "tSet2" of the plant at 80, 20
        And the gardener "lucia" has these reminders:
            | name          | bed   | crop         | type        | day        |
            | prickSolo     | Tray1 | pSolo        | prickingOut | 2026-12-10 |
            | prickLater    | Tray1 | pSolo        | prickingOut | 2026-12-14 |
            | prickSet      | Tray1 | pSet1, pSet2 | prickingOut | 2026-12-10 |
            | prickSetLater | Tray1 | pSet1, pSet2 | prickingOut | 2026-12-14 |
            | prickTray     | Tray1 |              | prickingOut | 2026-12-10 |
            | transSolo     | Tray2 | tSolo        | transplant  | 2026-12-10 |
            | transLater    | Tray2 | tSolo        | transplant  | 2026-12-14 |
            | transSet      | Tray2 | tSet1, tSet2 | transplant  | 2026-12-10 |
            | transSetLater | Tray2 | tSet1, tSet2 | transplant  | 2026-12-14 |
            | transTray     | Tray2 |              | transplant  | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops        | bed   |
            | pSolo        | Tray3 |
            | pSet1, pSet2 | Tray3 |
            | tSolo        | South |
            | tSet1, tSet2 | South |
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored reminder "prickSet" should match:
            | field          | operator | value        |
            | bedId          | eq       | <Tray3>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "prickSetLater" should match:
            | field   | operator | value   |
            | bedId   | eq       | <Tray3> |
            | status  | eq       | pending |
        When the reminders consumer processes staged events
        Then the stored reminder "prickSolo" should match:
            | field          | operator | value        |
            | bedId          | eq       | <Tray3>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "prickLater" should match:
            | field   | operator | value   |
            | bedId   | eq       | <Tray3> |
            | status  | eq       | pending |
        And the stored reminder "prickSet" should match:
            | field          | operator | value        |
            | bedId          | eq       | <Tray3>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "prickSetLater" should match:
            | field   | operator | value   |
            | bedId   | eq       | <Tray3> |
            | status  | eq       | pending |
        And the reminder "prickTray" should be stored as it was seeded
        And the stored reminder "transSolo" should match:
            | field          | operator | value        |
            | bedId          | eq       | <South>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "transLater" should match:
            | field   | operator | value   |
            | bedId   | eq       | <South> |
            | status  | eq       | pending |
        And the stored reminder "transSet" should match:
            | field          | operator | value        |
            | bedId          | eq       | <South>      |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
        And the stored reminder "transSetLater" should match:
            | field   | operator | value   |
            | bedId   | eq       | <South> |
            | status  | eq       | pending |
        And the reminder "transTray" should be stored as it was seeded

    Scenario Outline: The plan of crops of two species is done once when they move to a <type>
        Given a plant named "Lettuce" with min spacing 10 exists
        And a plant named "Tomato" with min spacing 10 exists
        And the location "Garden" has these beds:
            | name   | type   | x    | y   | width | height |
            | Target | <type> | 1500 | 500 | 200   | 200    |
        And the bed "North" has 3 growing crops of the plant "Lettuce" called "lettuces"
        And the bed "North" has 2 growing crops of the plant "Tomato" called "tomatoes"
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop               | type   | day        |
            | due   | North | lettuces, tomatoes | <work> | 2026-12-10 |
            | later | North | lettuces, tomatoes | <work> | 2026-12-15 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops              | bed    |
            | lettuces, tomatoes | Target |
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored reminder "due" should match:
            | field          | operator | value        |
            | bedId          | eq       | <Target>     |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
            | version        | eq       | 1            |
        And the stored reminder "later" should match:
            | field   | operator | value    |
            | bedId   | eq       | <Target> |
            | status  | eq       | pending  |
            | version | eq       | 1        |
        When the reminders consumer processes staged events
        Then the stored reminder "due" should match:
            | field   | operator | value     |
            | status  | eq       | completed |
            | version | eq       | 1         |
        And the stored reminder "later" should match:
            | field   | operator | value   |
            | status  | eq       | pending |
            | version | eq       | 1       |

        Examples:
            | type       | work        |
            | raised_bed | transplant  |
            | seedbed    | prickingOut |

    Scenario Outline: The plans of each of four crops are done shortly after they move together to a <type>
        Given the location "Garden" has these beds:
            | name   | type   | x    | y   | width | height |
            | Target | <type> | 1500 | 500 | 200   | 200    |
        And the bed "North" has 4 growing crops of the plant called "seedlings"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop        | type   | day        |
            | r1   | North | seedlings.1 | <work> | 2026-12-10 |
            | r2   | North | seedlings.2 | <work> | 2026-12-10 |
            | r3   | North | seedlings.3 | <work> | 2026-12-10 |
            | r4   | North | seedlings.4 | <work> | 2026-12-10 |
            | bed  | North |             | <work> | 2026-12-10 |
        When the signed-in gardener transplants on "2026-12-10":
            | crops     | bed    |
            | seedlings | Target |
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the reminders "r1, r2, r3, r4" should all be stored as pending
        And the reminder "bed" should be stored as it was seeded
        When the reminders consumer processes staged events
        Then the reminders "r1, r2, r3, r4" should all be stored as completed
        And the reminder "bed" should be stored as it was seeded

        Examples:
            | type       | work        |
            | raised_bed | transplant  |
            | seedbed    | prickingOut |
