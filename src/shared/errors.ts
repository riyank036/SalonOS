export type ErrorCode = "unauthenticated" | "forbidden" | "not_found" | "validation_error" | "configuration_error" | "internal_error";

export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly status: number) {
    super(message);
    this.name = "AppError";
  }
}

export function safeErrorMessage(error: unknown) {
  if (error instanceof AppError) return error.message;
  return "We could not complete that request. Please try again.";
}
