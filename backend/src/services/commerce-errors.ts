export class CommerceError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number = 400,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
  }
}