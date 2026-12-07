import { NextResponse } from "next/server";
import { generateCode } from "@/lib/generate";
import {
  OptionValidationError,
  findTargetLanguageById,
  validateRendererOptions,
} from "@/lib/options";
import {
  RemoteError,
  fetchJsonFromUrl,
  validateRemoteHeaders,
} from "@/lib/remote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_REQUEST_BODY_BYTES = 300_000;
const MAX_JSON_INPUT_LENGTH = 262_144;
const TYPE_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const DEFAULT_TYPE_NAME = "Root";

function errorJson(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

async function readBoundedJsonBody(
  request: Request
): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new RemoteError("Content-Type must be application/json.", 415);
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const len = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(len) && len > MAX_REQUEST_BODY_BYTES) {
      throw new RemoteError("Request payload too large.", 413);
    }
  }

  if (!request.body) {
    throw new RemoteError("Invalid request body.", 400);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_REQUEST_BODY_BYTES) {
          await reader.cancel().catch(() => {});
          throw new RemoteError("Request payload too large.", 413);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const rawText = Buffer.concat(chunks).toString("utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new RemoteError("Invalid request body.", 400);
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RemoteError("Invalid request body.", 400);
  }

  return parsed as Record<string, unknown>;
}

export async function POST(request: Request) {
  try {
    // Step 1: Content-Type & stream byte cap
    const body = await readBoundedJsonBody(request);

    // Step 2: Validate mode
    if (body.mode !== "json" && body.mode !== "url") {
      return errorJson("Invalid mode. Expected 'json' or 'url'.", 400);
    }

    // Step 3: Validate lang
    if (typeof body.lang !== "string") {
      return errorJson("Unsupported language.", 400);
    }
    const targetLanguage = findTargetLanguageById(body.lang);
    if (!targetLanguage) {
      return errorJson("Unsupported language.", 400);
    }

    // Step 4: Validate & normalize typeName
    let typeName = DEFAULT_TYPE_NAME;
    if (body.typeName !== undefined && body.typeName !== "") {
      if (
        typeof body.typeName !== "string" ||
        !TYPE_NAME_REGEX.test(body.typeName)
      ) {
        return errorJson("Invalid type name.", 400);
      }
      typeName = body.typeName;
    }

    // Step 5: Validate & sanitize renderer options BEFORE outbound fetch
    const validatedOptions = validateRendererOptions(
      targetLanguage,
      body.options
    );

    // Step 6: Validate input by mode
    let jsonText: string;
    if (body.mode === "json") {
      if (typeof body.json !== "string" || body.json.trim().length === 0) {
        return errorJson("JSON input is required.", 400);
      }
      if (
        body.json.length > MAX_JSON_INPUT_LENGTH ||
        Buffer.byteLength(body.json, "utf8") > MAX_JSON_INPUT_LENGTH
      ) {
        return errorJson("JSON exceeds the 256 KB limit.", 413);
      }
      try {
        JSON.parse(body.json);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Syntax error";
        return errorJson(`Invalid JSON: ${msg}`, 422);
      }
      jsonText = body.json;
    } else {
      if (typeof body.url !== "string" || body.url.trim().length === 0) {
        return errorJson("URL is required.", 400);
      }
      const customHeaders = validateRemoteHeaders(body.headers);
      jsonText = await fetchJsonFromUrl(body.url.trim(), { customHeaders });
    }

    // Step 7: Generate code via quicktype-core
    let code: string;
    try {
      code = await generateCode({
        targetLanguage,
        typeName,
        jsonText,
        options: validatedOptions,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      return errorJson(`Generation failed: ${msg}`, 422);
    }

    return NextResponse.json(
      {
        code,
        extension: targetLanguage.extension,
        ...(body.mode === "url" ? { sourceJson: jsonText } : {}),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    if (err instanceof RemoteError || err instanceof OptionValidationError) {
      return errorJson(err.message, err.status);
    }
    const name = err instanceof Error ? err.name : "UnknownError";
    console.error(`[yoapi] unexpected error: ${name}`);
    return errorJson("Internal server error.", 500);
  }
}
