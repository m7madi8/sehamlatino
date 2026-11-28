export type PasswordValidation = {
  valid: boolean
  message?: string
}

export function validatePassword(password: string): PasswordValidation {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, message: 'Password must be at least 10 characters.' }
  }
  if (password.length > 128) {
    return { valid: false, message: 'Password is too long.' }
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, message: 'Password must include letters and numbers.' }
  }
  return { valid: true }
}