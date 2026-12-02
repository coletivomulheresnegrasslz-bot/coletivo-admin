import { supabase } from './supabase'
import {
    getTeamPublicUrl,
    removeTeamImages,
    uploadTeamImages,
} from './teamStorage'

const TABLE = 'team_members'
const EMPTY_STORAGE_CLEANUP = {
    ok: true,
    removedPaths: [],
    pendingPaths: [],
    error: null,
}

export const ALLOWED_NUCLEI = ['diretor', 'gestor', 'operacional']
export const DEFAULT_PHOTO_POSITION = '50% 15%'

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
            : new Error('Erro ao salvar alterações do integrante.')

    wrappedError.storageCleanup = rollback
    wrappedError.pendingPaths = rollback.pendingPaths
    wrappedError.cleanupWarning =
        'A operação falhou e não foi possível remover automaticamente os arquivos recém-enviados no Storage.'

    return wrappedError
}

function normalizeRequiredText(value, message) {
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(message)
    }

    return value.trim()
}

function validateNucleus(nucleus) {
    const normalized =
        typeof nucleus === 'string' ? nucleus.trim().toLowerCase() : ''

    if (!ALLOWED_NUCLEI.includes(normalized)) {
        throw new Error(
            'Núcleo inválido. Valores permitidos: diretor, gestor ou operacional.'
        )
    }

    return normalized
}

function normalizeDisplayOrder(value, fallback = 0) {
    if (value === undefined || value === null || value === '') {
        if (fallback !== null) return fallback
        throw new Error('Informe uma ordem de exibição válida.')
    }

    const parsed = Number(value)

    if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(
            'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
        )
    }

    return parsed
}

function normalizePhotoPosition(value) {
    if (typeof value === 'string' && value.trim()) {
        return value.trim()
    }

    return DEFAULT_PHOTO_POSITION
}

function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) {
        throw new Error('Identificador do integrante inválido.')
    }

    return id.trim()
}

export async function getTeamMembers({ includeInactive = true } = {}) {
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

export async function createTeamMember(member, imageFile = null) {
    const name = normalizeRequiredText(
        member?.name,
        'Informe o nome do integrante.'
    )
    const role = normalizeRequiredText(
        member?.role,
        'Informe o cargo do integrante.'
    )
    const nucleus = validateNucleus(member?.nucleus)
    const displayOrder = normalizeDisplayOrder(member?.display_order, 0)
    const isActive =
        typeof member?.is_active === 'boolean' ? member.is_active : true
    const photoPosition = normalizePhotoPosition(member?.photo_position)

    const user = await requireAuthenticatedUser()

    let imagePaths = {}

    try {
        if (imageFile) {
            imagePaths = await uploadTeamImages(imageFile)
        }

        const { data, error } = await supabase
            .from(TABLE)
            .insert({
                name,
                role,
                nucleus,
                display_order: displayOrder,
                is_active: isActive,
                photo_position: photoPosition,
                image_path: imagePaths.image_path ?? null,
                thumb_path: imagePaths.thumb_path ?? null,
                created_by: user.id,
            })
            .select()
            .single()

        if (error) throw error

        return data
    } catch (error) {
        if (Object.keys(imagePaths).length) {
            const rollback = await removeTeamImages(Object.values(imagePaths))
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }
}

export async function updateTeamMember(id, member, imageFile = null) {
    const memberId = validateId(id)
    const name = normalizeRequiredText(
        member?.name,
        'Informe o nome do integrante.'
    )
    const role = normalizeRequiredText(
        member?.role,
        'Informe o cargo do integrante.'
    )
    const nucleus = validateNucleus(member?.nucleus)
    const updates = {
        name,
        role,
        nucleus,
    }

    if (member?.display_order !== undefined && member?.display_order !== '') {
        updates.display_order = normalizeDisplayOrder(
            member.display_order,
            null
        )
    }

    if (member?.photo_position !== undefined) {
        updates.photo_position = normalizePhotoPosition(member.photo_position)
    }

    if (typeof member?.is_active === 'boolean') {
        updates.is_active = member.is_active
    }

    await requireAuthenticatedUser()

    const { data: currentMember, error: fetchError } = await supabase
        .from(TABLE)
        .select('image_path, thumb_path')
        .eq('id', memberId)
        .single()

    if (fetchError) throw fetchError

    let newImagePaths = {}
    let updatedMember

    try {
        if (imageFile) {
            newImagePaths = await uploadTeamImages(imageFile)
        }

        const { data, error } = await supabase
            .from(TABLE)
            .update({
                ...updates,
                ...newImagePaths,
            })
            .eq('id', memberId)
            .select()
            .single()

        if (error) throw error

        updatedMember = data
    } catch (error) {
        if (Object.keys(newImagePaths).length) {
            const rollback = await removeTeamImages(
                Object.values(newImagePaths)
            )
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (imageFile && (currentMember.image_path || currentMember.thumb_path)) {
        storageCleanup = await removeTeamImages([
            currentMember.image_path,
            currentMember.thumb_path,
        ])
    }

    return {
        data: updatedMember,
        storageCleanup,
        warning: buildCleanupWarning(
            'Integrante atualizado, mas não foi possível remover automaticamente a fotografia anterior no Storage.',
            storageCleanup
        ),
    }
}

export async function updateTeamMemberActive(id, isActive) {
    const memberId = validateId(id)

    if (typeof isActive !== 'boolean') {
        throw new Error('O status ativo do integrante deve ser booleano.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_active: isActive })
        .eq('id', memberId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updateTeamOrder(idOrItems, displayOrder) {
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

    const memberId = validateId(idOrItems)
    const orderValue = normalizeDisplayOrder(displayOrder, null)

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', memberId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function removeTeamPhoto(id) {
    const memberId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentMember, error: fetchError } = await supabase
        .from(TABLE)
        .select('image_path, thumb_path')
        .eq('id', memberId)
        .single()

    if (fetchError) throw fetchError

    const { data, error } = await supabase
        .from(TABLE)
        .update({
            image_path: null,
            thumb_path: null,
        })
        .eq('id', memberId)
        .select()
        .single()

    if (error) throw error

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentMember.image_path || currentMember.thumb_path) {
        storageCleanup = await removeTeamImages([
            currentMember.image_path,
            currentMember.thumb_path,
        ])
    }

    return {
        data,
        storageCleanup,
        warning: buildCleanupWarning(
            'Fotografia desvinculada do cadastro, mas não foi possível remover automaticamente os arquivos antigos no Storage.',
            storageCleanup
        ),
    }
}

export async function deleteTeamMember(id) {
    const memberId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentMember, error: fetchError } = await supabase
        .from(TABLE)
        .select('image_path, thumb_path')
        .eq('id', memberId)
        .single()

    if (fetchError) throw fetchError

    const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', memberId)

    if (error) throw error

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentMember.image_path || currentMember.thumb_path) {
        storageCleanup = await removeTeamImages([
            currentMember.image_path,
            currentMember.thumb_path,
        ])
    }

    return {
        deletedId: memberId,
        storageCleanup,
        warning: buildCleanupWarning(
            'Integrante excluído do cadastro, mas não foi possível remover automaticamente as imagens associadas no Storage.',
            storageCleanup
        ),
    }
}

export function getTeamImageUrl(path) {
    return getTeamPublicUrl(path)
}
