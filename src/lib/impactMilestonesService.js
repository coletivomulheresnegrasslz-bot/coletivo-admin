import { supabase } from './supabase'

const TABLE = 'impact_milestones'

export const DEFAULT_MILESTONE_PERIOD = '2025/26'
export const ALLOWED_MILESTONE_ICONS = [
    'smartphone',
    'globe',
    'file-text',
    'book-open',
    'award',
    'sparkles',
]

async function requireAuthenticatedUser() {
    const { data, error } = await supabase.auth.getUser()

    if (error) throw error

    if (!data?.user?.id) {
        throw new Error(
            'Sessão administrativa expirada ou não autenticada. Faça login novamente.'
        )
    }

    return data.user
}

function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) {
        throw new Error('Identificador do marco institucional inválido.')
    }

    return id.trim()
}

function normalizeRequiredText(value, message) {
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(message)
    }

    return value.trim()
}

function normalizeOptionalText(value, message) {
    if (value === undefined || value === null) return null

    if (typeof value !== 'string') {
        throw new Error(message)
    }

    const trimmed = value.trim()
    return trimmed ? trimmed : null
}

function normalizeIconKey(value) {
    const normalized =
        typeof value === 'string' ? value.trim().toLowerCase() : ''

    if (!ALLOWED_MILESTONE_ICONS.includes(normalized)) {
        throw new Error(
            `Ícone inválido. Valores permitidos: ${ALLOWED_MILESTONE_ICONS.join(', ')}.`
        )
    }

    return normalized
}

function normalizeActionUrl(value) {
    if (value === undefined || value === null) return null

    if (typeof value !== 'string') {
        throw new Error(
            'Informe uma URL válida começando com http:// ou https://.'
        )
    }

    const trimmed = value.trim()
    if (!trimmed) return null

    if (/\s/.test(trimmed)) {
        throw new Error(
            'Informe uma URL válida começando com http:// ou https://.'
        )
    }

    let parsedUrl
    try {
        parsedUrl = new URL(trimmed)
    } catch {
        throw new Error(
            'Informe uma URL válida começando com http:// ou https://.'
        )
    }

    if (
        (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') ||
        !parsedUrl.hostname
    ) {
        throw new Error(
            'Informe uma URL válida começando com http:// ou https://.'
        )
    }

    return trimmed
}

function normalizeDownloadPath(value) {
    if (value === undefined || value === null) return null

    if (typeof value !== 'string') {
        throw new Error(
            'A referência do arquivo de download deve ser um texto válido.'
        )
    }

    const trimmed = value.trim()
    if (!trimmed) return null

    if (/^(javascript|data|vbscript):/i.test(trimmed)) {
        throw new Error('Referência de arquivo para download inválida.')
    }

    for (let i = 0; i < trimmed.length; i += 1) {
        const code = trimmed.charCodeAt(i)
        if (code < 32 || code === 127) {
            throw new Error('Referência de arquivo para download inválida.')
        }
    }

    return trimmed
}

function normalizePeriod(value, fallback = DEFAULT_MILESTONE_PERIOD) {
    if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim())
    ) {
        if (fallback !== null) return fallback
        throw new Error('Informe o período de referência do marco.')
    }

    if (typeof value !== 'string') {
        throw new Error('Informe um período de referência válido.')
    }

    return value.trim()
}

function normalizeDisplayOrder(value, fallback = 0) {
    if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim())
    ) {
        if (fallback !== null) return fallback
        throw new Error('Informe uma ordem de exibição válida.')
    }

    if (typeof value === 'boolean') {
        throw new Error(
            'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
        )
    }

    const parsed = Number(value)

    if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(
            'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
        )
    }

    return parsed
}

function normalizeIsActive(value, fallback = true) {
    if (value === undefined) return fallback

    if (typeof value !== 'boolean') {
        throw new Error('A situação do marco deve ser booleana.')
    }

    return value
}

export async function getImpactMilestones({ includeInactive = true } = {}) {
    let query = supabase
        .from(TABLE)
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true })

    if (!includeInactive) {
        query = query.eq('is_active', true)
    }

    const { data, error } = await query

    if (error) throw error

    return data || []
}

export async function createImpactMilestone(data) {
    const tag = normalizeRequiredText(
        data?.tag,
        'Informe a categoria/tag do marco.'
    )
    const title = normalizeRequiredText(
        data?.title,
        'Informe o título do marco.'
    )
    const iconKey = normalizeIconKey(data?.icon_key)
    const actionUrl = normalizeActionUrl(data?.action_url)
    const actionLabel = normalizeOptionalText(
        data?.action_label,
        'O rótulo do botão de ação deve ser um texto válido.'
    )
    const downloadPath = normalizeDownloadPath(data?.download_path)
    const period = normalizePeriod(data?.period, DEFAULT_MILESTONE_PERIOD)
    const displayOrder = normalizeDisplayOrder(data?.display_order, 0)
    const isActive = normalizeIsActive(data?.is_active, true)

    const user = await requireAuthenticatedUser()

    const { data: created, error } = await supabase
        .from(TABLE)
        .insert({
            tag,
            title,
            icon_key: iconKey,
            action_url: actionUrl,
            action_label: actionLabel,
            download_path: downloadPath,
            period,
            display_order: displayOrder,
            is_active: isActive,
            created_by: user.id,
        })
        .select()
        .single()

    if (error) throw error

    return created
}

export async function updateImpactMilestone(id, data) {
    const milestoneId = validateId(id)
    const tag = normalizeRequiredText(
        data?.tag,
        'Informe a categoria/tag do marco.'
    )
    const title = normalizeRequiredText(
        data?.title,
        'Informe o título do marco.'
    )
    const iconKey = normalizeIconKey(data?.icon_key)

    const updates = {
        tag,
        title,
        icon_key: iconKey,
    }

    if (data?.action_url !== undefined) {
        updates.action_url = normalizeActionUrl(data.action_url)
    }

    if (data?.action_label !== undefined) {
        updates.action_label = normalizeOptionalText(
            data.action_label,
            'O rótulo do botão de ação deve ser um texto válido.'
        )
    }

    if (data?.download_path !== undefined) {
        updates.download_path = normalizeDownloadPath(data.download_path)
    }

    if (data?.period !== undefined) {
        updates.period = normalizePeriod(data.period, null)
    }

    if (data?.display_order !== undefined) {
        updates.display_order = normalizeDisplayOrder(data.display_order, null)
    }

    if (data?.is_active !== undefined) {
        updates.is_active = normalizeIsActive(data.is_active)
    }

    await requireAuthenticatedUser()

    const { data: updated, error } = await supabase
        .from(TABLE)
        .update(updates)
        .eq('id', milestoneId)
        .select()
        .single()

    if (error) throw error

    return updated
}

export async function updateImpactMilestoneActive(id, isActive) {
    const milestoneId = validateId(id)

    if (typeof isActive !== 'boolean') {
        throw new Error('A situação do marco deve ser booleana.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_active: isActive })
        .eq('id', milestoneId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updateImpactMilestonesOrder(updates, displayOrder) {
    if (Array.isArray(updates)) {
        if (!updates.length) return []

        const normalizedItems = updates.map((entry) => ({
            id: validateId(entry?.id),
            display_order: normalizeDisplayOrder(entry?.display_order, null),
        }))

        await requireAuthenticatedUser()

        const updatedRecords = []

        for (const item of normalizedItems) {
            const { data, error } = await supabase
                .from(TABLE)
                .update({ display_order: item.display_order })
                .eq('id', item.id)
                .select()
                .single()

            if (error) throw error

            updatedRecords.push(data)
        }

        return updatedRecords
    }

    const milestoneId = validateId(updates)
    const orderValue = normalizeDisplayOrder(displayOrder, null)

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', milestoneId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function deleteImpactMilestone(id) {
    const milestoneId = validateId(id)

    await requireAuthenticatedUser()

    const { data: deletedRows, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', milestoneId)
        .select('id')

    if (error) throw error

    if (!deletedRows?.length) {
        throw new Error(
            'Não foi possível confirmar a exclusão do marco no banco de dados.'
        )
    }

    return {
        deletedId: milestoneId,
    }
}
