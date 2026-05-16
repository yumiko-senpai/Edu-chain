# n8n CSV Validation Workflow

This document explains how the Edu-chain backend validates a CSV through n8n before storing generated student PDFs on the blockchain.

## Backend Flow

The portal should call this endpoint:

```text
POST /api/documents/validate-csv
```

Request format:

```text
Content-Type: multipart/form-data
Authorization: Bearer <admin-jwt>
csv: <uploaded csv file>
```

Flow inside the backend:

1. `src/routes/document.js` receives the uploaded CSV.
2. `requireAdmin` checks the JWT before any validation or storage work runs.
3. `validateCSV` in `src/controllers/document.js` parses the CSV using `parseCSV`.
4. `validateStudentsWithN8n` sends the parsed rows to the n8n webhook.
5. If n8n returns `valid: false`, the API stops and returns `422`.
6. If n8n returns `valid: true`, `storeStudents` generates PDFs, uploads them to Azure Blob Storage, hashes each PDF, and stores the hash on-chain.

This means the portal only needs one endpoint for the safe path: validate first, store second.

## Importable Workflow

An importable n8n workflow template is included here:

```text
docs/n8n-csv-validation-workflow.json
```

After importing it into n8n:

1. Open `Check API Key` and replace `replace-with-your-N8N_WEBHOOK_SECRET` with the same value used in your backend `.env`.
2. Open `OpenAI Chat Model` and select your real OpenAI credential.
3. Activate the workflow.
4. Copy the production webhook URL from `Webhook - Validate CSV`.
5. Paste that URL into backend `.env` as `N8N_CSV_VALIDATION_WEBHOOK_URL`.

## Environment Variables

Add these to `.env`:

```env
N8N_CSV_VALIDATION_WEBHOOK_URL=https://your-n8n-domain/webhook/validate-csv
N8N_WEBHOOK_SECRET=replace-with-a-long-random-secret
```

`N8N_CSV_VALIDATION_WEBHOOK_URL` is the n8n production webhook URL.

`N8N_WEBHOOK_SECRET` is sent as the `x-api-key` header. n8n should check this value before running validation.

## Backend Files

### `src/controllers/document.js`

This file owns HTTP request and response handling.

The important function is:

```js
validateCSV(req, res)
```

Why it exists:

- Keeps the portal API simple.
- Prevents invalid CSV data from reaching the blockchain storage flow.
- Returns validation issues directly to the frontend when data is missing or inconsistent.

### `src/utils/validateWithN8n.js`

This file owns the n8n integration.

Why it exists:

- Keeps webhook details out of the controller.
- Sends a consistent request body to n8n.
- Adds a timeout so the API does not hang forever if n8n is down.
- Normalizes n8n output into this backend contract:

```json
{
  "valid": false,
  "issues": [],
  "summary": {
    "totalRows": 0,
    "errorCount": 0,
    "warningCount": 0
  }
}
```

### `src/utils/storeStudent.js`

This file owns PDF, Azure, blockchain, and download logic.

Why it exists:

- The `/store` API and `/validate-csv` API can reuse the same storage function.
- The controller stays small.
- Blockchain and Azure code are isolated in one place.

## n8n Workflow

Create this workflow:

```text
Webhook
  -> IF: Check x-api-key
  -> Code: Deterministic validation
  -> IF: deterministic error count is greater than 0
      -> Respond to Webhook with invalid response
  -> AI Agent: Inconsistency review
  -> Structured Output Parser
  -> Respond to Webhook
```

Official n8n docs:

- Webhook node: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- Respond to Webhook node: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/
- Code node: https://docs.n8n.io/code/code-node/
- Structured Output Parser: https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.outputparserstructured/

## Node 1: Webhook

Settings:

```text
HTTP Method: POST
Path: validate-csv
Respond: Using 'Respond to Webhook' Node
```

Expected request body from the backend:

```json
{
  "source": "edu-chain-portal",
  "uploadedBy": "admin@example.com",
  "rows": [
    {
      "cid": "CID001",
      "name": "Karma Dorji",
      "math": "80",
      "english": "75",
      "science": "90",
      "grade": "A"
    }
  ]
}
```

## Node 2: IF - Check API Key

Condition:

```text
{{ $json.headers["x-api-key"] }} equals your N8N_WEBHOOK_SECRET
```

If false, return this from a Respond to Webhook node:

```json
{
  "valid": false,
  "issues": [
    {
      "type": "unauthorized",
      "message": "Invalid webhook API key",
      "severity": "error"
    }
  ],
  "summary": {
    "totalRows": 0,
    "errorCount": 1,
    "warningCount": 0
  }
}
```

## Node 3: Code - Deterministic Validation

Use a Code node for checks that should not depend on AI.

Example Code node JavaScript:

```js
const rows = $json.body?.rows || $json.rows || [];
const issues = [];
const seenCids = new Set();
const requiredFields = ["cid", "name", "math", "english", "science", "grade"];
const markFields = ["math", "english", "science"];

rows.forEach((row, index) => {
  const rowNumber = index + 1;

  for (const field of requiredFields) {
    if (row[field] === undefined || row[field] === null || String(row[field]).trim() === "") {
      issues.push({
        row: rowNumber,
        cid: row.cid,
        field,
        type: "missing_value",
        message: `${field} is required`,
        severity: "error",
      });
    }
  }

  if (row.cid) {
    const cid = String(row.cid).trim();
    if (seenCids.has(cid)) {
      issues.push({
        row: rowNumber,
        cid,
        field: "cid",
        type: "duplicate_cid",
        message: "CID appears more than once in the CSV",
        severity: "error",
      });
    }
    seenCids.add(cid);
  }

  for (const field of markFields) {
    if (row[field] === undefined || row[field] === null || String(row[field]).trim() === "") {
      continue;
    }

    const value = Number(row[field]);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      issues.push({
        row: rowNumber,
        cid: row.cid,
        field,
        type: "invalid_mark",
        message: `${field} must be a number between 0 and 100`,
        severity: "error",
      });
    }
  }
});

return [
  {
    json: {
      rows,
      deterministicIssues: issues,
      canUseAI: issues.length === 0,
    },
  },
];
```

Why this node exists:

- Missing fields, invalid marks, and duplicate CIDs are strict rules.
- Strict rules should be checked with code because they must be predictable.
- The AI Agent should only inspect softer inconsistencies.

## Node 4: AI Agent - Inconsistency Review

Only run this when `canUseAI` is true. If the Code node already found hard errors, return those errors immediately because the CSV should not be stored.

Add an IF node before the AI Agent:

```text
{{ $json.deterministicIssues.length }} is greater than 0
```

If true, send this response:

```json
{
  "valid": false,
  "issues": "{{ $json.deterministicIssues }}",
  "summary": {
    "totalRows": "{{ $json.rows.length }}",
    "errorCount": "{{ $json.deterministicIssues.length }}",
    "warningCount": 0
  }
}
```

If false, continue to the AI Agent.

Prompt:

```text
You are validating student academic CSV records before blockchain certificate registration.

Detect inconsistent or suspicious records:
- grade inconsistent with subject marks
- placeholder names
- malformed CID values
- repeated fake-looking values
- results that look incomplete even if fields are technically present

Use this grade rule:
A = average mark >= 80
B = average mark >= 70 and < 80
C = average mark >= 60 and < 70
D = average mark >= 50 and < 60
F = average mark < 50

Return only JSON matching the required schema.
Rows:
{{ JSON.stringify($json.rows) }}
```

Why this node exists:

- AI is useful for judgement-based checks.
- It can flag suspicious data that simple rules may miss.
- It should not be the only validation layer.

## Node 5: Structured Output Parser

Use this JSON schema:

```json
{
  "type": "object",
  "properties": {
    "valid": {
      "type": "boolean"
    },
    "issues": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "row": { "type": "number" },
          "cid": { "type": "string" },
          "field": { "type": "string" },
          "type": { "type": "string" },
          "message": { "type": "string" },
          "severity": {
            "type": "string",
            "enum": ["error", "warning"]
          }
        },
        "required": ["type", "message", "severity"]
      }
    },
    "summary": {
      "type": "object",
      "properties": {
        "totalRows": { "type": "number" },
        "errorCount": { "type": "number" },
        "warningCount": { "type": "number" }
      },
      "required": ["totalRows", "errorCount", "warningCount"]
    }
  },
  "required": ["valid", "issues", "summary"]
}
```

Why this node exists:

- The backend expects JSON, not prose.
- Structured output prevents the AI from returning explanations that break the API.

## Node 6: Respond to Webhook

Return this final object:

```json
{
  "valid": "{{ $json.valid }}",
  "issues": "{{ $json.issues }}",
  "summary": "{{ $json.summary }}"
}
```

The backend treats any `severity: "error"` issue as invalid.

## Example Invalid Response

```json
{
  "valid": false,
  "issues": [
    {
      "row": 2,
      "cid": "CID002",
      "field": "math",
      "type": "missing_value",
      "message": "math is required",
      "severity": "error"
    }
  ],
  "summary": {
    "totalRows": 5,
    "errorCount": 1,
    "warningCount": 0
  }
}
```

## Example Valid Response

```json
{
  "valid": true,
  "issues": [],
  "summary": {
    "totalRows": 5,
    "errorCount": 0,
    "warningCount": 0
  }
}
```

## Testing

1. Start n8n.
2. Open the Webhook node and select the test URL.
3. Put the test URL in `.env` as `N8N_CSV_VALIDATION_WEBHOOK_URL`.
4. Start the backend.
5. Log in as admin and copy the JWT.
6. Upload a CSV to:

```text
POST /api/documents/validate-csv
```

7. If the response is `422`, fix the CSV issues.
8. If the response is `200`, the backend validated the CSV and stored the generated PDF hashes on-chain.

## Why Backend Stores Internally Instead of Calling `/store`

The `/validate-csv` endpoint does not make an HTTP request to its own `/store` endpoint. It calls the shared `storeStudents` helper directly.

This is intentional:

- Avoids an extra HTTP call.
- Avoids re-uploading the CSV to the same server.
- Keeps auth simpler.
- Makes both `/store` and `/validate-csv` reuse the same blockchain storage code.

From the portal's point of view, the result is the same: valid CSV rows are stored on-chain after validation passes.
