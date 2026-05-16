const DEFAULT_TIMEOUT_MS = 30000;

function parseBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }

  return Boolean(value);
}

function unwrapN8nPayload(payload) {
  if (Array.isArray(payload)) {
    return payload[0]?.json || payload[0] || {};
  }

  return payload || {};
}

function normalizeIssues(issues) {
  if (!Array.isArray(issues)) {
    return [];
  }

  return issues.map((issue) => ({
    row: issue.row,
    cid: issue.cid,
    field: issue.field,
    type: issue.type || "validation_issue",
    message: issue.message || "Validation issue found",
    severity: issue.severity || "error",
  }));
}

function normalizeValidationResult(payload, totalRows) {
  const data = unwrapN8nPayload(payload);
  const issues = normalizeIssues(data.issues);
  const hasErrors = issues.some((issue) => issue.severity === "error");
  const valid = parseBoolean(data.valid) && !hasErrors;

  return {
    valid,
    issues,
    summary: {
      totalRows,
      errorCount:
        data.summary?.errorCount ?? issues.filter((issue) => issue.severity === "error").length,
      warningCount:
        data.summary?.warningCount ??
        issues.filter((issue) => issue.severity === "warning").length,
    },
    raw: data,
  };
}

export async function validateStudentsWithN8n({ students, uploadedBy }) {
  const webhookUrl = process.env.N8N_CSV_VALIDATION_WEBHOOK_URL;

  if (!webhookUrl) {
    throw new Error("N8N_CSV_VALIDATION_WEBHOOK_URL is required");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const headers = {
      "Content-Type": "application/json",
    };

    if (process.env.N8N_WEBHOOK_SECRET) {
      headers["x-api-key"] = process.env.N8N_WEBHOOK_SECRET;
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: "edu-chain-portal",
        uploadedBy,
        rows: students,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`n8n validation failed with ${response.status}: ${body}`);
    }

    const payload = await response.json();
    return normalizeValidationResult(payload, students.length);
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("n8n validation timed out");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
