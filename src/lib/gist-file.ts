export function isGistFilename(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 100 &&
    /\.(?:json|txt)$/i.test(value) &&
    !/[/\\\u0000-\u001f?#]/.test(value)
  )
}
