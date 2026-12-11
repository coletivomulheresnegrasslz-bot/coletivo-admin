import { supabase } from './supabase'

export const TRANSPARENCY_STORAGE_BUCKET = 'transparency-docs'
export const TRANSPARENCY_STORAGE_PREFIX = 'transparency'
export const MAX_TRANSPARENCY_PDF_BYTES = 20 * 1024 * 1024
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300

const PDF_MAGIC_HEADER = '%PDF-'

function normalizeStoragePath(path) {
    return typeof path === 'string' ? path.trim().replace(/^\/+/, '') : ''
}

export function normalizeDownloadFileName(
    rawName,
    fallbackName = 'documento.pdf'
) {
    const cleanSource = (typeof rawName === 'string' ? rawName : '')
        .replace(/[/\\]/g, ' ')
        .trim()

    let sanitized = ''
    for (let i = 0; i < cleanSource.length; i += 1) {
        const code = cleanSource.charCodeAt(i)
        if (code >= 32 && code !== 127) {
            sanitized += cleanSource[i]
        }
    }

    sanitized = sanitized.replace(/\s+/g, ' ').trim()

    if (!sanitized) {
        return fallbackName
    }

    const baseWithoutExt = sanitized.replace(/\.pdf$/i, '').trim()
    if (!baseWithoutExt) {
        return fallbackName
    }

    const maxBaseLength = 200 - 4
    const truncatedBase = baseWithoutExt.slice(0, maxBaseLength).trim()
    const finalName = `${truncatedBase}.pdf`

    if (finalName.length < 5) {
        return fallbackName
    }

    return finalName
}

function validatePdfFileBasics(file) {
    if (!file || typeof file.size !== 'number') {
        throw new Error('Selecione um arquivo PDF válido.')
    }

    const hasPdfMime =
        typeof file.type === 'string' &&
        file.type.toLowerCase() === 'application/pdf'
    const hasEmptyMime = typeof file.type === 'string' && file.type.trim() === ''
    const hasPdfExtension =
        typeof file.name === 'string' &&
        file.name.trim().toLowerCase().endsWith('.pdf')

    if (!hasPdfMime && !(hasEmptyMime && hasPdfExtension)) {
        throw new Error('Formato não permitido. Envie apenas arquivos PDF.')
    }

    if (typeof file.name === 'string' && file.name.trim() && !hasPdfExtension) {
        throw new Error('O arquivo deve possuir extensão .pdf.')
    }

    if (!file.size) {
        throw new Error('O arquivo PDF selecionado está vazio.')
    }

    if (file.size > MAX_TRANSPARENCY_PDF_BYTES) {
        throw new Error('O arquivo PDF deve ter no máximo 20 MB.')
    }
}

async function validatePdfSignature(file) {
    if (typeof file.slice !== 'function') {
        throw new Error('Não foi possível validar o conteúdo do arquivo PDF.')
    }

    const headerBuffer = await file.slice(0, 5).arrayBuffer()
    const headerBytes = new Uint8Array(headerBuffer)

    if (headerBytes.length < PDF_MAGIC_HEADER.length) {
        throw new Error(
            'O arquivo selecionado não parece ser um documento PDF válido.'
        )
    }

    const headerText = String.fromCharCode(...headerBytes)
    if (headerText !== PDF_MAGIC_HEADER) {
        throw new Error(
            'O conteúdo do arquivo não corresponde a um documento PDF válido.'
        )
    }
}

export async function uploadTransparencyPdf(file) {
    validatePdfFileBasics(file)
    await validatePdfSignature(file)

    const id = crypto.randomUUID()
    const filePath = `${TRANSPARENCY_STORAGE_PREFIX}/${id}.pdf`
    const fileName = normalizeDownloadFileName(file.name)

    const { error } = await supabase.storage
        .from(TRANSPARENCY_STORAGE_BUCKET)
        .upload(filePath, file, {
            contentType: 'application/pdf',
            upsert: false,
        })

    if (error) throw error

    return {
        file_path: filePath,
        file_name: fileName,
        file_size_bytes: file.size,
    }
}

export async function removeTransparencyFiles(paths) {
    const rawList = Array.isArray(paths) ? paths : [paths]
    const validPaths = [
        ...new Set(rawList.map(normalizeStoragePath).filter(Boolean)),
    ]

    if (!validPaths.length) {
        return {
            ok: true,
            removedPaths: [],
            pendingPaths: [],
            error: null,
        }
    }

    try {
        const { data, error } = await supabase.storage
            .from(TRANSPARENCY_STORAGE_BUCKET)
            .remove(validPaths)

        if (error) {
            console.error(
                'Erro ao remover arquivos de transparência no Storage:',
                error
            )
            return {
                ok: false,
                removedPaths: [],
                pendingPaths: validPaths,
                error,
            }
        }

        const removedPaths = Array.isArray(data)
            ? data
                  .map((item) => normalizeStoragePath(item?.name))
                  .filter(Boolean)
            : []

        const pendingPaths = validPaths.filter(
            (path) => !removedPaths.includes(path)
        )

        if (pendingPaths.length) {
            const partialError = new Error(
                'Não foi possível confirmar a remoção de todos os arquivos PDF no Storage.'
            )
            console.error(
                'Remoção incompleta de arquivos de transparência no Storage:',
                pendingPaths
            )
            return {
                ok: false,
                removedPaths,
                pendingPaths,
                error: partialError,
            }
        }

        return {
            ok: true,
            removedPaths,
            pendingPaths: [],
            error: null,
        }
    } catch (error) {
        console.error(
            'Erro inesperado ao remover arquivos de transparência no Storage:',
            error
        )
        return {
            ok: false,
            removedPaths: [],
            pendingPaths: validPaths,
            error,
        }
    }
}

export async function createTransparencySignedUrl(
    path,
    { expiresIn = DEFAULT_SIGNED_URL_TTL_SECONDS, download = false } = {}
) {
    const normalizedPath = normalizeStoragePath(path)

    if (!normalizedPath) {
        throw new Error('Caminho do arquivo PDF inválido.')
    }

    const ttl =
        Number.isInteger(expiresIn) && expiresIn > 0
            ? expiresIn
            : DEFAULT_SIGNED_URL_TTL_SECONDS

    const options = {}
    if (typeof download === 'string' && download.trim()) {
        options.download = normalizeDownloadFileName(download)
    } else if (download === true) {
        options.download = true
    }

    const { data, error } = await supabase.storage
        .from(TRANSPARENCY_STORAGE_BUCKET)
        .createSignedUrl(normalizedPath, ttl, options)

    if (error) throw error

    if (!data?.signedUrl) {
        throw new Error(
            'Não foi possível gerar a URL temporária para o documento.'
        )
    }

    return {
        signedUrl: data.signedUrl,
        expiresIn: ttl,
    }
}

export async function createTransparencyViewUrl(
    path,
    expiresIn = DEFAULT_SIGNED_URL_TTL_SECONDS
) {
    return createTransparencySignedUrl(path, {
        expiresIn,
        download: false,
    })
}

export async function createTransparencyDownloadUrl(
    path,
    fileName,
    expiresIn = DEFAULT_SIGNED_URL_TTL_SECONDS
) {
    return createTransparencySignedUrl(path, {
        expiresIn,
        download: fileName || true,
    })
}
