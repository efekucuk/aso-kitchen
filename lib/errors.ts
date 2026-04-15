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
    "Whoa, slow down! Too many requests. Wait a sec and try again.",
  [ErrorCode.VALIDATION_ERROR]:
    "Hmm, something's off with the input. Double-check your settings.",
  [ErrorCode.MODEL_TIMEOUT]:
    "The AI took too long. Try again or use a smaller batch size.",
  [ErrorCode.MODEL_ERROR]:
    "The AI hit a snag. Give it another shot!",
  [ErrorCode.BG_REMOVAL_FAILED]:
    "Background removal didn't work. The original image was kept.",
  [ErrorCode.APP_NOT_FOUND]:
    "Couldn't find that app. Check the App Store URL and try again.",
  [ErrorCode.INTERNAL_ERROR]:
    "Oops, something went wrong. Please try again.",
  [ErrorCode.UNAUTHORIZED]:
    "You need to sign in first.",
  [ErrorCode.INSUFFICIENT_CREDITS]:
    "You're out of credits! Upgrade your plan or grab a top-up.",
  [ErrorCode.FORBIDDEN]:
    "You don't have permission for that.",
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
