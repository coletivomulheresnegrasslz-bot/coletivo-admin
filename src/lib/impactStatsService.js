import { supabase } from './supabase'

const TABLE = 'impact_stats'

export const DEFAULT_IMPACT_PERIOD = '2025/26'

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
        throw new Error('Identificador do indicador de impacto inválido.')
    }

    return id.trim()
}

function normalizeRequiredText(value, message) {
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(message)
    }

    return value.trim()
}

function normalizeOptionalAffix(value, message) {
    if (value === undefined || value === null) return ''

    if (typeof value !== 'string') {
        throw new Error(message)
    }

    return value.trim()
}

function normalizePeriod(value, fallback = DEFAULT_IMPACT_PERIOD) {
    if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim())
    ) {
        if (fallback !== null) return fallback
        throw new Error('Informe o período de referência do indicador.')
    }

    if (typeof value !== 'string') {
        throw new Error('Informe um período de referência válido.')
    }

    return value.trim()
}

function normalizeNonNegativeInteger(value, fallback, message) {
    if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim())
    ) {
        if (fallback !== null) return fallback
        throw new Error(message)
    }

    if (typeof value === 'boolean') {
        throw new Error(message)
    }

    const parsed = Number(value)

    if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(message)
    }

    return parsed
}

function normalizeBoolean(value, fallback, message) {
    if (value === undefined) return fallback

    if (typeof value !== 'boolean') {
        throw new Error(message)
    }

    return value
}

export async function getImpactStats({ includeInactive = true } = {}) {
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

export async function createImpactStat(data) {
    const axis = normalizeRequiredText(
        data?.axis,
        'Informe o eixo temático do indicador.'
    )
    const label = normalizeRequiredText(
        data?.label,
        'Informe a descrição do indicador.'
    )
    const value = normalizeNonNegativeInteger(
        data?.value,
        null,
        'O valor do indicador deve ser um número inteiro maior ou igual a zero.'
    )
    const prefix = normalizeOptionalAffix(
        data?.prefix,
        'O prefixo do indicador deve ser um texto válido.'
    )
    const suffix = normalizeOptionalAffix(
        data?.suffix,
        'O sufixo do indicador deve ser um texto válido.'
    )
    const period = normalizePeriod(data?.period, DEFAULT_IMPACT_PERIOD)
    const isFeatured = normalizeBoolean(
        data?.is_featured,
        false,
        'O destaque do indicador deve ser booleano.'
    )
    const displayOrder = normalizeNonNegativeInteger(
        data?.display_order,
        0,
        'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
    )
    const isActive = normalizeBoolean(
        data?.is_active,
        true,
        'A situação do indicador deve ser booleana.'
    )

    const user = await requireAuthenticatedUser()

    const { data: created, error } = await supabase
        .from(TABLE)
        .insert({
            axis,
            value,
            prefix,
            suffix,
            label,
            period,
            is_featured: isFeatured,
            display_order: displayOrder,
            is_active: isActive,
            created_by: user.id,
        })
        .select()
        .single()

    if (error) throw error

    return created
}

export async function updateImpactStat(id, data) {
    const statId = validateId(id)
    const axis = normalizeRequiredText(
        data?.axis,
        'Informe o eixo temático do indicador.'
    )
    const label = normalizeRequiredText(
        data?.label,
        'Informe a descrição do indicador.'
    )
    const value = normalizeNonNegativeInteger(
        data?.value,
        null,
        'O valor do indicador deve ser um número inteiro maior ou igual a zero.'
    )

    const updates = {
        axis,
        value,
        label,
    }

    if (data?.prefix !== undefined) {
        updates.prefix = normalizeOptionalAffix(
            data.prefix,
            'O prefixo do indicador deve ser um texto válido.'
        )
    }

    if (data?.suffix !== undefined) {
        updates.suffix = normalizeOptionalAffix(
            data.suffix,
            'O sufixo do indicador deve ser um texto válido.'
        )
    }

    if (data?.period !== undefined) {
        updates.period = normalizePeriod(data.period, null)
    }

    if (data?.is_featured !== undefined) {
        updates.is_featured = normalizeBoolean(
            data.is_featured,
            false,
            'O destaque do indicador deve ser booleano.'
        )
    }

    if (data?.display_order !== undefined) {
        updates.display_order = normalizeNonNegativeInteger(
            data.display_order,
            null,
            'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
        )
    }

    if (data?.is_active !== undefined) {
        updates.is_active = normalizeBoolean(
            data.is_active,
            true,
            'A situação do indicador deve ser booleana.'
        )
    }

    await requireAuthenticatedUser()

    const { data: updated, error } = await supabase
        .from(TABLE)
        .update(updates)
        .eq('id', statId)
        .select()
        .single()

    if (error) throw error

    return updated
}

export async function updateImpactStatActive(id, isActive) {
    const statId = validateId(id)

    if (typeof isActive !== 'boolean') {
        throw new Error('A situação do indicador deve ser booleana.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_active: isActive })
        .eq('id', statId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updateImpactStatsOrder(updates, displayOrder) {
    if (Array.isArray(updates)) {
        if (!updates.length) return []

        const normalizedItems = updates.map((entry) => ({
            id: validateId(entry?.id),
            display_order: normalizeNonNegativeInteger(
                entry?.display_order,
                null,
                'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
            ),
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

    const statId = validateId(updates)
    const orderValue = normalizeNonNegativeInteger(
        displayOrder,
        null,
        'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
    )

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', statId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function deleteImpactStat(id) {
    const statId = validateId(id)

    await requireAuthenticatedUser()

    const { data: deletedRows, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', statId)
        .select('id')

    if (error) throw error

    if (!deletedRows?.length) {
        throw new Error(
            'Não foi possível confirmar a exclusão do indicador no banco de dados.'
        )
    }

    return {
        deletedId: statId,
    }
}
