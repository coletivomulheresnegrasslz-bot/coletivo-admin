import { supabase } from './supabase'
import {
    getRecognitionImageUrl as getRecognitionPublicUrl,
    removeRecognitionImages,
    uploadRecognitionCertificate,
} from './recognitionStorage'

const TABLE = 'recognitions'
const EMPTY_STORAGE_CLEANUP = {
    ok: true,
    removedPaths: [],
    pendingPaths: [],
    error: null,
}

export const MIN_RECOGNITION_YEAR = 2000
export const MAX_RECOGNITION_YEAR = 2100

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
            : new Error('Erro ao salvar alterações do reconhecimento.')

    wrappedError.storageCleanup = rollback
    wrappedError.pendingPaths = rollback.pendingPaths
    wrappedError.cleanupWarning =
        'A operação falhou e não foi possível remover automaticamente o certificado recém-enviado no Storage.'

    return wrappedError
}

function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) {
        throw new Error('Identificador do reconhecimento inválido.')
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

function normalizeYear(value) {
    if (
        value === undefined ||
        value === null ||
        typeof value === 'boolean' ||
        (typeof value === 'string' && !value.trim())
    ) {
        throw new Error(
            `O ano do reconhecimento deve ser um número inteiro entre ${MIN_RECOGNITION_YEAR} e ${MAX_RECOGNITION_YEAR}.`
        )
    }

    const parsed = Number(value)

    if (
        !Number.isInteger(parsed) ||
        parsed < MIN_RECOGNITION_YEAR ||
        parsed > MAX_RECOGNITION_YEAR
    ) {
        throw new Error(
            `O ano do reconhecimento deve ser um número inteiro entre ${MIN_RECOGNITION_YEAR} e ${MAX_RECOGNITION_YEAR}.`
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
        throw new Error('A situação do reconhecimento deve ser booleana.')
    }

    return value
}

function resolveCertificateFile(data, explicitFile) {
    return (
        explicitFile ??
        data?.certificateFile ??
        data?.certificate_file ??
        null
    )
}

export async function getRecognitions({ includeInactive = true } = {}) {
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

export async function createRecognition(data, certificateFile = null) {
    const title = normalizeRequiredText(
        data?.title,
        'Informe o título do reconhecimento.'
    )
    const organization = normalizeRequiredText(
        data?.organization,
        'Informe a instituição responsável pelo reconhecimento.'
    )
    const detail = normalizeRequiredText(
        data?.detail,
        'Informe os detalhes do reconhecimento.'
    )
    const year = normalizeYear(data?.year)
    const recognitionType = normalizeOptionalText(
        data?.recognition_type,
        'O tipo do reconhecimento deve ser um texto válido.'
    )
    const certificateDate = normalizeOptionalText(
        data?.certificate_date,
        'A data do certificado deve ser um texto válido.'
    )
    const displayOrder = normalizeDisplayOrder(data?.display_order, 0)
    const isActive = normalizeIsActive(data?.is_active, true)
    const fileToUpload = resolveCertificateFile(data, certificateFile)

    const user = await requireAuthenticatedUser()

    let uploadedImagePath = null

    try {
        if (fileToUpload) {
            const { certificate_image_path: imagePath } =
                await uploadRecognitionCertificate(fileToUpload)
            uploadedImagePath = imagePath
        }

        const { data: created, error } = await supabase
            .from(TABLE)
            .insert({
                title,
                organization,
                year,
                recognition_type: recognitionType,
                certificate_date: certificateDate,
                detail,
                certificate_image_path: uploadedImagePath,
                display_order: displayOrder,
                is_active: isActive,
                created_by: user.id,
            })
            .select()
            .single()

        if (error) throw error

        return created
    } catch (error) {
        if (uploadedImagePath) {
            const rollback = await removeRecognitionImages([uploadedImagePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }
}

export async function updateRecognition(id, data, certificateFile = null) {
    const recognitionId = validateId(id)
    const title = normalizeRequiredText(
        data?.title,
        'Informe o título do reconhecimento.'
    )
    const organization = normalizeRequiredText(
        data?.organization,
        'Informe a instituição responsável pelo reconhecimento.'
    )
    const detail = normalizeRequiredText(
        data?.detail,
        'Informe os detalhes do reconhecimento.'
    )
    const year = normalizeYear(data?.year)
    const fileToUpload = resolveCertificateFile(data, certificateFile)

    const updates = {
        title,
        organization,
        year,
        detail,
    }

    if (data?.recognition_type !== undefined) {
        updates.recognition_type = normalizeOptionalText(
            data.recognition_type,
            'O tipo do reconhecimento deve ser um texto válido.'
        )
    }

    if (data?.certificate_date !== undefined) {
        updates.certificate_date = normalizeOptionalText(
            data.certificate_date,
            'A data do certificado deve ser um texto válido.'
        )
    }

    if (data?.display_order !== undefined) {
        updates.display_order = normalizeDisplayOrder(data.display_order, null)
    }

    if (data?.is_active !== undefined) {
        updates.is_active = normalizeIsActive(data.is_active)
    }

    await requireAuthenticatedUser()

    const { data: currentRecognition, error: fetchError } = await supabase
        .from(TABLE)
        .select('certificate_image_path')
        .eq('id', recognitionId)
        .single()

    if (fetchError) throw fetchError

    let newImagePath = null
    let updatedRecognition

    try {
        if (fileToUpload) {
            const { certificate_image_path: uploadedPath } =
                await uploadRecognitionCertificate(fileToUpload)
            newImagePath = uploadedPath
        }

        const dbUpdates = newImagePath
            ? { ...updates, certificate_image_path: newImagePath }
            : updates

        const { data: updated, error } = await supabase
            .from(TABLE)
            .update(dbUpdates)
            .eq('id', recognitionId)
            .select()
            .single()

        if (error) throw error

        updatedRecognition = updated
    } catch (error) {
        if (newImagePath) {
            const rollback = await removeRecognitionImages([newImagePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (
        newImagePath &&
        currentRecognition.certificate_image_path &&
        currentRecognition.certificate_image_path !== newImagePath
    ) {
        storageCleanup = await removeRecognitionImages([
            currentRecognition.certificate_image_path,
        ])
    }

    return {
        data: updatedRecognition,
        storageCleanup,
        warning: buildCleanupWarning(
            'Reconhecimento atualizado, mas não foi possível remover automaticamente o certificado anterior no Storage.',
            storageCleanup
        ),
    }
}

export async function updateRecognitionActive(id, isActive) {
    const recognitionId = validateId(id)

    if (typeof isActive !== 'boolean') {
        throw new Error('A situação do reconhecimento deve ser booleana.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_active: isActive })
        .eq('id', recognitionId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updateRecognitionsOrder(updates, displayOrder) {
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

    const recognitionId = validateId(updates)
    const orderValue = normalizeDisplayOrder(displayOrder, null)

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', recognitionId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function removeRecognitionCertificate(id) {
    const recognitionId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentRecognition, error: fetchError } = await supabase
        .from(TABLE)
        .select('certificate_image_path')
        .eq('id', recognitionId)
        .single()

    if (fetchError) throw fetchError

    const { data, error } = await supabase
        .from(TABLE)
        .update({ certificate_image_path: null })
        .eq('id', recognitionId)
        .select()
        .single()

    if (error) throw error

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentRecognition.certificate_image_path) {
        storageCleanup = await removeRecognitionImages([
            currentRecognition.certificate_image_path,
        ])
    }

    return {
        data,
        storageCleanup,
        warning: buildCleanupWarning(
            'Certificado desvinculado do reconhecimento, mas não foi possível remover automaticamente o arquivo anterior no Storage.',
            storageCleanup
        ),
    }
}

export async function deleteRecognition(id) {
    const recognitionId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentRecognition, error: fetchError } = await supabase
        .from(TABLE)
        .select('certificate_image_path')
        .eq('id', recognitionId)
        .single()

    if (fetchError) throw fetchError

    const { data: deletedRows, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', recognitionId)
        .select('id')

    if (error) throw error

    if (!deletedRows?.length) {
        throw new Error(
            'Não foi possível confirmar a exclusão do reconhecimento no banco de dados.'
        )
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentRecognition.certificate_image_path) {
        storageCleanup = await removeRecognitionImages([
            currentRecognition.certificate_image_path,
        ])
    }

    return {
        deletedId: recognitionId,
        storageCleanup,
        warning: buildCleanupWarning(
            'Reconhecimento excluído do cadastro, mas não foi possível remover automaticamente a imagem do certificado no Storage.',
            storageCleanup
        ),
    }
}

export function getRecognitionImageUrl(path) {
    return getRecognitionPublicUrl(path)
}
