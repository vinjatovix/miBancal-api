@plants @create-plant
Feature: Create a new plant
  In order to make a new plant available in the system
  As an administrator
  I want to be able to create a new plant

  Scenario: Fail to create a plant with missing required fields
    Given a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
      }
      """
    Then the response status code should be 400
    And the response errors should include "identity"
    And the response errors should include "traits"
    And the response errors should include "phenology"
    And the response errors should include "knowledge"
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with missing required identity and knowledge fields
    Given a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "family": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 10,
              "max": 20
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "identity.scientificName"
    And the response errors should include "knowledge.rootSystem"
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with an invalid Uuid
    Given a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "invalid-uuid",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "scientificName": "Solanum lycopersicum",
          "family": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 10,
              "max": 20
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "id"
    And the response body should not echo "invalid-uuid"
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with unknown request body properties
    Given a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea",
        "unknownProperty": "notAllowed",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "scientificName": "Solanum lycopersicum",
          "family": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 10,
              "max": 20
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "unknownProperty"
    And response matches OpenAPI contract

  Scenario: Create a minimal new plant with valid data
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "scientificName": "Solanum lycopersicum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 20,
              "max": 40
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 201
    And the response should have ETag '"0"'
    And response matches OpenAPI contract

  Scenario: Collaborator creates a plant successfully
    Given a family exists
    And a POST collaborator request to "/api/v1/plants" with body
      """
      {
        "id": "e2a2c13d-8692-498f-be21-2e65d2105191",
        "identity": {
          "name": {
            "primary": "Collaborator Basil"
          },
          "scientificName": "Ocimum basilicum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 20,
              "max": 60
            },
            "spread": {
              "min": 20,
              "max": 40
            }
          },
          "spacingCm": {
            "min": 20,
            "max": 30
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              3,
              4,
              5
            ],
            "seedsPerHole": {
              "min": 2,
              "max": 4
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              6,
              7,
              8
            ]
          },
          "harvest": {
            "months": [
              6,
              7,
              8,
              9
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/basil.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 15, "max": 25 }, "spreadCm": { "min": 15, "max": 25 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7.5
            },
            "availableDepthCm": {
              "min": 20,
              "max": 40
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 201
    And the response should have ETag '"0"'
    And the response audit data should show the collaborator as creator
    And response matches OpenAPI contract

  Scenario: Create a plant that never flowers nor is harvested
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "0b6f2a43-41e2-4d27-9a4e-6c1f5a8f3d10",
        "identity": {
          "name": { "primary": "Horsetail" },
          "scientificName": "Equisetum arvense",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": { "min": 10, "max": 50 },
            "spread": { "min": 10, "max": 30 }
          },
          "spacingCm": { "min": 20, "max": 40 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 10, "max": 20 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "rhizome", "depthCm": { "min": 10, "max": 60 }, "spreadCm": { "min": 10, "max": 80 } },
          "soil": {
            "ph": { "min": 5, "max": 7 },
            "availableDepthCm": { "min": 20, "max": 40 }
          },
          "light": { "hoursMin": 4, "type": "partial_shade" },
          "propagation": { "methods": { "division": { "seasons": ["spring"] } } }
        }
      }
      """
    Then the response status code should be 201
    And the response body should contain
      """
      {
        "phenology": {
          "flowering": { "months": [] },
          "harvest": { "months": [] }
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Create a vegetatively propagated plant with no sowing block
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "7c1f0e2d-4a6b-4c8d-9e0f-1a2b3c4d5e6f",
        "identity": {
          "name": { "primary": "Garlic" },
          "scientificName": "Allium sativum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": { "min": 30, "max": 60 },
            "spread": { "min": 10, "max": 20 }
          },
          "spacingCm": { "min": 10, "max": 15 }
        },
        "phenology": {
          "flowering": { "months": [6] },
          "harvest": { "months": [7] }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/garlic.jpg" }],
          "rootSystem": { "type": "bulb", "depthCm": { "min": 5, "max": 15 }, "spreadCm": { "min": 5, "max": 10 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 20, "max": 40 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": { "division": { "seasons": ["autumn"] } } }
        }
      }
      """
    Then the response status code should be 201
    And the response should have ETag '"0"'
    And the response phenology should omit sowing
    And no sowing should be stored for plant "7c1f0e2d-4a6b-4c8d-9e0f-1a2b3c4d5e6f"
    And response matches OpenAPI contract

  Scenario: Create a plant with neither sowing nor flowering
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "2f8b6d4c-1e3a-4b5c-8d7e-9f0a1b2c3d4e",
        "identity": {
          "name": { "primary": "Mint" },
          "scientificName": "Mentha spicata",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": { "min": 20, "max": 60 },
            "spread": { "min": 30, "max": 100 }
          },
          "spacingCm": { "min": 20, "max": 40 }
        },
        "phenology": {
          "harvest": { "months": [6, 7, 8] }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/mint.jpg" }],
          "rootSystem": { "type": "rhizome", "depthCm": { "min": 5, "max": 20 }, "spreadCm": { "min": 20, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7.5 },
            "availableDepthCm": { "min": 20, "max": 40 }
          },
          "light": { "hoursMin": 4, "type": "partial_shade" },
          "propagation": { "methods": { "division": { "seasons": ["spring"] } } }
        }
      }
      """
    Then the response status code should be 201
    And the response phenology should omit sowing
    And the response body should contain
      """
      {
        "phenology": {
          "flowering": { "months": [] }
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with an incomplete sowing block
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum incompletum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "sowing": {
            "months": [],
            "seedsPerHole": { "min": 1, "max": 2 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          },
          "flowering": { "months": [6] },
          "harvest": { "months": [8] }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "phenology.sowing.germinationDays"
    And the response errors should include "phenology.sowing.months"
    And no plant should be stored with id "9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d"
    And response matches OpenAPI contract

  Scenario: Create a seed crop with a complete sowing block (no regression)
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "3a4b5c6d-7e8f-4a0b-8c1d-2e3f4a5b6c7d",
        "identity": {
          "name": { "primary": "Pepper" },
          "scientificName": "Capsicum annuum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 120 },
            "spread": { "min": 20, "max": 50 }
          },
          "spacingCm": { "min": 30, "max": 50 }
        },
        "phenology": {
          "sowing": {
            "months": [2, 3],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 7, "max": 21 },
            "methods": {
              "direct": { "depthCm": { "min": 1, "max": 2 } },
              "starter": { "depthCm": { "min": 0.5, "max": 1 } }
            }
          },
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/pepper.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 20, "max": 50 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": { "seeds": {} } }
        }
      }
      """
    Then the response status code should be 201
    And the response phenology should include sowing
    And the response body should contain
      """
      {
        "phenology": {
          "sowing": {
            "months": [2, 3],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 7, "max": 21 },
            "methods": {
              "direct": { "depthCm": { "min": 1, "max": 2 } },
              "starter": { "depthCm": { "min": 0.5, "max": 1 } }
            }
          }
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Create a new plant with all fields filled
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "646234a8-5c4c-405f-a93b-b7f70d42fec3",
        "identity": {
          "name": {
            "primary": "Caléndula",
            "aliases": [
              "Maravilla"
            ]
          },
          "family": "<familyId>",
          "scientificName": "Calendula officinalis"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": {
              "min": 30,
              "max": 60
            },
            "spread": {
              "min": 20,
              "max": 40
            }
          },
          "spacingCm": {
            "min": 20,
            "max": 30
          },
          "ecological": {
            "edible": true,
            "toxic": false
          }
        },
        "phenology": {
          "sowing": {
            "seedsPerHole": {
              "min": 2,
              "max": 3
            },
            "germinationDays": {
              "min": 7,
              "max": 14
            },
            "months": [
              3,
              4,
              5,
              6
            ],
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              },
              "starter": {
                "depthCm": {
                  "min": 0.5,
                  "max": 1
                }
              }
            }
          },
          "flowering": {
            "months": [
              4,
              5,
              6,
              7,
              8,
              9,
              10
            ],
            "pollination": {
              "types": [
                "self",
                "insect"
              ],
              "agents": [
                "bees",
                "butterflies"
              ]
            }
          },
          "harvest": {
            "months": [
              5,
              6,
              7,
              8,
              9,
              10
            ],
            "description": "Harvest flowers when fully open and dry on plant."
          }
        },
        "knowledge": {
          "soil": {
            "ph": {
              "min": 6,
              "max": 7.5
            },
            "availableDepthCm": {
              "min": 15,
              "max": 30
            }
          },
          "rootSystem": {
            "type": "taproot",
            "depthCm": {
              "min": 20,
              "max": 50
            },
            "spreadCm": {
              "min": 10,
              "max": 25
            }
          },
          "watering": {
            "frequency": "weekly",
            "conditions": [
              "no_rain"
            ]
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun",
            "preference": "morning"
          },
          "pruning": [
            {
              "type": "maintenance",
              "intensity": "light",
              "seasons": ["spring"],
              "frequencyPerYear": 2,
              "bestPractices": [
                "Remove wilted flowers",
                "Encourage continuous blooming"
              ]
            }
          ],
          "propagation": {
            "methods": {
              "seeds": {
                "seasons": ["spring"],
                "estimatedTimeWeeks": {
                  "min": 1,
                  "max": 2
                },
                "bestPractices": [
                  "Sow directly in place",
                  "Keep soil moist during germination"
                ]
              },
              "cuttings": {
                "seasons": ["spring"],
                "estimatedTimeWeeks": {
                  "min": 3,
                  "max": 5
                },
                "bestPractices": [
                  "Use semi-hardwood cuttings",
                  "Maintain humidity"
                ]
              }
            }
          },
          "ecology": {
            "strategicBenefits": [
              "attr_pollinator",
              "trap_crop",
              "nematode_control"
            ]
          },
          "resources": [
            {
              "type": "image",
              "url": "https://example.com/calendula.jpg",
              "title": "Caléndula en flor",
              "source": "system",
              "tags": [
                "flower",
                "reference"
              ]
            },
            {
              "type": "article",
              "url": "https://example.com/calendula-care",
              "title": "Guía de cultivo de caléndula",
              "source": "system",
              "tags": [
                "care",
                "guide"
              ]
            },
            {
              "type": "video",
              "url": "https://example.com/calendula-video",
              "title": "Cultivo paso a paso",
              "source": "system",
              "tags": [
                "tutorial"
              ]
            }
          ],
          "notes": [
            "Self-sows easily",
            "May require thinning after germination"
          ]
        }
      }
      """
    Then the response status code should be 201
    And the response should have ETag '"0"'
    And the response body matches "true" for field "traits.ecological.edible"
    And the response body matches "false" for field "traits.ecological.toxic"
    And response matches OpenAPI contract

  Scenario: Fail to create a plant that sends the read-only image
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "3c9e1a52-7d4b-4f6e-9a21-5b8c0d7e4f13",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum imaginis",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 5, "max": 10 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        },
        "image": { "url": "https://example.org/tomato.jpg" }
      }
      """
    Then the response status code should be 400
    And the response errors should include "image"
    And no plant should be stored with id "3c9e1a52-7d4b-4f6e-9a21-5b8c0d7e4f13"
    And response matches OpenAPI contract

  Scenario Outline: Fail to create a plant without an image resource (<case>)
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "6d2b8f4a-9c1e-4b7d-a3f5-2e8c0b9d7a14",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum sine imagine",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 5, "max": 10 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }<resources>
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "knowledge.resources"
    And no plant should be stored with id "6d2b8f4a-9c1e-4b7d-a3f5-2e8c0b9d7a14"
    And response matches OpenAPI contract

    Examples:
      | case                | resources                                                                |
      | no resources        |                                                                          |
      | empty resource list | , "resources": []                                                        |
      | no image resource   | , "resources": [{ "type": "video", "url": "https://example.org/a.mp4" }] |

  Scenario: A created plant sends the image derived from its first image resource
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "8a1d4c6e-2b3f-4a5d-8e9f-0c1b2a3d4e5f",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum pictum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 5, "max": 10 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} },
          "resources": [
            { "type": "video", "url": "https://example.org/sowing.mp4" },
            { "type": "image", "url": "https://example.org/tomato.jpg", "title": "Tomato plant", "source": "Wikimedia" }
          ]
        }
      }
      """
    Then the response status code should be 201
    And the plant image should be:
      | url                            | title        | source    |
      | https://example.org/tomato.jpg | Tomato plant | Wikimedia |
    And response matches OpenAPI contract

  Scenario: A created plant whose first image has no title nor source sends only its url
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "5e7f9a1b-3c4d-4e6f-8a0b-1c2d3e4f5a6b",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum nudum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 5, "max": 10 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} },
          "resources": [
            { "type": "image", "url": "https://example.org/bare.jpg" }
          ]
        }
      }
      """
    Then the response status code should be 201
    And the plant image should be:
      | url                          |
      | https://example.org/bare.jpg |
    And response matches OpenAPI contract

  Scenario: Fail to create a plant if family doesn't exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "0b2bc0e2-9e2e-4765-a7f5-c524ae9db804",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "scientificName": "Solanum lycopersicum",
          "family": "ff8e78aa-8410-40bb-ad9f-c48110ffe59a"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 20,
              "max": 40
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    Then the response body should be
      """
      {
        "message": "Family with id ff8e78aa-8410-40bb-ad9f-c48110ffe59a does not exist"
      }
      """
    And response matches OpenAPI contract


  Scenario: Fail to create a plant without authentication
    Given a POST request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with invalid roles
    Given a POST user request to "/api/v1/plants" with body
      """
      {
        "id": "f4529c3f-c474-4386-ac48-ce769f1c86ea"
      }
      """
    Then the response status code should be 403
    And response matches OpenAPI contract

  Scenario: Fail to create a plant that already exists
    Given a family exists
    And a plant exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "<plantId>",
        "identity": {
          "name": {
            "primary": "Tomato"
          },
          "scientificName": "Solanum lycopersicum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 30,
              "max": 300
            },
            "spread": {
              "min": 30,
              "max": 300
            }
          },
          "spacingCm": {
            "min": 30,
            "max": 300
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1,
              2,
              3
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 3
            },
            "germinationDays": {
              "min": 5,
              "max": 10
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 2
                }
              }
            }
          },
          "flowering": {
            "months": [
              1,
              2,
              3
            ]
          },
          "harvest": {
            "months": [
              1,
              2,
              3
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 20,
              "max": 40
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract

  Scenario: Fail to create a plant whose scientific name is already used ignoring case
    Given a family exists
    And the following plants exist:
      | name   | scientificName       |
      | Tomato | Solanum lycopersicum |
    When a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "2d9c4b1e-7a3f-4e65-8b0d-5c1f9e2a7b34",
        "identity": {
          "name": { "primary": "Cherry tomato" },
          "scientificName": "solanum lycopersicum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": { "min": 10, "max": 50 },
            "spread": { "min": 10, "max": 30 }
          },
          "spacingCm": { "min": 20, "max": 40 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 10, "max": 20 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "rhizome", "depthCm": { "min": 10, "max": 60 }, "spreadCm": { "min": 10, "max": 80 } },
          "soil": {
            "ph": { "min": 5, "max": 7 },
            "availableDepthCm": { "min": 20, "max": 40 }
          },
          "light": { "hoursMin": 4, "type": "partial_shade" },
          "propagation": { "methods": { "division": { "seasons": ["spring"] } } }
        }
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And a GET admin request to "/api/v1/plants/2d9c4b1e-7a3f-4e65-8b0d-5c1f9e2a7b34" should return status 404

  Scenario: A soft-deleted plant keeps its scientific name reserved
    Given a family exists
    And a soft-deleted plant exists with scientific name "Lactuca sativa"
    When a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "6e1a3c5b-9d2f-4a87-b6c4-0f8e2d1a3b59",
        "identity": {
          "name": { "primary": "Reused name" },
          "scientificName": "Lactuca sativa",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "perennial",
          "size": {
            "height": { "min": 10, "max": 50 },
            "spread": { "min": 10, "max": 30 }
          },
          "spacingCm": { "min": 20, "max": 40 }
        },
        "phenology": {
          "sowing": {
            "months": [3, 4],
            "seedsPerHole": { "min": 1, "max": 2 },
            "germinationDays": { "min": 10, "max": 20 },
            "methods": { "direct": { "depthCm": { "min": 1, "max": 2 } } }
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "rhizome", "depthCm": { "min": 10, "max": 60 }, "spreadCm": { "min": 10, "max": 80 } },
          "soil": {
            "ph": { "min": 5, "max": 7 },
            "availableDepthCm": { "min": 20, "max": 40 }
          },
          "light": { "hoursMin": 4, "type": "partial_shade" },
          "propagation": { "methods": { "division": { "seasons": ["spring"] } } }
        }
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract

  # The bounds order is a domain rule (`Range`), not a request-shape one.
  Scenario: Fail to create a plant with invalid range values
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "3debeba3-9ba7-46d8-815e-0d9162d1d346",
        "identity": {
          "name": {
            "primary": "Test"
          },
          "scientificName": "Test scientific",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 50,
              "max": 10
            },
            "spread": {
              "min": 10,
              "max": 20
            }
          },
          "spacingCm": {
            "min": 10,
            "max": 20
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 1
            },
            "germinationDays": {
              "min": 1,
              "max": 2
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 1
                }
              }
            }
          },
          "flowering": {
            "months": [
              1
            ]
          },
          "harvest": {
            "months": [
              1
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 10,
              "max": 20
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with invalid months
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "948ee455-1f52-4cb6-ab87-f990c5645096",
        "identity": {
          "name": {
            "primary": "Test"
          },
          "scientificName": "Test scientific",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 10,
              "max": 20
            },
            "spread": {
              "min": 10,
              "max": 20
            }
          },
          "spacingCm": {
            "min": 10,
            "max": 20
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              0,
              13
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 1
            },
            "germinationDays": {
              "min": 1,
              "max": 2
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 1
                }
              }
            }
          },
          "flowering": {
            "months": [
              1
            ]
          },
          "harvest": {
            "months": [
              1
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/plant.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } },
          "soil": {
            "ph": {
              "min": 6,
              "max": 7
            },
            "availableDepthCm": {
              "min": 10,
              "max": 20
            }
          },
          "light": {
            "hoursMin": 6,
            "type": "full_sun"
          },
          "propagation": {
            "methods": {
              "seeds": {}
            }
          }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "phenology.sowing.months.0"
    And response matches OpenAPI contract

  Scenario Outline: Fail to create a plant with an unsafe knowledge shape
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "5b0f3c1e-8d2a-4f6b-9c7e-1a2b3c4d5e6f",
        "identity": {
          "name": {
            "primary": "Test"
          },
          "scientificName": "Test scientific",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": {
              "min": 10,
              "max": 20
            },
            "spread": {
              "min": 10,
              "max": 20
            }
          },
          "spacingCm": {
            "min": 10,
            "max": 20
          }
        },
        "phenology": {
          "sowing": {
            "months": [
              1
            ],
            "seedsPerHole": {
              "min": 1,
              "max": 1
            },
            "germinationDays": {
              "min": 1,
              "max": 2
            },
            "methods": {
              "direct": {
                "depthCm": {
                  "min": 1,
                  "max": 1
                }
              }
            }
          },
          "flowering": {
            "months": [
              1
            ]
          },
          "harvest": {
            "months": [
              1
            ]
          }
        },
        "knowledge": <knowledge>
      }
      """
    Then the response status code should be 400
    And the response errors should include "<errorPath>"
    And response matches OpenAPI contract

    Examples:
      | knowledge                                                                                                                                                                                                            | errorPath                                 |
      | { "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } }, "soil": { "ph": { "min": 6, "max": 7 }, "availableDepthCm": { "min": 10, "max": 20 } }, "light": { "hoursMin": 6, "type": "full_sun" }, "propagation": { "methods": { "seed": {} } }, "watering": { "frequency": "weekly", "amountMm": 25 } } | knowledge.watering.amountMm               |
      | { "rootSystem": { "type": "fibrous", "depthCm": { "min": 10, "max": 30 }, "spreadCm": { "min": 10, "max": 20 } }, "soil": { "ph": { "min": 6, "max": 7 }, "availableDepthCm": { "min": 10, "max": 20 } }, "light": { "hoursMin": 6, "type": "full_sun" }, "propagation": { "methods": { "seed.season": { "seasons": ["spring"] } } } }                                 | knowledge.propagation.methods.seed.season |

  Scenario: Create a plant with a complete thermal profile
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "3b7e2a91-5c4d-4f8e-9a1b-0c2d3e4f5a60",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum thermale",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] },
          "thermal": {
            "baseTemperature": 10,
            "upperCutoff": 30,
            "milestones": [
              {
                "milestone": "harvest",
                "targetGdd": 1200,
                "fromEvent": "transplant",
                "description": "Standard mid-season cultivar"
              }
            ],
            "sources": ["UC Davis IPM, Tomato degree-day model"]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/tomato.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 201
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "phenology": {
          "thermal": {
            "baseTemperature": 10,
            "upperCutoff": 30,
            "milestones": [
              {
                "milestone": "harvest",
                "targetGdd": 1200,
                "fromEvent": "transplant",
                "description": "Standard mid-season cultivar"
              }
            ],
            "sources": ["UC Davis IPM, Tomato degree-day model"]
          }
        }
      }
      """
    And response matches OpenAPI contract

  Scenario: Create a plant with a milestone marked approximate
    Given a family exists
    When a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "9c2f4e1a-7b3d-4a5e-8f6c-1d2e3f4a5b6c",
        "identity": {
          "name": { "primary": "Pepper" },
          "scientificName": "Capsicum approximatum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 90 },
            "spread": { "min": 30, "max": 60 }
          },
          "spacingCm": { "min": 40, "max": 50 }
        },
        "phenology": {
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] },
          "thermal": {
            "baseTemperature": 10,
            "milestones": [
              {
                "milestone": "harvest",
                "targetGdd": 1100,
                "fromEvent": "transplant",
                "approximate": true,
                "description": "Counted from a single-season pot trial"
              },
              {
                "milestone": "flowering",
                "targetGdd": 600,
                "fromEvent": "sowing",
                "approximate": false
              }
            ]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/pepper.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 50 }, "spreadCm": { "min": 30, "max": 60 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 201
    And the response thermal harvest milestone should be marked approximate
    And the response thermal flowering milestone should carry no approximate flag
    And response matches OpenAPI contract

  Scenario: Create a plant without a thermal profile
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "4c8f3ba2-6d5e-4a9f-8b2c-1d3e4f5a6b71",
        "identity": {
          "name": { "primary": "Pepper" },
          "scientificName": "Capsicum sine calore",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/tomato.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 201
    And the response phenology should omit thermal
    And response matches OpenAPI contract

  Scenario: Fail to create a plant with a thermal profile without a catalog role
    Given a family exists
    And a POST user request to "/api/v1/plants" with body
      """
      {
        "id": "5d9a4cb3-7e6f-4b0a-9c3d-2e4f5a6b7c82",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum prohibitum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] },
          "thermal": {
            "baseTemperature": 10,
            "upperCutoff": 30,
            "milestones": [
              {
                "milestone": "harvest",
                "targetGdd": 1200,
                "fromEvent": "transplant",
                "description": "Standard mid-season cultivar"
              }
            ],
            "sources": ["UC Davis IPM, Tomato degree-day model"]
          }
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/tomato.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 403
    And no plant should be stored with id "5d9a4cb3-7e6f-4b0a-9c3d-2e4f5a6b7c82"
    And response matches OpenAPI contract

  Scenario Outline: Fail to create a plant with an invalid thermal profile (<case>)
    Given a family exists
    And a POST admin request to "/api/v1/plants" with body
      """
      {
        "id": "6e0b5dc4-8f7a-4c1b-8d4e-3f5a6b7c8d93",
        "identity": {
          "name": { "primary": "Tomato" },
          "scientificName": "Solanum invalidum",
          "family": "<familyId>"
        },
        "traits": {
          "lifecycle": "annual",
          "size": {
            "height": { "min": 30, "max": 200 },
            "spread": { "min": 30, "max": 80 }
          },
          "spacingCm": { "min": 40, "max": 60 }
        },
        "phenology": {
          "flowering": { "months": [6, 7] },
          "harvest": { "months": [8, 9] },
          "thermal": <thermal>
        },
        "knowledge": {
          "resources": [{ "type": "image", "url": "https://example.org/tomato.jpg" }],
          "rootSystem": { "type": "fibrous", "depthCm": { "min": 20, "max": 60 }, "spreadCm": { "min": 30, "max": 80 } },
          "soil": {
            "ph": { "min": 6, "max": 7 },
            "availableDepthCm": { "min": 30, "max": 60 }
          },
          "light": { "hoursMin": 6, "type": "full_sun" },
          "propagation": { "methods": {} }
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "<errorPath>"
    And no plant should be stored with id "6e0b5dc4-8f7a-4c1b-8d4e-3f5a6b7c8d93"
    And response matches OpenAPI contract

    Examples:
      | case                     | thermal                                                                                                                                                                         | errorPath                                  |
      | base below -5            | { "baseTemperature": -6, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }] }                                                                 | phenology.thermal.baseTemperature          |
      | base above 35            | { "baseTemperature": 36, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }] }                                                                 | phenology.thermal.baseTemperature          |
      | cut-off equal to base    | { "baseTemperature": 10, "upperCutoff": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }] }                                              | phenology.thermal.upperCutoff              |
      | cut-off below base       | { "baseTemperature": 10, "upperCutoff": 8, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }] }                                               | phenology.thermal.upperCutoff              |
      | target of zero           | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 0, "fromEvent": "sowing" }] }                                                                    | phenology.thermal.milestones.0.targetGdd   |
      | negative target          | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": -1, "fromEvent": "sowing" }] }                                                                   | phenology.thermal.milestones.0.targetGdd   |
      | repeated milestone       | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }, { "milestone": "harvest", "targetGdd": 900, "fromEvent": "transplant" }] } | phenology.thermal.milestones               |
      | empty milestones         | { "baseTemperature": 10, "milestones": [] }                                                                                                                                     | phenology.thermal.milestones               |
      | missing base             | { "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }] }                                                                                        | phenology.thermal.baseTemperature          |
      | missing milestones       | { "baseTemperature": 10 }                                                                                                                                                       | phenology.thermal.milestones               |
      | unknown milestone        | { "baseTemperature": 10, "milestones": [{ "milestone": "germination", "targetGdd": 100, "fromEvent": "sowing" }] }                                                              | phenology.thermal.milestones.0.milestone   |
      | unknown starting event   | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "emergence" }] }                                                              | phenology.thermal.milestones.0.fromEvent   |
      | blank description        | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing", "description": "   " }] }                                           | phenology.thermal.milestones.0.description |
      | repeated citation        | { "baseTemperature": 10, "milestones": [{ "milestone": "harvest", "targetGdd": 1200, "fromEvent": "sowing" }], "sources": ["FAO 56", " fao 56 "] }                               | phenology.thermal.sources                  |
