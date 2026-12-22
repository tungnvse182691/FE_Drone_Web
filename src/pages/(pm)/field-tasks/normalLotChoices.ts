export type NormalLotOption = {
  roadPart: string; roadPartLabel: string; methodCode: string; methodLabel: string
  checklistVersion: string; defectTypeCode: string; version: string; effectiveFrom: string; effectiveTo: string
}

export function normalLotChoices(rows: NormalLotOption[]) {
  if (!Array.isArray(rows)) throw new Error('Danh mục phương án sửa chữa không đúng định dạng.')
  const groups = new Map<string, NormalLotOption[]>()
  for (const row of rows) {
    if (!row || [row.roadPart, row.roadPartLabel, row.methodCode, row.methodLabel, row.checklistVersion,
      row.defectTypeCode, row.version, row.effectiveFrom, row.effectiveTo].some(v => typeof v !== 'string' || !v.trim()))
      throw new Error('Danh mục phương án sửa chữa thiếu thông tin.')
    // The plan carries only these three codes. The server matches each defect separately.
    const key = JSON.stringify([row.roadPart, row.methodCode, row.checklistVersion, row.roadPartLabel, row.methodLabel])
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return Array.from(groups, ([key, group]) => {
    const option = group[0]
    const revisions = group.map(o => JSON.stringify([o.defectTypeCode, o.version, o.effectiveFrom, o.effectiveTo])).sort()
    return {
      value: JSON.stringify([key, revisions]),
      label: [option.roadPartLabel, option.methodLabel, option.checklistVersion].join(' · '),
      option, types: [...new Set(group.map(o => o.defectTypeCode))],
    }
  })
}
