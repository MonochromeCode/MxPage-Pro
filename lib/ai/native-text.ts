import type { TextProtocol } from "./text-protocol";
import { parseBase64DataUrl } from "@/lib/utils/image-data-url";

type NativeTextInput = {
  model: string;
  system: string;
  text: string;
  images?: string[];
  maxOutputTokens?: number;
  schema?: unknown;
};

export function nativeHeaders(protocol: TextProtocol, apiKey: string): Record<string, string> {
  return protocol === "anthropic_messages" ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
    : protocol === "gemini_native" ? { "x-goog-api-key": apiKey } : {};
}
export function textHeaders(baseUrl: string, protocol: TextProtocol, apiKey: string): Record<string, string> {
  const host = new URL(baseUrl).hostname;
  const nativeOrigin = host === "api.anthropic.com" || host === "generativelanguage.googleapis.com";
  return { ...(nativeOrigin ? {} : { Authorization: `Bearer ${apiKey}` }), ...nativeHeaders(protocol, apiKey) };
}
function imagePart(url: string, protocol: TextProtocol) {
  const data = parseBase64DataUrl(url);
  if (protocol === "anthropic_messages") return { type: "image", source: data ? { type: "base64", media_type: data.mimeType, data: data.data } : { type: "url", url } };
  return data ? { inlineData: data } : { fileData: { mimeType: "image/png", fileUri: url } };
}
// Shared native text and vision protocol helpers.
// Translate one request/response only; this layer never negotiates or retries.
export function nativeRequest(protocol: TextProtocol, input: NativeTextInput) {
  const images = (input.images ?? []).map(url => imagePart(url, protocol));
  if (protocol === "anthropic_messages") {
    const content = input.text ? [{ type: "text", text: input.text }, ...images] : images;
    return {
      model: input.model,
      ...(input.system ? { system: input.system } : {}),
      max_tokens: input.maxOutputTokens ?? 4096,
      stream: false,
      messages: [{ role: "user", content }],
      ...(input.schema ? { output_config: { format: { type: "json_schema", schema: input.schema } } } : {}),
    };
  }
  const parts = input.text ? [{ text: input.text }, ...images] : images;
  return {
    ...(input.system ? { systemInstruction: { parts: [{ text: input.system }] } } : {}),
    contents: [{ role: "user", parts }],
    generationConfig: {
      ...(input.maxOutputTokens ? { maxOutputTokens: input.maxOutputTokens } : {}),
      ...(input.schema ? { responseMimeType: "application/json", responseJsonSchema: input.schema } : {}),
    },
  };
}

export function nativeCompletion(payload: any, protocol: TextProtocol) {
  if (payload.error) throw new Error(payload.error.message || "Native provider error");
  if (protocol === "anthropic_messages") {
    if (!["end_turn", "stop_sequence", "tool_use"].includes(payload.stop_reason)) throw new Error("Provider returned incomplete Messages output.");
    return {
      text: (payload.content || []).filter((part: any) => part.type === "text").map((part: any) => part.text).join(""),
      model: payload.model,
      usage: { ...payload.usage, prompt_tokens: payload.usage?.input_tokens, completion_tokens: payload.usage?.output_tokens },
    };
  }
  const candidate = payload.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw new Error("Provider returned incomplete or blocked Gemini output.");
  return {
    text: (candidate.content?.parts || []).filter((part: any) => part.text && !part.thought).map((part: any) => part.text).join(""),
    model: payload.modelVersion,
    usage: {
      prompt_tokens: payload.usageMetadata?.promptTokenCount,
      completion_tokens: payload.usageMetadata?.candidatesTokenCount,
      total_tokens: payload.usageMetadata?.totalTokenCount,
    },
  };
}
