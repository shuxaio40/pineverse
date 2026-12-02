import type { PrismaClient } from '@prisma/client'

export async function importDrafts(db: PrismaClient, input: unknown) {
  if (!Array.isArray(input) || input.length > 1000) throw new Error('需要包含最多 1000 个角色的 JSON 数组')
  const keys = new Set<string>()
  const drafts = input.map((row, index) => {
    if (!row || typeof row !== 'object' || Object.keys(row).some(key => !['key', 'name', 'summary', 'biography'].includes(key))) {
      throw new Error(`第 ${index + 1} 条包含无效字段`)
    }
    const { key, name, summary = '', biography = '' } = row
    if (typeof key !== 'string' || !/^[\w-]{1,80}$/.test(key) || keys.has(key) ||
        typeof name !== 'string' || !name.trim() || name.length > 120 ||
        typeof summary !== 'string' || summary.length > 500 || typeof biography !== 'string' || biography.length > 20000) {
      throw new Error(`第 ${index + 1} 条的编号或内容无效`)
    }
    keys.add(key)
    return { importKey: key, name: name.trim(), summary, biography, publishedAt: null }
  })
  return db.$transaction(async tx => {
    let count = 0
    for (const draft of drafts) {
      const existing = await tx.character.findUnique({ where: { importKey: draft.importKey } })
      if (!existing) { await tx.character.create({ data: draft }); count++ }
    }
    return count
  })
}
