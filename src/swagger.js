const port = process.env.PORT || 5000;

export const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Edu-chain Document Registry API",
    version: "1.0.0",
    description:
      "API for registering generated student report PDFs on-chain, verifying PDF authenticity, and downloading stored PDFs from Azure Blob Storage.",
  },
  servers: [
    {
      url: `http://localhost:${port}`,
      description: "Local development server",
    },
  ],
  tags: [
    {
      name: "Admin",
      description: "Admin registration and authentication",
    },
    {
      name: "Documents",
      description: "PDF generation, blockchain registration, verification, and download",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        properties: {
          success: {
            type: "boolean",
            example: false,
          },
          message: {
            type: "string",
            example: "Server error",
          },
          error: {
            type: "string",
            example: "Unexpected failure message",
          },
        },
      },
      AdminCredentials: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            example: "admin@example.com",
          },
          password: {
            type: "string",
            format: "password",
            example: "secret123",
          },
        },
      },
      Admin: {
        type: "object",
        properties: {
          _id: {
            type: "string",
            example: "65f1b1d7e5b5a1f234567890",
          },
          email: {
            type: "string",
            format: "email",
            example: "admin@example.com",
          },
          password: {
            type: "string",
            example: "secret123",
          },
          isAdmin: {
            type: "boolean",
            example: false,
          },
          createdAt: {
            type: "string",
            format: "date-time",
          },
          updatedAt: {
            type: "string",
            format: "date-time",
          },
        },
      },
      StoreResult: {
        type: "object",
        properties: {
          student: {
            type: "string",
            example: "Karma Dorji",
          },
          blobName: {
            type: "string",
            example: "CID001-Karma_Dorji.pdf",
          },
          fileURL: {
            type: "string",
            format: "uri",
            example: "https://account.blob.core.windows.net/certificates/CID001-Karma_Dorji.pdf",
          },
          hash: {
            type: "string",
            example: "0x5b9b8f4c8e5f7f2d4d6e0f9c2b8a7e6d5c4b3a29180706050403020100ffeeaa",
          },
          txHash: {
            type: "string",
            example: "0x9f2a1b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8",
          },
          message: {
            type: "string",
            example: "Already stored on blockchain",
          },
          error: {
            type: "string",
            example: "Hash already registered",
          },
        },
      },
      VerifyResponse: {
        type: "object",
        properties: {
          verified: {
            type: "boolean",
            example: true,
          },
          message: {
            type: "string",
            example: "Document is authentic and has not been tampered with",
          },
          submitter: {
            type: "string",
            example: "0x742d35Cc6634C0532925a3b844Bc454e4438f44e",
          },
          registeredOn: {
            type: "string",
            format: "date-time",
          },
        },
      },
      ValidationIssue: {
        type: "object",
        properties: {
          row: {
            type: "integer",
            example: 3,
          },
          cid: {
            type: "string",
            example: "CID003",
          },
          field: {
            type: "string",
            example: "math",
          },
          type: {
            type: "string",
            example: "missing_value",
          },
          message: {
            type: "string",
            example: "Math mark is missing",
          },
          severity: {
            type: "string",
            enum: ["error", "warning"],
            example: "error",
          },
        },
      },
      ValidationSummary: {
        type: "object",
        properties: {
          totalRows: {
            type: "integer",
            example: 10,
          },
          errorCount: {
            type: "integer",
            example: 1,
          },
          warningCount: {
            type: "integer",
            example: 0,
          },
        },
      },
    },
  },
  paths: {
    "/admin/register": {
      post: {
        tags: ["Admin"],
        summary: "Create a new admin account",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/AdminCredentials",
              },
            },
          },
        },
        responses: {
          201: {
            description: "Admin created successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: true,
                    },
                    message: {
                      type: "string",
                      example: "Admin created successfully",
                    },
                    admin: {
                      $ref: "#/components/schemas/Admin",
                    },
                  },
                },
              },
            },
          },
          400: {
            description: "Admin already exists",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          500: {
            description: "Server error",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/admin/login": {
      post: {
        tags: ["Admin"],
        summary: "Log in as an admin",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/AdminCredentials",
              },
            },
          },
        },
        responses: {
          200: {
            description: "Login successful",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: true,
                    },
                    message: {
                      type: "string",
                      example: "Login successful",
                    },
                    token: {
                      type: "string",
                      example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                    },
                  },
                },
              },
            },
          },
          400: {
            description: "Email or password missing",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          401: {
            description: "Invalid password",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          404: {
            description: "Admin not found",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
          500: {
            description: "Server error",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ErrorResponse",
                },
              },
            },
          },
        },
      },
    },
    "/api/documents/validate-csv": {
      post: {
        tags: ["Documents"],
        summary: "Validate a CSV with n8n and store valid documents on-chain",
        description:
          "Requires a valid admin JWT. The uploaded CSV is parsed and sent to the n8n validation workflow. If n8n returns valid: true, the API generates PDFs, uploads them to Azure Blob Storage, and stores their hashes in the DocumentRegistry smart contract.",
        security: [
          {
            bearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["csv"],
                properties: {
                  csv: {
                    type: "string",
                    format: "binary",
                    description:
                      "CSV file with headers such as cid, name, math, english, science, and grade.",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "CSV passed validation and was stored",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: true,
                    },
                    message: {
                      type: "string",
                      example: "CSV validation passed and documents were stored",
                    },
                    validation: {
                      type: "object",
                      properties: {
                        valid: {
                          type: "boolean",
                          example: true,
                        },
                        issues: {
                          type: "array",
                          items: {
                            $ref: "#/components/schemas/ValidationIssue",
                          },
                        },
                        summary: {
                          $ref: "#/components/schemas/ValidationSummary",
                        },
                      },
                    },
                    storeResult: {
                      type: "object",
                      properties: {
                        success: {
                          type: "boolean",
                          example: true,
                        },
                        total: {
                          type: "integer",
                          example: 2,
                        },
                        results: {
                          type: "array",
                          items: {
                            $ref: "#/components/schemas/StoreResult",
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          400: {
            description: "CSV is missing",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "CSV is required",
                    },
                  },
                },
              },
            },
          },
          401: {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    message: {
                      type: "string",
                      example: "No token",
                    },
                  },
                },
              },
            },
          },
          403: {
            description: "Token is valid but user is not an admin",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    message: {
                      type: "string",
                      example: "Not an admin",
                    },
                  },
                },
              },
            },
          },
          422: {
            description: "n8n validation found CSV issues",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: false,
                    },
                    message: {
                      type: "string",
                      example: "CSV validation failed",
                    },
                    issues: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/ValidationIssue",
                      },
                    },
                    summary: {
                      $ref: "#/components/schemas/ValidationSummary",
                    },
                  },
                },
              },
            },
          },
          500: {
            description: "Server or n8n integration error",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "n8n validation timed out",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/documents/store": {
      post: {
        tags: ["Documents"],
        summary: "Generate PDFs from a CSV and register their hashes on-chain",
        description:
          "Requires a valid admin JWT. The uploaded CSV is parsed into student records, each record is rendered to a PDF, uploaded to Azure Blob Storage, hashed with SHA-256, and registered in the DocumentRegistry smart contract if the hash does not already exist.",
        security: [
          {
            bearerAuth: [],
          },
        ],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["csv"],
                properties: {
                  csv: {
                    type: "string",
                    format: "binary",
                    description:
                      "CSV file with headers such as cid, name, math, english, science, and grade.",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "CSV processed",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: true,
                    },
                    total: {
                      type: "integer",
                      example: 2,
                    },
                    results: {
                      type: "array",
                      items: {
                        $ref: "#/components/schemas/StoreResult",
                      },
                    },
                  },
                },
              },
            },
          },
          400: {
            description: "CSV is missing",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "CSV is required",
                    },
                  },
                },
              },
            },
          },
          401: {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    message: {
                      type: "string",
                      example: "No token",
                    },
                  },
                },
              },
            },
          },
          403: {
            description: "Token is valid but user is not an admin",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    message: {
                      type: "string",
                      example: "Not an admin",
                    },
                  },
                },
              },
            },
          },
          500: {
            description: "Server error",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "Unexpected failure message",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/documents/verify": {
      post: {
        tags: ["Documents"],
        summary: "Verify whether a PDF exists on-chain",
        description:
          "Hashes the uploaded PDF with SHA-256 and checks whether the hash exists in the DocumentRegistry smart contract.",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["pdf"],
                properties: {
                  pdf: {
                    type: "string",
                    format: "binary",
                    description: "PDF file to verify.",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Verification result",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/VerifyResponse",
                },
                examples: {
                  authentic: {
                    value: {
                      verified: true,
                      message: "Document is authentic and has not been tampered with",
                      submitter: "0x742d35Cc6634C0532925a3b844Bc454e4438f44e",
                      registeredOn: "2026-05-16T08:00:00.000Z",
                    },
                  },
                  notFound: {
                    value: {
                      verified: false,
                      message:
                        "Document not found on blockchain - it may have been tampered with",
                    },
                  },
                },
              },
            },
          },
          400: {
            description: "PDF is missing",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "PDF file is required",
                    },
                  },
                },
              },
            },
          },
          500: {
            description: "Server error",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "Unexpected failure message",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/documents/download": {
      post: {
        tags: ["Documents"],
        summary: "Download the first stored PDF matching a CID",
        description:
          "Looks up Azure blobs using the CID as a prefix and streams the first matching PDF as an attachment.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["cid"],
                properties: {
                  cid: {
                    type: "string",
                    example: "CID001",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "PDF file stream",
            content: {
              "application/pdf": {
                schema: {
                  type: "string",
                  format: "binary",
                },
              },
            },
          },
          400: {
            description: "CID is missing",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "CID is required",
                    },
                  },
                },
              },
            },
          },
          404: {
            description: "No PDF found for the CID",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "PDF not found for this CID",
                    },
                  },
                },
              },
            },
          },
          500: {
            description: "Server error",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    error: {
                      type: "string",
                      example: "Unexpected failure message",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
