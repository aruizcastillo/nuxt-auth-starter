// Shows error messages for a field only after the form has been submitted
export function shouldShowFieldError(submitCount: number, error?: string): error is string {
  return submitCount > 0 && Boolean(error)
}
