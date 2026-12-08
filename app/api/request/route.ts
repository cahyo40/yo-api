import { NextResponse } from "next/server";
import type { TargetLanguage } from "quicktype-core";
import { generateCode } from "@/lib/generate";
import {
  OptionValidationError,
  findTargetLanguageById,
  validateRendererOptions,
} from "@/lib/options";
import {
  RemoteError,
  executeRemoteRequest,
  validateHttpMethod,
  validateRemoteHeaders,
} from "@/lib/remote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_PROXY_PAYLOAD_BYTES = 1_572_864;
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
    if (Number.isFinite(len) && len > MAX_PROXY_PAYLOAD_BYTES) {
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
        if (totalBytes > MAX_PROXY_PAYLOAD_BYTES) {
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
    const payload = await readBoundedJsonBody(request);

    // Step 2: Validate method, URL, headers, and optional request body
    const method = validateHttpMethod(payload.method);

    if (typeof payload.url !== "string" || payload.url.trim().length === 0) {
      return errorJson("URL is required.", 400);
    }

    const customHeaders = validateRemoteHeaders(payload.headers);

    if (payload.body !== undefined && typeof payload.body !== "string") {
      return errorJson("Invalid request body.", 400);
    }

    // Step 3: Optionally validate lang, typeName, and options BEFORE outbound request
    let targetLanguage: TargetLanguage | undefined;
    let typeName = DEFAULT_TYPE_NAME;
    let validatedOptions: Record<string, boolean | string> = {};

    if (payload.lang !== undefined && payload.lang !== "") {
      if (typeof payload.lang !== "string") {
        return errorJson("Unsupported language.", 400);
      }
      targetLanguage = findTargetLanguageById(payload.lang);
      if (!targetLanguage) {
        return errorJson("Unsupported language.", 400);
      }

      if (payload.typeName !== undefined && payload.typeName !== "") {
        if (
          typeof payload.typeName !== "string" ||
          !TYPE_NAME_REGEX.test(payload.typeName)
        ) {
          return errorJson("Invalid type name.", 400);
        }
        typeName = payload.typeName;
      }

      validatedOptions = validateRendererOptions(
        targetLanguage,
        payload.options
      );
    }

    // Step 4: Execute pinned SSRF-hardened outbound request
    const result = await executeRemoteRequest(
      {
        method,
        url: payload.url.trim(),
        body: payload.body,
      },
      { customHeaders }
    );

    // Step 5: Generate code if targetLanguage was requested and response is JSON
    if (targetLanguage && result.isJson) {
      try {
        const code = await generateCode({
          targetLanguage,
          typeName,
          jsonText: result.bodyText,
          options: validatedOptions,
        });
        result.code = code;
        result.extension = targetLanguage.extension;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        result.generationError = `Generation failed: ${msg}`;
      }
    }

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof RemoteError || err instanceof OptionValidationError) {
      return errorJson(err.message, err.status);
    }
    const name = err instanceof Error ? err.name : "UnknownError";
    console.error(`[yoapi] unexpected error: ${name}`);
    return errorJson("Internal server error.", 500);
  }
}
