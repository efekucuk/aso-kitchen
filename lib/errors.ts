import { NextResponse } from "next/server";

export enum ErrorCode {
  RATE_LIMITED = "RATE_LIMITED",
  VALIDATION_ERROR = "VALIDATION_ERROR",
  MODEL_TIMEOUT = "MODEL_TIMEOUT",
  MODEL_ERROR = "MODEL_ERROR",
  BG_REMOVAL_FAILED = "BG_REMOVAL_FAILED",
  APP_NOT_FOUND = "APP_NOT_FOUND",
  INTERNAL_ERROR = "INTERNAL_ERROR",
  UNAUTHORIZED = "UNAUTHORIZED",
  INSUFFICIENT_CREDITS = "INSUFFICIENT_CREDITS",
  FORBIDDEN = "FORBIDDEN",
}

export function apiError(
  code: ErrorCode,
  message: string,
  status: number = 500
) {
  return NextResponse.json({ error: message, code }, { status });
}

/** Client-side friendly messages for each error code. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ErrorCode.RATE_LIMITED]:
    "Too many requests — please wait a moment and try again.",
  [ErrorCode.VALIDATION_ERROR]:
    "Invalid input — please check your settings.",
  [ErrorCode.MODEL_TIMEOUT]:
    "The AI model timed out — try again or reduce batch size.",
  [ErrorCode.MODEL_ERROR]:
    "The AI model encountered an error — please try again.",
  [ErrorCode.BG_REMOVAL_FAILED]:
    "Background removal failed — the original image was kept.",
  [ErrorCode.APP_NOT_FOUND]:
    "App not found — check the App Store URL and try again.",
  [ErrorCode.INTERNAL_ERROR]:
    "Something went wrong — please try again.",
  [ErrorCode.UNAUTHORIZED]:
    "You must be signed in to perform this action.",
  [ErrorCode.INSUFFICIENT_CREDITS]:
    "Not enough credits — upgrade your plan or purchase a top-up.",
  [ErrorCode.FORBIDDEN]:
    "You don't have permission to perform this action.",
};

/** Parse an API error response and return a user-friendly message. */
export function getFriendlyError(errorResponse: {
  error?: string;
  code?: string;
}): string {
  if (
    errorResponse.code &&
    errorResponse.code in ERROR_MESSAGES
  ) {
    return ERROR_MESSAGES[errorResponse.code as ErrorCode];
  }
  return errorResponse.error || ERROR_MESSAGES[ErrorCode.INTERNAL_ERROR];
}
