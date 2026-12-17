function sortOptions<Key extends string>(keys: readonly (readonly [Key, string])[]) {
  return keys.flatMap(([key, label]) => [
    { value: `${key}Asc` as const, label: `${label} ↑` },
    { value: `${key}Desc` as const, label: `${label} ↓` },
  ])
}

export const inboxSortOptions = sortOptions([
  ['queuedAt', 'Vào hàng chờ'], ['caseCode', 'Mã hồ sơ'],
  ['reportCode', 'Mã phản ánh'], ['reportCount', 'Số phản ánh'],
] as const)
export const caseSortOptions = sortOptions([
  ['createdAt', 'Ngày tạo'], ['caseCode', 'Mã hồ sơ'], ['reportCount', 'Số phản ánh'],
] as const)
export const reportSortOptions = sortOptions([
  ['receivedAt', 'Ngày nhận'], ['reportCode', 'Mã phản ánh'],
] as const)
