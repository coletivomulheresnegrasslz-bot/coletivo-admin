import { supabase } from './supabase'
import { PUBLICACOES_E_EDITAIS_CONFIG } from './publicacoes-e-editais'
import {
    DEFAULT_SIGNED_URL_TTL_SECONDS,
    MAX_TRANSPARENCY_PDF_BYTES,
    TRANSPARENCY_STORAGE_BUCKET,
    createTransparencyDownloadUrl,
    createTransparencyViewUrl,
    removeTransparencyFiles,
    uploadTransparencyPdf,
} from './transparencyStorage'

const TABLE = 'transparency_documents'
const EMPTY_STORAGE_CLEANUP = {
    ok: true,
    removedPaths: [],
    pendingPaths: [],
    error: null,
}

export const TRANSPARENCY_CATEGORIES = [
    {
        value: 'estatuto-social',
        number: '01',
        label: 'Estatuto Social',
        description:
            'Estatuto social vigente, alterações estatutárias e registros oficiais.',
    },
    {
        value: 'atas',
        number: '02',
        label: 'Atas',
        description:
            'Atas de assembleias, eleições de diretoria e deliberações institucionais.',
    },
    {
        value: 'relatorios',
        number: '03',
        label: 'Relatórios',
        description:
            'Relatórios anuais de atividades, projetos e prestação de contas.',
    },
    {
        value: 'balancos-demonstrativos',
        number: '04',
        label: 'Balanços e demonstrativos contábeis',
        description:
            'Balanços patrimoniais, demonstrativos financeiros e peças contábeis.',
    },
    {
        value: PUBLICACOES_E_EDITAIS_CONFIG.value,
        number: PUBLICACOES_E_EDITAIS_CONFIG.number,
        label: PUBLICACOES_E_EDITAIS_CONFIG.label,
        description: PUBLICACOES_E_EDITAIS_CONFIG.description,
    },
]

export const ALLOWED_TRANSPARENCY_CATEGORIES = TRANSPARENCY_CATEGORIES.map(
    (item) => item.value
)

export {
    DEFAULT_SIGNED_URL_TTL_SECONDS,
    MAX_TRANSPARENCY_PDF_BYTES,
    TRANSPARENCY_STORAGE_BUCKET,
}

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
            : new Error('Erro ao salvar alterações do documento.')

    wrappedError.storageCleanup = rollback
    wrappedError.pendingPaths = rollback.pendingPaths
    wrappedError.cleanupWarning =
        'A operação falhou e não foi possível remover automaticamente o arquivo PDF recém-enviado no Storage.'

    return wrappedError
}

function validateId(id) {
    if (typeof id !== 'string' || !id.trim()) {
        throw new Error('Identificador do documento inválido.')
    }

    return id.trim()
}

function normalizeTitle(value) {
    if (typeof value !== 'string') {
        throw new Error('Informe o título do documento.')
    }

    const trimmed = value.trim()

    if (trimmed.length < 2) {
        throw new Error(
            'Informe o título do documento com pelo menos 2 caracteres.'
        )
    }

    if (trimmed.length > 200) {
        throw new Error(
            'O título do documento pode ter no máximo 200 caracteres.'
        )
    }

    return trimmed
}

function formatCategoryLabels() {
    const labels = TRANSPARENCY_CATEGORIES.map((item) => item.label)
    if (labels.length <= 1) return labels[0] || ''
    return `${labels.slice(0, -1).join(', ')} ou ${labels[labels.length - 1]}`
}

function validateCategory(value) {
    const normalized =
        typeof value === 'string' ? value.trim().toLowerCase() : ''

    if (!ALLOWED_TRANSPARENCY_CATEGORIES.includes(normalized)) {
        throw new Error(
            `Categoria inválida. Selecione ${formatCategoryLabels()}.`
        )
    }

    return normalized
}

function normalizeOptionalText(value, maxLength, label) {
    if (value === undefined || value === null) return null

    if (typeof value !== 'string') {
        throw new Error(`${label} deve ser um texto válido.`)
    }

    const trimmed = value.trim()
    if (!trimmed) return null

    if (trimmed.length > maxLength) {
        throw new Error(
            `${label} pode ter no máximo ${maxLength} caracteres.`
        )
    }

    return trimmed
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

function normalizeIsPublished(value, fallback = false) {
    if (value === undefined) return fallback

    if (typeof value !== 'boolean') {
        throw new Error('O status de publicação do documento deve ser booleano.')
    }

    return value
}

export async function getTransparencyDocuments({
    includeUnpublished = true,
} = {}) {
    let query = supabase
        .from(TABLE)
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true })

    if (!includeUnpublished) {
        query = query.eq('is_published', true)
    }

    const { data, error } = await query

    if (error) throw error

    return data || []
}

export async function createTransparencyDocument(document, pdfFile) {
    const title = normalizeTitle(document?.title)
    const category = validateCategory(document?.category)
    const description = normalizeOptionalText(
        document?.description,
        500,
        'A descrição do documento'
    )
    const referencePeriod = normalizeOptionalText(
        document?.reference_period,
        60,
        'O ano ou período de referência'
    )
    const displayOrder = normalizeDisplayOrder(document?.display_order, 0)
    const isPublished = normalizeIsPublished(document?.is_published, false)

    if (!pdfFile) {
        throw new Error('Selecione o arquivo PDF do documento.')
    }

    const user = await requireAuthenticatedUser()

    let uploadedFilePath = null

    try {
        const uploaded = await uploadTransparencyPdf(pdfFile)
        uploadedFilePath = uploaded.file_path

        const { data, error } = await supabase
            .from(TABLE)
            .insert({
                title,
                category,
                description,
                reference_period: referencePeriod,
                file_path: uploaded.file_path,
                file_name: uploaded.file_name,
                file_size_bytes: uploaded.file_size_bytes,
                display_order: displayOrder,
                is_published: isPublished,
                created_by: user.id,
            })
            .select()
            .single()

        if (error) throw error

        return data
    } catch (error) {
        if (uploadedFilePath) {
            const rollback = await removeTransparencyFiles([uploadedFilePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }
}

export async function updateTransparencyDocument(
    id,
    document,
    pdfFile = null
) {
    const documentId = validateId(id)
    const title = normalizeTitle(document?.title)
    const category = validateCategory(document?.category)
    const updates = {
        title,
        category,
    }

    if (document?.description !== undefined) {
        updates.description = normalizeOptionalText(
            document.description,
            500,
            'A descrição do documento'
        )
    }

    if (document?.reference_period !== undefined) {
        updates.reference_period = normalizeOptionalText(
            document.reference_period,
            60,
            'O ano ou período de referência'
        )
    }

    if (document?.display_order !== undefined) {
        updates.display_order = normalizeDisplayOrder(
            document.display_order,
            null
        )
    }

    if (document?.is_published !== undefined) {
        updates.is_published = normalizeIsPublished(document.is_published)
    }

    await requireAuthenticatedUser()

    const { data: currentDocument, error: fetchError } = await supabase
        .from(TABLE)
        .select('file_path')
        .eq('id', documentId)
        .single()

    if (fetchError) throw fetchError

    let newFilePath = null
    let updatedDocument

    try {
        let uploaded = null

        if (pdfFile) {
            uploaded = await uploadTransparencyPdf(pdfFile)
            newFilePath = uploaded.file_path
        }

        const dbUpdates = uploaded
            ? {
                  ...updates,
                  file_path: uploaded.file_path,
                  file_name: uploaded.file_name,
                  file_size_bytes: uploaded.file_size_bytes,
              }
            : updates

        const { data, error } = await supabase
            .from(TABLE)
            .update(dbUpdates)
            .eq('id', documentId)
            .select()
            .single()

        if (error) throw error

        updatedDocument = data
    } catch (error) {
        if (newFilePath) {
            const rollback = await removeTransparencyFiles([newFilePath])
            throw attachRollbackCleanup(error, rollback)
        }

        throw error
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (
        newFilePath &&
        currentDocument.file_path &&
        currentDocument.file_path !== newFilePath
    ) {
        storageCleanup = await removeTransparencyFiles([
            currentDocument.file_path,
        ])
    }

    return {
        data: updatedDocument,
        storageCleanup,
        warning: buildCleanupWarning(
            'Documento atualizado, mas não foi possível remover automaticamente o PDF anterior no Storage.',
            storageCleanup
        ),
    }
}

export async function updateTransparencyDocumentPublished(id, isPublished) {
    const documentId = validateId(id)

    if (typeof isPublished !== 'boolean') {
        throw new Error('O status de publicação do documento deve ser booleano.')
    }

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ is_published: isPublished })
        .eq('id', documentId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function updateTransparencyDocumentsOrder(updates, displayOrder) {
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

    const documentId = validateId(updates)
    const orderValue = normalizeDisplayOrder(displayOrder, null)

    await requireAuthenticatedUser()

    const { data, error } = await supabase
        .from(TABLE)
        .update({ display_order: orderValue })
        .eq('id', documentId)
        .select()
        .single()

    if (error) throw error

    return data
}

export async function deleteTransparencyDocument(id) {
    const documentId = validateId(id)

    await requireAuthenticatedUser()

    const { data: currentDocument, error: fetchError } = await supabase
        .from(TABLE)
        .select('file_path')
        .eq('id', documentId)
        .single()

    if (fetchError) throw fetchError

    const { data: deletedRows, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', documentId)
        .select('id')

    if (error) throw error

    if (!deletedRows?.length) {
        throw new Error(
            'Não foi possível confirmar a exclusão do documento no banco de dados.'
        )
    }

    let storageCleanup = EMPTY_STORAGE_CLEANUP

    if (currentDocument.file_path) {
        storageCleanup = await removeTransparencyFiles([
            currentDocument.file_path,
        ])
    }

    return {
        deletedId: documentId,
        storageCleanup,
        warning: buildCleanupWarning(
            'Documento excluído do cadastro, mas não foi possível remover automaticamente o arquivo PDF no Storage.',
            storageCleanup
        ),
    }
}

export async function getTransparencyDocumentViewUrl(filePath) {
    await requireAuthenticatedUser()
    return createTransparencyViewUrl(filePath, DEFAULT_SIGNED_URL_TTL_SECONDS)
}

export async function getTransparencyDocumentDownloadUrl(filePath, fileName) {
    await requireAuthenticatedUser()
    return createTransparencyDownloadUrl(
        filePath,
        fileName,
        DEFAULT_SIGNED_URL_TTL_SECONDS
    )
}
