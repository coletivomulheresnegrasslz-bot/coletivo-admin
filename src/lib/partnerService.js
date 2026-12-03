import { supabase } from './supabase'
import {
    getPartnerPublicUrl,
    removePartnerImages,
    uploadPartnerLogo,
} from './partnerStorage'

const TABLE = 'partners'
const EMPTY_STORAGE_CLEANUP = {
    ok: true,
    removedPaths: [],
    pendingPaths: [],
    error: null,
}

export const DEFAULT_LOGO_HEIGHT = 54
export const MIN_LOGO_HEIGHT = 28
export const MAX_LOGO_HEIGHT = 136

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

function buildCleanupWarning(message, storageCleanup) {
    return storageCleanup && !storageCleanup.ok ? message : null
}

function attachRollbackCleanup(error, rollback) {
    if (!rollback || rollback.ok) return error

    const wrappedError =
        error instanceof Error
            ? error
            : new Error('Erro ao salvar alterações do parceiro.')

    wrappedError.storageCleanup = rollback
    wrappedError.pendingPaths = rollback.pendingPaths
    wrappedError.cleanupWarning =
        'A operação falhou e não foi possível remover automaticamente o logotipo recém-enviado no Storage.'

    return wrappedError
}

function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) {
        throw new Error('Identificador do parceiro inválido.')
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

function normalizeWebsiteUrl(value) {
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

function normalizeLogoHeight(value, fallback = DEFAULT_LOGO_HEIGHT) {
    if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && !value.trim())
    ) {
        if (fallback !== null) return fallback
        throw new Error(
            `A altura da logo deve ser um número inteiro entre ${MIN_LOGO_HEIGHT} e ${MAX_LOGO_HEIGHT}.`
        )
    }

    if (typeof value === 'boolean') {
        throw new Error(
            `A altura da logo deve ser um número inteiro entre ${MIN_LOGO_HEIGHT} e ${MAX_LOGO_HEIGHT}.`
        )
    }

    const parsed = Number(value)

    if (
        !Number.isInteger(parsed) ||
        parsed < MIN_LOGO_HEIGHT ||
        parsed > MAX_LOGO_HEIGHT
    ) {
        throw new Error(
            `A altura da logo deve ser um número inteiro entre ${MIN_LOGO_HEIGHT} e ${MAX_LOGO_HEIGHT}.`
        )
    }

    return parsed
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
        throw new Error('A situação do parceiro deve ser booleana.')
    }

    return value
}

export async function getPartners({ includeInactive = true } = {}) {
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

export async function createPartner(partner, logoFile) {
    const name = normalizeRequiredText(
        partner?.name,
        'Informe o nome do parceiro.'
    )
    const label = normalizeOptionalText(
        partner?.label,
        'A legenda do parceiro deve ser um texto válido.'
    )
    const websiteUrl = normalizeWebsiteUrl(partner?.website_url)
    const logoHeight = normalizeLogoHeight(
        partner?.logo_height,
        DEFAULT_LOGO_HEIGHT
    )
    const displayOrder = normalizeDisplayOrder(partner?.display_order, 0)
    const isActive = normalizeIsActive(partner?.is_active, true)

    if (!logoFile) {
        throw new Error('Selecione o logotipo do parceiro.')
    }

    const user = await requireAuthenticatedUser()

    let uploadedImagePath = null

    try {
        const { image_path: imagePath } = await uploadPartnerLogo(logoFile)
        uploadedImagePath = imagePath

        const { data, error } = await supabase
            .from(TABLE)
            .insert({
                name,
                label,
                website_url: websiteUrl,
                image_path: uploadedImagePath,
                logo_height: logoHeight,
                display_order: displayOrder,
                is_active: isActive,
                created_by: user.id,
            })
            .select()
            .single()

        if (error) throw error

        return data
    } catch (error) {
        if (uploadedImagePath) {
            const rollback = await removePartnerImages([uploadedImagePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }
}

export async function updatePartner(id, partner, logoFile = null) {
    const partnerId = validateId(id)
    const name = normalizeRequiredText(
        partner?.name,
        'Informe o nome do parceiro.'
    )
    const updates = {
        name,
    }

    if (partner?.label !== undefined) {
        updates.label = normalizeOptionalText(
            partner.label,
            'A legenda do parceiro deve ser um texto válido.'
        )
    }

    if (partner?.website_url !== undefined) {
        updates.website_url = normalizeWebsiteUrl(partner.website_url)
    }

    if (partner?.logo_height !== undefined) {
        updates.logo_height = normalizeLogoHeight(partner.logo_height, null)
    }

    if (partner?.display_order !== undefined) {
        updates.display_order = normalizeDisplayOrder(
            partner.display_order,
            null
        )
    }

    if (partner?.is_active !== undefined) {
        updates.is_active = normalizeIsActive(partner.is_active)
    }

    await requireAuthenticatedUser()

    const { data: currentPartner, error: fetchError } = await supabase
        .from(TABLE)
        .select('image_path')
        .eq('id', partnerId)
        .single()

    if (fetchError) throw fetchError

    let newImagePath = null
    let updatedPartner

    try {
        if (logoFile) {
            const { image_path: uploadedPath } =
                await uploadPartnerLogo(logoFile)
            newImagePath = uploadedPath
        }

        const dbUpdates = newImagePath
            ? { ...updates, image_path: newImagePath }
            : updates

        const { data, error } = await supabase
            .from(TABLE)
            .update(dbUpdates)
            .eq('id', partnerId)
            .select()
            .single()

        if (error) throw error

        updatedPartner = data
    } catch (error) {
        if (newImagePath) {
            const rollback = await removePartnerImages([newImagePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (
        newImagePath &&
        currentPartner.image_path &&
        currentPartner.image_path !== newImagePath
    ) {
        storageCleanup = await removePartnerImages([currentPartner.image_path])
    }

    return {
        data: updatedPartner,
        storageCleanup,
        warning: buildCleanupWarning(
            'Parceiro atualizado, mas não foi possível remover automaticamente o logotipo anterior no Storage.',
            storageCleanup
        ),
    }
}

export async function updatePartnerActive(id, isActive) {
    const partnerId = validateId(id)

    if (typeof isActive !== 'boolean') {
        throw new Error('A situação do parceiro deve ser booleana.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_active: isActive })
        .eq('id', partnerId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updatePartnerOrder(idOrItems, displayOrder) {
    if (Array.isArray(idOrItems)) {
        if (!idOrItems.length) return []

        const normalizedItems = idOrItems.map((entry) => ({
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

    const partnerId = validateId(idOrItems)
    const orderValue = normalizeDisplayOrder(displayOrder, null)

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', partnerId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function deletePartner(id) {
    const partnerId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentPartner, error: fetchError } = await supabase
        .from(TABLE)
        .select('image_path')
        .eq('id', partnerId)
        .single()

    if (fetchError) throw fetchError

    const { data: deletedRows, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', partnerId)
        .select('id')

    if (error) throw error

    if (!deletedRows?.length) {
        throw new Error(
            'Não foi possível confirmar a exclusão do parceiro no banco de dados.'
        )
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentPartner.image_path) {
        storageCleanup = await removePartnerImages([currentPartner.image_path])
    }

    return {
        deletedId: partnerId,
        storageCleanup,
        warning: buildCleanupWarning(
            'Parceiro excluído do cadastro, mas não foi possível remover automaticamente o logotipo associado no Storage.',
            storageCleanup
        ),
    }
}

export function getPartnerImageUrl(path) {
    return getPartnerPublicUrl(path)
}
