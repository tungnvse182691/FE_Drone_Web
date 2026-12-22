const repairScopeFields = ['fromMeters', 'toMeters', 'offsetFromMeters', 'offsetToMeters'] as const
/** decimal(18,3): validate without altering user input or a persisted command. */
export function repairScopeDecimalError(scope: Record<typeof repairScopeFields[number], number | string>): string {
  for (const field of repairScopeFields) {
    const text = String(scope[field]).trim()
    const value = Number(text)
    const match = /^[+-]?(\d+)(?:\.(\d*))?$/.exec(text)
    if (!match || !Number.isFinite(value) || Math.abs(value) >= 1e15 || (match[2] ?? '').replace(/0+$/, '').length > 3) {
      return 'Lý trình và độ lệch ngang phải là số có tối đa 3 chữ số thập phân và dưới 15 chữ số phần nguyên.'
    }
  }
  return ''
}
