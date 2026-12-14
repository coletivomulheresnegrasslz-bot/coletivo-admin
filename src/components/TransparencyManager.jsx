import { useEffect, useMemo, useRef, useState } from 'react'
import {
    ALLOWED_TRANSPARENCY_CATEGORIES,
    DEFAULT_SIGNED_URL_TTL_SECONDS,
    MAX_TRANSPARENCY_PDF_BYTES,
    TRANSPARENCY_CATEGORIES,
    TRANSPARENCY_STORAGE_BUCKET,
    createTransparencyDocument,
    deleteTransparencyDocument,
    getTransparencyDocumentDownloadUrl,
    getTransparencyDocumentViewUrl,
    getTransparencyDocuments,
    updateTransparencyDocument,
    updateTransparencyDocumentPublished,
    updateTransparencyDocumentsOrder,
} from '../lib/transparencyService'
import './TransparencyManager.css'

const CATEGORY_MAP = Object.fromEntries(
    TRANSPARENCY_CATEGORIES.map((item) => [item.value, item])
)

function createEmptyForm(defaultCategory = 'estatuto-social', defaultOrder = '1') {
    return {
        title: '',
        category: defaultCategory,
        description: '',
        reference_period: '',
        display_order: String(defaultOrder),
        is_published: false,
    }
}

function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
        return ''
    }

    if (bytes < 1024) {
        return `${bytes} B`
    }

    const kb = bytes / 1024
    if (kb < 1024) {
        return `${kb.toFixed(kb < 10 ? 1 : 0).replace('.', ',')} KB`
    }

    const mb = kb / 1024
    return `${mb.toFixed(mb < 10 ? 2 : 1).replace('.', ',')} MB`
}

function getNextOrderForCategory(documents, category) {
    const categoryDocs = documents.filter((item) => item.category === category)

    if (!categoryDocs.length) return 1

    const maxOrder = categoryDocs.reduce(
        (max, item) =>
            Number.isInteger(item.display_order) && item.display_order > max
                ? item.display_order
                : max,
        0
    )

    return maxOrder + 1
}

function compareCreatedAt(a, b) {
    const rawA = typeof a?.created_at === 'string' ? a.created_at : ''
    const rawB = typeof b?.created_at === 'string' ? b.created_at : ''
    const timeA = Date.parse(rawA)
    const timeB = Date.parse(rawB)

    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
        return timeA - timeB
    }

    if (rawA < rawB) return -1
    if (rawA > rawB) return 1
    return 0
}

function sortDocumentsInCategory(list) {
    return [...list].sort((a, b) => {
        const orderA = Number.isInteger(a.display_order) ? a.display_order : 0
        const orderB = Number.isInteger(b.display_order) ? b.display_order : 0

        if (orderA !== orderB) return orderA - orderB

        return compareCreatedAt(a, b)
    })
}

function canShareSameOrder(prevItem, nextItem) {
    const prevTime = Date.parse(prevItem?.created_at || '')
    const nextTime = Date.parse(nextItem?.created_at || '')

    if (Number.isNaN(prevTime) || Number.isNaN(nextTime)) {
        return false
    }

    return prevTime < nextTime
}

function isValidOrderSequence(reordered, orders) {
    for (let i = 0; i < orders.length; i += 1) {
        if (!Number.isInteger(orders[i]) || orders[i] < 0) {
            return false
        }
    }

    for (let i = 0; i < reordered.length - 1; i += 1) {
        if (orders[i] > orders[i + 1]) return false

        if (
            orders[i] === orders[i + 1] &&
            !canShareSameOrder(reordered[i], reordered[i + 1])
        ) {
            return false
        }
    }

    return true
}

function extractChangedOrders(reordered, targetOrders) {
    const updates = []

    for (let i = 0; i < reordered.length; i += 1) {
        const currentOrder = Number.isInteger(reordered[i].display_order)
            ? reordered[i].display_order
            : 0

        if (targetOrders[i] !== currentOrder) {
            updates.push({
                id: reordered[i].id,
                display_order: targetOrders[i],
            })
        }
    }

    return updates
}

function buildStepMoveOrderUpdates(categoryList, currentIndex, targetIndex) {
    const reordered = [...categoryList]
    const [movedItem] = reordered.splice(currentIndex, 1)
    reordered.splice(targetIndex, 0, movedItem)

    const currentItem = categoryList[currentIndex]
    const neighborItem = categoryList[targetIndex]
    const currentOrder =
        Number.isInteger(currentItem.display_order) &&
        currentItem.display_order >= 0
            ? currentItem.display_order
            : 0
    const neighborOrder =
        Number.isInteger(neighborItem.display_order) &&
        neighborItem.display_order >= 0
            ? neighborItem.display_order
            : 0

    const baseOrders = reordered.map((entry) =>
        Number.isInteger(entry.display_order) && entry.display_order >= 0
            ? entry.display_order
            : 0
    )

    if (currentOrder !== neighborOrder) {
        const swappedOrders = [...baseOrders]
        swappedOrders[currentIndex] = currentOrder
        swappedOrders[targetIndex] = neighborOrder

        if (isValidOrderSequence(reordered, swappedOrders)) {
            return extractChangedOrders(reordered, swappedOrders)
        }
    }

    const forwardOrders = [...baseOrders]
    for (let i = 0; i < forwardOrders.length - 1; i += 1) {
        const minNext = canShareSameOrder(reordered[i], reordered[i + 1])
            ? forwardOrders[i]
            : forwardOrders[i] + 1

        if (forwardOrders[i + 1] < minNext) {
            forwardOrders[i + 1] = minNext
        }
    }

    const backwardOrders = [...baseOrders]
    for (let i = backwardOrders.length - 2; i >= 0; i -= 1) {
        const maxPrev = canShareSameOrder(reordered[i], reordered[i + 1])
            ? backwardOrders[i + 1]
            : backwardOrders[i + 1] - 1

        if (backwardOrders[i] > maxPrev) {
            backwardOrders[i] = maxPrev
        }
    }

    const forwardUpdates = extractChangedOrders(reordered, forwardOrders)

    if (isValidOrderSequence(reordered, backwardOrders)) {
        const backwardUpdates = extractChangedOrders(reordered, backwardOrders)

        if (backwardUpdates.length < forwardUpdates.length) {
            return backwardUpdates
        }
    }

    return forwardUpdates
}

function PdfFileIcon({ size = 22 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
            <path d="M14 2v4a2 2 0 0 0 2 2h4" />
            <path d="M10 9H8" />
            <path d="M16 13H8" />
            <path d="M16 17H8" />
        </svg>
    )
}

function RefreshIcon() {
    return (
        <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
        </svg>
    )
}

function ExternalLinkIcon() {
    return (
        <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M15 3h6v6" />
            <path d="M10 14 21 3" />
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        </svg>
    )
}

function DownloadIcon() {
    return (
        <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
        </svg>
    )
}

function ArrowUpIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m18 15-6-6-6 6" />
        </svg>
    )
}

function ArrowDownIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m6 9 6 6 6-6" />
        </svg>
    )
}

function TrashAlertIcon() {
    return (
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            <line x1="10" x2="10" y1="11" y2="17" />
            <line x1="14" x2="14" y1="11" y2="17" />
        </svg>
    )
}

function WarningTriangleIcon() {
    return (
        <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
        </svg>
    )
}

function ModalCloseIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
        </svg>
    )
}

export default function TransparencyManager() {
    const [documents, setDocuments] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [busyDocId, setBusyDocId] = useState(null)
    const [signingDocId, setSigningDocId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')
    const [storageWarning, setStorageWarning] = useState(null)

    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState('all')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(() =>
        createEmptyForm('estatuto-social', '1')
    )
    const [orderAutoSynced, setOrderAutoSynced] = useState(true)
    const [pdfFile, setPdfFile] = useState(null)
    const [fileInputKey, setFileInputKey] = useState(0)
    const [orderDrafts, setOrderDrafts] = useState({})

    const [deleteTarget, setDeleteTarget] = useState(null)
    const [deleting, setDeleting] = useState(false)
    const cancelDeleteButtonRef = useRef(null)

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getTransparencyDocuments({
                    includeUnpublished: true,
                })
                if (!active) return
                const list = data || []
                setDocuments(list)
                setForm((current) => ({
                    ...current,
                    display_order: String(
                        getNextOrderForCategory(list, current.category)
                    ),
                }))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError(
                        'Não foi possível carregar os documentos do Portal da Transparência.'
                    )
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        initialize()

        return () => {
            active = false
        }
    }, [])

    useEffect(() => {
        if (!deleteTarget) return undefined

        cancelDeleteButtonRef.current?.focus()
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        function handleKeyDown(event) {
            if (event.key === 'Escape' && !deleting) {
                setDeleteTarget(null)
            }
        }

        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [deleteTarget, deleting])

    async function refreshDocuments() {
        try {
            const data = await getTransparencyDocuments({
                includeUnpublished: true,
            })
            const list = data || []
            setDocuments(list)
            setOrderDrafts({})
            setRefreshWarning('')
            return { ok: true, list }
        } catch (err) {
            console.error(err)
            return { ok: false, list: null }
        }
    }

    async function handleManualRefresh() {
        if (refreshing || loading) return

        setRefreshing(true)
        setError('')

        try {
            const result = await refreshDocuments()
            if (!result.ok) {
                setError(
                    'Não foi possível atualizar a listagem de documentos. Tente novamente.'
                )
            }
        } finally {
            setRefreshing(false)
        }
    }

    const editingDocument = useMemo(
        () => documents.find((item) => item.id === editingId) || null,
        [documents, editingId]
    )

    const documentsByCategoryAll = useMemo(() => {
        const grouped = Object.fromEntries(
            ALLOWED_TRANSPARENCY_CATEGORIES.map((key) => [key, []])
        )

        for (const item of documents) {
            if (grouped[item.category]) {
                grouped[item.category].push(item)
            }
        }

        for (const key of ALLOWED_TRANSPARENCY_CATEGORIES) {
            grouped[key] = sortDocumentsInCategory(grouped[key])
        }

        return grouped
    }, [documents])

    const filteredGroups = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return TRANSPARENCY_CATEGORIES.filter(
            (category) =>
                categoryFilter === 'all' || category.value === categoryFilter
        ).map((category) => {
            const allInCategory = documentsByCategoryAll[category.value] || []
            const filtered = allInCategory.filter((item) => {
                const matchesStatus =
                    statusFilter === 'all' ||
                    (statusFilter === 'published' && item.is_published) ||
                    (statusFilter === 'draft' && !item.is_published)

                const matchesSearch =
                    !searchText ||
                    (item.title || '').toLowerCase().includes(searchText) ||
                    (item.description || '')
                        .toLowerCase()
                        .includes(searchText) ||
                    (item.reference_period || '')
                        .toLowerCase()
                        .includes(searchText) ||
                    (item.file_name || '').toLowerCase().includes(searchText)

                return matchesStatus && matchesSearch
            })

            return {
                ...category,
                totalInCategory: allInCategory.length,
                publishedInCategory: allInCategory.filter(
                    (doc) => doc.is_published
                ).length,
                documents: filtered,
            }
        })
    }, [documentsByCategoryAll, categoryFilter, search, statusFilter])

    const totalFilteredCount = useMemo(
        () =>
            filteredGroups.reduce(
                (sum, group) => sum + group.documents.length,
                0
            ),
        [filteredGroups]
    )

    const publishedCount = useMemo(
        () => documents.filter((item) => item.is_published).length,
        [documents]
    )

    const draftCount = documents.length - publishedCount
    const hasActiveFilters =
        Boolean(search.trim()) ||
        categoryFilter !== 'all' ||
        statusFilter !== 'all'

    function clearFeedback() {
        setError('')
        setSuccess('')
        setRefreshWarning('')
        setStorageWarning(null)
    }

    function captureCleanupWarning(title, message, storageCleanup) {
        if (!message && (!storageCleanup || storageCleanup.ok)) return false

        setStorageWarning({
            title,
            message:
                message ||
                'A operação no cadastro foi concluída, mas restaram arquivos pendentes no Storage.',
            pendingPaths: storageCleanup?.pendingPaths || [],
        })
        return true
    }

    function captureErrorWithCleanup(err, fallbackMessage) {
        setError(err?.message || fallbackMessage)

        if (err?.cleanupWarning || err?.pendingPaths?.length) {
            setStorageWarning({
                title: 'Pendência de limpeza no Storage',
                message:
                    err.cleanupWarning ||
                    'Não foi possível remover automaticamente o arquivo PDF temporário no Storage.',
                pendingPaths: err.pendingPaths || [],
            })
        }
    }

    function applyPostMutationFeedback({
        successMessage,
        refreshFailedMessage,
        refreshResult,
        hasStorageWarning = false,
    }) {
        if (!refreshResult.ok) {
            setRefreshWarning(refreshFailedMessage)
            return
        }

        if (!hasStorageWarning) {
            setSuccess(successMessage)
        }
    }

    function resetForm(docList = documents, category = 'estatuto-social') {
        const nextOrder = getNextOrderForCategory(docList, category)
        setEditingId(null)
        setForm(createEmptyForm(category, nextOrder))
        setOrderAutoSynced(true)
        setPdfFile(null)
        setFileInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            title: item.title || '',
            category: ALLOWED_TRANSPARENCY_CATEGORIES.includes(item.category)
                ? item.category
                : 'estatuto-social',
            description: item.description || '',
            reference_period: item.reference_period || '',
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_published: Boolean(item.is_published),
        })
        setOrderAutoSynced(false)
        setPdfFile(null)
        setFileInputKey((current) => current + 1)
        clearFeedback()

        document
            .getElementById('transparency-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    function handleFieldChange(event) {
        const { name, value } = event.target

        if (name === 'is_published') {
            setForm((current) => ({
                ...current,
                is_published: value === 'published',
            }))
            return
        }

        if (name === 'display_order') {
            setOrderAutoSynced(false)
            setForm((current) => ({
                ...current,
                display_order: value,
            }))
            return
        }

        if (name === 'category') {
            setForm((current) => {
                const updated = {
                    ...current,
                    category: value,
                }

                if (!editingId && orderAutoSynced) {
                    updated.display_order = String(
                        getNextOrderForCategory(documents, value)
                    )
                }

                return updated
            })
            return
        }

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function handlePdfFileChange(event) {
        const selected = event.target.files?.[0] || null

        if (!selected) {
            setPdfFile(null)
            return
        }

        const hasPdfMime =
            typeof selected.type === 'string' &&
            selected.type.toLowerCase() === 'application/pdf'
        const hasEmptyMime =
            typeof selected.type === 'string' && selected.type.trim() === ''
        const hasPdfExt =
            typeof selected.name === 'string' &&
            selected.name.trim().toLowerCase().endsWith('.pdf')

        if (!hasPdfMime && !(hasEmptyMime && hasPdfExt)) {
            setError('Formato não permitido. Selecione apenas arquivos PDF.')
            setPdfFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        if (selected.name && !hasPdfExt) {
            setError('O arquivo selecionado deve ter extensão .pdf.')
            setPdfFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        if (!selected.size) {
            setError('O arquivo PDF selecionado está vazio.')
            setPdfFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        if (selected.size > MAX_TRANSPARENCY_PDF_BYTES) {
            setError('O arquivo PDF deve ter no máximo 20 MB.')
            setPdfFile(null)
            setFileInputKey((current) => current + 1)
            return
        }

        setError('')
        setPdfFile(selected)
    }

    function clearSelectedPdfFile() {
        setPdfFile(null)
        setFileInputKey((current) => current + 1)
    }

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedTitle = form.title.trim()
        const trimmedDescription = form.description.trim()
        const trimmedPeriod = form.reference_period.trim()

        if (trimmedTitle.length < 2) {
            setError(
                'Informe o título do documento com pelo menos 2 caracteres.'
            )
            return
        }

        if (trimmedTitle.length > 200) {
            setError('O título do documento pode ter no máximo 200 caracteres.')
            return
        }

        if (!ALLOWED_TRANSPARENCY_CATEGORIES.includes(form.category)) {
            setError('Selecione uma categoria oficial válida.')
            return
        }

        if (trimmedDescription.length > 500) {
            setError('A descrição pode ter no máximo 500 caracteres.')
            return
        }

        if (trimmedPeriod.length > 60) {
            setError(
                'O ano ou período de referência pode ter no máximo 60 caracteres.'
            )
            return
        }

        const parsedOrder = Number(form.display_order)
        if (
            form.display_order === '' ||
            !Number.isInteger(parsedOrder) ||
            parsedOrder < 0
        ) {
            setError(
                'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
            )
            return
        }

        if (!editingId && !pdfFile) {
            setError('Selecione o arquivo PDF do documento para cadastrar.')
            return
        }

        setSaving(true)

        try {
            const payload = {
                title: trimmedTitle,
                category: form.category,
                description: trimmedDescription || null,
                reference_period: trimmedPeriod || null,
                display_order: parsedOrder,
                is_published: Boolean(form.is_published),
            }

            if (editingId) {
                const result = await updateTransparencyDocument(
                    editingId,
                    payload,
                    pdfFile
                )

                if (result?.data) {
                    setDocuments((current) =>
                        current.map((item) =>
                            item.id === result.data.id ? result.data : item
                        )
                    )
                }

                const refreshResult = await refreshDocuments()
                resetForm(
                    refreshResult.ok ? refreshResult.list : documents,
                    payload.category
                )

                const hasWarning = captureCleanupWarning(
                    'Documento atualizado — atenção à limpeza do Storage',
                    result?.warning ||
                        (result?.storageCleanup && !result.storageCleanup.ok
                            ? 'Os dados do documento foram atualizados, mas o PDF anterior pode permanecer armazenado no Storage.'
                            : null),
                    result?.storageCleanup
                )

                applyPostMutationFeedback({
                    successMessage: 'Documento atualizado com sucesso!',
                    refreshFailedMessage:
                        'As alterações foram salvas no banco, mas não foi possível sincronizar a listagem completa.',
                    refreshResult,
                    hasStorageWarning: hasWarning,
                })
            } else {
                const created = await createTransparencyDocument(
                    payload,
                    pdfFile
                )
                const refreshResult = await refreshDocuments()

                if (!refreshResult.ok && created?.id) {
                    setDocuments((current) => [
                        ...current.filter((item) => item.id !== created.id),
                        created,
                    ])
                }

                resetForm(
                    refreshResult.ok ? refreshResult.list : documents,
                    payload.category
                )

                applyPostMutationFeedback({
                    successMessage: payload.is_published
                        ? 'Documento cadastrado e publicado no Portal da Transparência!'
                        : 'Documento cadastrado como rascunho com sucesso!',
                    refreshFailedMessage:
                        'O documento foi salvo no banco, mas não foi possível sincronizar a listagem completa.',
                    refreshResult,
                })
            }
        } catch (err) {
            console.error(err)
            captureErrorWithCleanup(
                err,
                'Não foi possível salvar o documento.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function handleTogglePublished(item) {
        if (busyDocId || saving || deleting) return

        const nextPublished = !item.is_published
        clearFeedback()
        setBusyDocId(item.id)

        try {
            const updated = await updateTransparencyDocumentPublished(
                item.id,
                nextPublished
            )

            if (updated?.id) {
                setDocuments((current) =>
                    current.map((entry) =>
                        entry.id === updated.id ? updated : entry
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    is_published: nextPublished,
                }))
            }

            const refreshResult = await refreshDocuments()

            applyPostMutationFeedback({
                successMessage: nextPublished
                    ? `"${item.title}" foi publicado e já está disponível na página pública de Transparência.`
                    : `"${item.title}" foi despublicado. Novas URLs assinadas estão bloqueadas; links já emitidos expiram em até ${Math.round(DEFAULT_SIGNED_URL_TTL_SECONDS / 60)} minutos.`,
                refreshFailedMessage: nextPublished
                    ? `"${item.title}" foi publicado no banco, mas não foi possível recarregar a listagem completa.`
                    : `"${item.title}" foi despublicado no banco, mas não foi possível recarregar a listagem completa.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível alterar o status de publicação.'
            )
        } finally {
            setBusyDocId(null)
        }
    }

    async function handleViewPdf(item) {
        if (!item?.file_path || signingDocId) return

        setError('')
        setSigningDocId(`${item.id}:view`)

        const previewWindow = window.open('', '_blank')
        if (previewWindow) {
            previewWindow.opener = null
        }

        try {
            const { signedUrl } = await getTransparencyDocumentViewUrl(
                item.file_path
            )

            if (previewWindow && !previewWindow.closed) {
                previewWindow.location.replace(signedUrl)
            } else {
                window.open(signedUrl, '_blank', 'noopener,noreferrer')
            }
        } catch (err) {
            if (previewWindow && !previewWindow.closed) {
                previewWindow.close()
            }
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível gerar a URL temporária para visualizar o PDF.'
            )
        } finally {
            setSigningDocId(null)
        }
    }

    async function handleDownloadPdf(item) {
        if (!item?.file_path || signingDocId) return

        setError('')
        setSigningDocId(`${item.id}:download`)

        try {
            const downloadName = item.file_name || `${item.title}.pdf`
            const { signedUrl } = await getTransparencyDocumentDownloadUrl(
                item.file_path,
                downloadName
            )

            const link = document.createElement('a')
            link.href = signedUrl
            link.rel = 'noopener noreferrer'
            document.body.appendChild(link)
            link.click()
            link.remove()
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível gerar a URL temporária para baixar o PDF.'
            )
        } finally {
            setSigningDocId(null)
        }
    }

    async function handleSaveInlineOrder(item) {
        if (busyDocId || saving || deleting) return

        const rawDraft =
            orderDrafts[item.id] !== undefined
                ? orderDrafts[item.id]
                : String(item.display_order ?? 0)
        const parsed = Number(rawDraft)

        if (rawDraft === '' || !Number.isInteger(parsed) || parsed < 0) {
            setError(
                'A ordem de exibição deve ser um número inteiro maior ou igual a zero.'
            )
            return
        }

        if (parsed === item.display_order) return

        clearFeedback()
        setBusyDocId(item.id)

        try {
            const updated = await updateTransparencyDocumentsOrder(
                item.id,
                parsed
            )

            if (updated?.id) {
                setDocuments((current) =>
                    current.map((entry) =>
                        entry.id === updated.id ? updated : entry
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    display_order: String(parsed),
                }))
            }

            const refreshResult = await refreshDocuments()

            applyPostMutationFeedback({
                successMessage: `Ordem de "${item.title}" atualizada para ${parsed}.`,
                refreshFailedMessage: `A nova ordem (${parsed}) foi salva no banco, mas não foi possível recarregar a listagem completa.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível atualizar a ordem do documento.'
            )
        } finally {
            setBusyDocId(null)
        }
    }

    async function handleMoveInCategory(item, direction) {
        if (busyDocId || saving || deleting) return

        const categoryList = documentsByCategoryAll[item.category] || []
        const currentIndex = categoryList.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= categoryList.length
        ) {
            return
        }

        const updates = buildStepMoveOrderUpdates(
            categoryList,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyDocId(item.id)

        try {
            const updatedRecords =
                await updateTransparencyDocumentsOrder(updates)

            if (Array.isArray(updatedRecords) && updatedRecords.length) {
                const updatedById = new Map(
                    updatedRecords.map((record) => [record.id, record])
                )
                setDocuments((current) =>
                    current.map((entry) =>
                        updatedById.has(entry.id)
                            ? updatedById.get(entry.id)
                            : entry
                    )
                )

                if (editingId && updatedById.has(editingId)) {
                    setForm((current) => ({
                        ...current,
                        display_order: String(
                            updatedById.get(editingId).display_order ?? 0
                        ),
                    }))
                }
            }

            const refreshResult = await refreshDocuments()

            applyPostMutationFeedback({
                successMessage: 'Ordem dos documentos atualizada com sucesso!',
                refreshFailedMessage:
                    'A nova ordenação foi salva no banco, mas não foi possível sincronizar a listagem completa.',
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível reordenar os documentos.'
            )
            const refreshResult = await refreshDocuments()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual.'
                )
            }
        } finally {
            setBusyDocId(null)
        }
    }

    function openDeleteModal(item) {
        if (saving || busyDocId || deleting) return
        setDeleteTarget(item)
    }

    function closeDeleteModal() {
        if (deleting) return
        setDeleteTarget(null)
    }

    async function confirmDelete() {
        if (!deleteTarget || deleting) return

        const item = deleteTarget
        setDeleting(true)
        clearFeedback()

        try {
            const result = await deleteTransparencyDocument(item.id)
            const deletedId = result?.deletedId || item.id
            const remaining = documents.filter(
                (entry) => entry.id !== deletedId
            )

            setDocuments(remaining)

            if (editingId === deletedId) {
                resetForm(remaining, 'estatuto-social')
            }

            setDeleteTarget(null)

            const refreshResult = await refreshDocuments()

            const hasWarning = captureCleanupWarning(
                'Documento excluído — atenção à limpeza do Storage',
                result?.warning ||
                    (result?.storageCleanup && !result.storageCleanup.ok
                        ? `O cadastro de "${item.title}" foi excluído, mas o arquivo PDF pode continuar armazenado no bucket privado.`
                        : null),
                result?.storageCleanup
            )

            applyPostMutationFeedback({
                successMessage: `Documento "${item.title}" excluído definitivamente.`,
                refreshFailedMessage: `O documento "${item.title}" foi excluído do banco, mas não foi possível sincronizar a listagem completa.`,
                refreshResult,
                hasStorageWarning: hasWarning,
            })
        } catch (err) {
            console.error(err)
            setDeleteTarget(null)
            setError(err.message || 'Não foi possível excluir o documento.')
        } finally {
            setDeleting(false)
        }
    }

    const activeCategoryMeta =
        CATEGORY_MAP[form.category] || TRANSPARENCY_CATEGORIES[0]
    const previewFileName = pdfFile
        ? pdfFile.name
        : editingDocument?.file_name || ''
    const previewFileSize = pdfFile
        ? formatBytes(pdfFile.size)
        : formatBytes(editingDocument?.file_size_bytes)

    return (
        <section className="transparency-manager">
            <header className="transparency-manager__header">
                <div>
                    <span className="transparency-manager__eyebrow">
                        MÓDULO EDITORIAL
                    </span>

                    <h1>Portal da Transparência</h1>

                    <p>
                        Gerencie os documentos institucionais em PDF exibidos na
                        página pública de Transparência, organizados nas{' '}
                        {TRANSPARENCY_CATEGORIES.length} categorias oficiais com
                        armazenamento privado e acesso por URLs temporárias.
                    </p>
                </div>

                <div className="transparency-manager__header-actions">
                    <button
                        type="button"
                        className="transparency-manager__refresh-button"
                        onClick={handleManualRefresh}
                        disabled={refreshing || loading}
                    >
                        <RefreshIcon />
                        <span>
                            {refreshing
                                ? 'Atualizando...'
                                : 'Atualizar listagem'}
                        </span>
                    </button>

                    <button
                        type="button"
                        className="transparency-manager__new-button"
                        onClick={() => {
                            resetForm(documents, 'estatuto-social')
                            clearFeedback()
                            document
                                .getElementById('transparency-editor')
                                ?.scrollIntoView({ behavior: 'smooth' })
                        }}
                    >
                        + Novo documento
                    </button>
                </div>
            </header>

            <div className="transparency-manager__stats">
                <article className="transparency-manager__stat">
                    <span>Total cadastrados</span>
                    <strong>{documents.length}</strong>
                    <small>
                        Documentos nas {TRANSPARENCY_CATEGORIES.length}{' '}
                        categorias oficiais
                    </small>
                </article>

                <article className="transparency-manager__stat">
                    <span>Publicados no site</span>
                    <strong>{publishedCount}</strong>
                    <small>Visíveis na página pública /transparencia</small>
                </article>

                <article className="transparency-manager__stat">
                    <span>Não publicados</span>
                    <strong>{draftCount}</strong>
                    <small>Rascunhos acessíveis apenas no painel</small>
                </article>
            </div>

            {error && (
                <div
                    className="transparency-manager__message transparency-manager__message--error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {storageWarning && (
                <div className="transparency-manager__warning-box" role="alert">
                    <div className="transparency-manager__warning-top">
                        <div className="transparency-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>{storageWarning.title}</strong>
                        </div>
                        <button
                            type="button"
                            className="transparency-manager__warning-dismiss"
                            onClick={() => setStorageWarning(null)}
                            aria-label="Dispensar aviso de limpeza do Storage"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="transparency-manager__warning-text">
                        {storageWarning.message}
                    </p>

                    {storageWarning.pendingPaths.length > 0 && (
                        <div className="transparency-manager__warning-paths">
                            <span>
                                Caminhos pendentes no bucket{' '}
                                <code>{TRANSPARENCY_STORAGE_BUCKET}</code>:
                            </span>
                            <ul>
                                {storageWarning.pendingPaths.map((path) => (
                                    <li key={path}>
                                        <code>{path}</code>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {refreshWarning && (
                <div className="transparency-manager__warning-box" role="alert">
                    <div className="transparency-manager__warning-top">
                        <div className="transparency-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>
                                Alteração salva — falha ao sincronizar a
                                listagem
                            </strong>
                        </div>
                        <button
                            type="button"
                            className="transparency-manager__warning-dismiss"
                            onClick={() => setRefreshWarning('')}
                            aria-label="Dispensar aviso de sincronização"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="transparency-manager__warning-text">
                        {refreshWarning}
                    </p>

                    <div>
                        <button
                            type="button"
                            className="transparency-manager__cancel"
                            onClick={handleManualRefresh}
                            disabled={refreshing}
                        >
                            {refreshing
                                ? 'Atualizando listagem...'
                                : 'Tentar atualizar listagem'}
                        </button>
                    </div>
                </div>
            )}

            {success && (
                <div
                    className="transparency-manager__message transparency-manager__message--success"
                    role="status"
                >
                    {success}
                </div>
            )}

            <section
                className="transparency-manager__editor"
                id="transparency-editor"
            >
                <div className="transparency-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar documento'
                                : 'Cadastrar novo documento PDF'}
                        </h2>
                        <p>
                            {editingId
                                ? 'Atualize os metadados ou substitua o arquivo PDF. Se nenhum novo arquivo for selecionado, o PDF atual será mantido.'
                                : 'Preencha os dados do documento e selecione o arquivo PDF oficial para envio ao bucket privado.'}
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="transparency-manager__cancel"
                            onClick={() => {
                                resetForm(documents, 'estatuto-social')
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="transparency-manager__editor-layout">
                        <div className="transparency-manager__form-grid">
                            <label className="transparency-manager__field transparency-manager__field--full">
                                <span>Título do documento *</span>
                                <input
                                    name="title"
                                    value={form.title}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Estatuto Social Consolidado 2026"
                                    maxLength={200}
                                    required
                                />
                            </label>

                            <label className="transparency-manager__field">
                                <span>Categoria *</span>
                                <select
                                    name="category"
                                    value={form.category}
                                    onChange={handleFieldChange}
                                    required
                                >
                                    {TRANSPARENCY_CATEGORIES.map((cat) => (
                                        <option
                                            key={cat.value}
                                            value={cat.value}
                                        >
                                            {cat.number} — {cat.label}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="transparency-manager__field">
                                <span>Ano ou período de referência</span>
                                <input
                                    name="reference_period"
                                    value={form.reference_period}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: 2026, Abril/2026, Exercício 2025"
                                    maxLength={60}
                                />
                            </label>

                            <label className="transparency-manager__field">
                                <span>Ordem na categoria *</span>
                                <input
                                    type="number"
                                    name="display_order"
                                    min="0"
                                    step="1"
                                    value={form.display_order}
                                    onChange={handleFieldChange}
                                    required
                                />
                                <small>
                                    Inteiro maior ou igual a 0. Menores aparecem
                                    primeiro na categoria.
                                </small>
                            </label>

                            <label className="transparency-manager__field">
                                <span>Publicação *</span>
                                <select
                                    name="is_published"
                                    value={
                                        form.is_published
                                            ? 'published'
                                            : 'draft'
                                    }
                                    onChange={handleFieldChange}
                                    required
                                >
                                    <option value="draft">
                                        Não publicado (rascunho)
                                    </option>
                                    <option value="published">
                                        Publicado (visível no site)
                                    </option>
                                </select>
                            </label>

                            <label className="transparency-manager__field transparency-manager__field--full">
                                <span>Breve descrição (opcional)</span>
                                <textarea
                                    name="description"
                                    rows={3}
                                    value={form.description}
                                    onChange={handleFieldChange}
                                    placeholder="Resumo opcional sobre o conteúdo ou referência do documento..."
                                    maxLength={500}
                                />
                            </label>

                            <div className="transparency-manager__field transparency-manager__field--full">
                                <label
                                    htmlFor="transparency-pdf-input"
                                    className="transparency-manager__field-label"
                                >
                                    Arquivo PDF{' '}
                                    {editingId
                                        ? '(opcional — selecionar novo PDF substitui o arquivo atual)'
                                        : '*'}
                                </label>
                                <input
                                    id="transparency-pdf-input"
                                    key={fileInputKey}
                                    type="file"
                                    accept="application/pdf,.pdf"
                                    onChange={handlePdfFileChange}
                                    required={!editingId}
                                />
                                <small>
                                    Aceita exclusivamente PDF (máximo de 20 MB).
                                    Armazenado no bucket privado{' '}
                                    <code>{TRANSPARENCY_STORAGE_BUCKET}</code>{' '}
                                    com acesso via URLs assinadas temporárias (
                                    {Math.round(
                                        DEFAULT_SIGNED_URL_TTL_SECONDS / 60
                                    )}{' '}
                                    min).
                                </small>

                                {pdfFile && (
                                    <div className="transparency-manager__file-pill">
                                        <span>
                                            PDF selecionado:{' '}
                                            <strong>{pdfFile.name}</strong> (
                                            {formatBytes(pdfFile.size)})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={clearSelectedPdfFile}
                                            disabled={saving}
                                        >
                                            Remover seleção
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <aside
                            className="transparency-manager__preview-panel"
                            aria-label="Prévia do documento"
                        >
                            <span className="transparency-manager__preview-label">
                                Resumo do documento
                            </span>

                            <div className="transparency-manager__preview-card">
                                <div className="transparency-manager__preview-top">
                                    <span className="transparency-manager__category-pill">
                                        {activeCategoryMeta.number} •{' '}
                                        {activeCategoryMeta.label}
                                    </span>

                                    <span
                                        className={
                                            form.is_published
                                                ? 'transparency-manager__status transparency-manager__status--published'
                                                : 'transparency-manager__status transparency-manager__status--draft'
                                        }
                                    >
                                        {form.is_published
                                            ? 'Publicado'
                                            : 'Rascunho'}
                                    </span>
                                </div>

                                <div className="transparency-manager__preview-doc-row">
                                    <div className="transparency-manager__pdf-badge">
                                        <PdfFileIcon size={20} />
                                        <span>PDF</span>
                                    </div>
                                    <div className="transparency-manager__preview-doc-info">
                                        <strong>
                                            {form.title.trim() ||
                                                'Título do documento'}
                                        </strong>
                                        <span>
                                            {[
                                                form.reference_period.trim() ||
                                                    null,
                                                previewFileSize || null,
                                                'PDF',
                                            ]
                                                .filter(Boolean)
                                                .join(' • ')}
                                        </span>
                                    </div>
                                </div>

                                {form.description.trim() && (
                                    <p className="transparency-manager__preview-desc">
                                        {form.description.trim()}
                                    </p>
                                )}

                                <div className="transparency-manager__preview-file">
                                    <span>Arquivo:</span>
                                    <strong>
                                        {previewFileName ||
                                            'Nenhum PDF selecionado'}
                                    </strong>
                                </div>

                                {editingDocument?.file_path && !pdfFile && (
                                    <div className="transparency-manager__preview-actions">
                                        <button
                                            type="button"
                                            className="transparency-manager__preview-action-btn"
                                            onClick={() =>
                                                handleViewPdf(editingDocument)
                                            }
                                            disabled={Boolean(signingDocId)}
                                        >
                                            <ExternalLinkIcon />
                                            <span>
                                                {signingDocId ===
                                                `${editingDocument.id}:view`
                                                    ? 'Gerando...'
                                                    : 'Visualizar atual'}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            className="transparency-manager__preview-action-btn"
                                            onClick={() =>
                                                handleDownloadPdf(
                                                    editingDocument
                                                )
                                            }
                                            disabled={Boolean(signingDocId)}
                                        >
                                            <DownloadIcon />
                                            <span>
                                                {signingDocId ===
                                                `${editingDocument.id}:download`
                                                    ? 'Gerando...'
                                                    : 'Baixar atual'}
                                            </span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </aside>
                    </div>

                    <div className="transparency-manager__form-actions">
                        <button
                            type="submit"
                            className="transparency-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar documento'}
                        </button>

                        <button
                            type="button"
                            className="transparency-manager__cancel"
                            onClick={() => {
                                resetForm(documents, 'estatuto-social')
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="transparency-manager__listing">
                <div className="transparency-manager__section-heading">
                    <div>
                        <h2>Documentos cadastrados</h2>
                        <p>
                            Organizados nas {TRANSPARENCY_CATEGORIES.length}{' '}
                            categorias oficiais do Portal da Transparência,
                            incluindo documentos publicados e rascunhos.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="transparency-manager__cancel transparency-manager__inline-refresh"
                        onClick={handleManualRefresh}
                        disabled={refreshing || loading}
                    >
                        <RefreshIcon />
                        <span>
                            {refreshing ? 'Atualizando...' : 'Atualizar'}
                        </span>
                    </button>
                </div>

                <div className="transparency-manager__filters">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por título, descrição, período ou arquivo..."
                        aria-label="Buscar documentos de transparência"
                    />

                    <select
                        value={categoryFilter}
                        onChange={(event) =>
                            setCategoryFilter(event.target.value)
                        }
                        aria-label="Filtrar por categoria"
                    >
                        <option value="all">Todas as categorias</option>
                        {TRANSPARENCY_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                                {cat.number} — {cat.label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filtrar por publicação"
                    >
                        <option value="all">Publicados e rascunhos</option>
                        <option value="published">Somente publicados</option>
                        <option value="draft">Somente rascunhos</option>
                    </select>
                </div>

                {loading ? (
                    <p className="transparency-manager__empty">
                        Carregando documentos do Portal da Transparência...
                    </p>
                ) : documents.length === 0 ? (
                    <div className="transparency-manager__empty-state">
                        <strong>Nenhum documento cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para enviar o primeiro
                            PDF oficial em Estatuto Social, Atas, Relatórios,
                            Balanços e demonstrativos contábeis ou Publicações
                            e editais.
                        </p>
                    </div>
                ) : totalFilteredCount === 0 ? (
                    <p className="transparency-manager__empty">
                        Nenhum documento encontrado com os filtros aplicados.
                    </p>
                ) : (
                    <div className="transparency-manager__groups">
                        {filteredGroups.map((group) => {
                            if (
                                hasActiveFilters &&
                                categoryFilter === 'all' &&
                                group.documents.length === 0
                            ) {
                                return null
                            }

                            const fullCategoryList =
                                documentsByCategoryAll[group.value] || []

                            return (
                                <div
                                    key={group.value}
                                    className="transparency-manager__group"
                                >
                                    <div className="transparency-manager__group-header">
                                        <div className="transparency-manager__group-title-row">
                                            <div className="transparency-manager__group-heading">
                                                <span className="transparency-manager__group-num">
                                                    {group.number}
                                                </span>
                                                <h3>{group.label}</h3>
                                            </div>

                                            <span className="transparency-manager__group-count">
                                                {group.documents.length}{' '}
                                                {group.documents.length === 1
                                                    ? 'documento'
                                                    : 'documentos'}
                                                {group.totalInCategory > 0 &&
                                                    ` • ${group.publishedInCategory} ${
                                                        group.publishedInCategory ===
                                                        1
                                                            ? 'publicado'
                                                            : 'publicados'
                                                    }`}
                                            </span>
                                        </div>

                                        <p className="transparency-manager__group-desc">
                                            {group.description}
                                        </p>
                                    </div>

                                    {group.documents.length === 0 ? (
                                        <p className="transparency-manager__group-empty">
                                            Nenhum documento cadastrado nesta
                                            categoria no momento.
                                        </p>
                                    ) : (
                                        <div className="transparency-manager__list">
                                            {group.documents.map((item) => {
                                                const isItemBusy =
                                                    busyDocId === item.id
                                                const isViewing =
                                                    signingDocId ===
                                                    `${item.id}:view`
                                                const isDownloading =
                                                    signingDocId ===
                                                    `${item.id}:download`
                                                const sizeLabel = formatBytes(
                                                    item.file_size_bytes
                                                )

                                                const indexInCategory =
                                                    fullCategoryList.findIndex(
                                                        (entry) =>
                                                            entry.id === item.id
                                                    )
                                                const isFirst =
                                                    indexInCategory <= 0
                                                const isLast =
                                                    indexInCategory < 0 ||
                                                    indexInCategory >=
                                                        fullCategoryList.length -
                                                            1

                                                const draftOrderValue =
                                                    orderDrafts[item.id] !==
                                                    undefined
                                                        ? orderDrafts[item.id]
                                                        : String(
                                                              item.display_order ??
                                                                  0
                                                          )
                                                const orderChanged =
                                                    draftOrderValue !==
                                                    String(
                                                        item.display_order ?? 0
                                                    )

                                                return (
                                                    <article
                                                        key={item.id}
                                                        className={`transparency-manager__item${
                                                            item.is_published
                                                                ? ''
                                                                : ' transparency-manager__item--draft'
                                                        }${
                                                            editingId ===
                                                            item.id
                                                                ? ' transparency-manager__item--editing'
                                                                : ''
                                                        }`}
                                                    >
                                                        <div className="transparency-manager__item-icon-col">
                                                            <div className="transparency-manager__pdf-badge">
                                                                <PdfFileIcon
                                                                    size={21}
                                                                />
                                                                <span>PDF</span>
                                                            </div>
                                                            {sizeLabel && (
                                                                <small className="transparency-manager__size-label">
                                                                    {sizeLabel}
                                                                </small>
                                                            )}
                                                        </div>

                                                        <div className="transparency-manager__item-content">
                                                            <div className="transparency-manager__item-meta">
                                                                <span
                                                                    className={
                                                                        item.is_published
                                                                            ? 'transparency-manager__status transparency-manager__status--published'
                                                                            : 'transparency-manager__status transparency-manager__status--draft'
                                                                    }
                                                                >
                                                                    {item.is_published
                                                                        ? 'Publicado'
                                                                        : 'Não publicado'}
                                                                </span>

                                                                {item.reference_period && (
                                                                    <span className="transparency-manager__chip transparency-manager__chip--accent">
                                                                        {
                                                                            item.reference_period
                                                                        }
                                                                    </span>
                                                                )}

                                                                <span className="transparency-manager__chip">
                                                                    Ordem:{' '}
                                                                    {item.display_order ??
                                                                        0}
                                                                </span>
                                                            </div>

                                                            <h4 className="transparency-manager__item-title">
                                                                {item.title}
                                                            </h4>

                                                            {item.description && (
                                                                <p className="transparency-manager__item-desc">
                                                                    {
                                                                        item.description
                                                                    }
                                                                </p>
                                                            )}

                                                            {item.file_name && (
                                                                <p className="transparency-manager__item-file">
                                                                    Arquivo:{' '}
                                                                    <code>
                                                                        {
                                                                            item.file_name
                                                                        }
                                                                    </code>
                                                                </p>
                                                            )}

                                                            <div className="transparency-manager__item-controls">
                                                                <div className="transparency-manager__item-actions">
                                                                    <button
                                                                        type="button"
                                                                        className="transparency-manager__action-doc"
                                                                        onClick={() =>
                                                                            handleViewPdf(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            Boolean(
                                                                                signingDocId
                                                                            ) ||
                                                                            deleting
                                                                        }
                                                                    >
                                                                        <ExternalLinkIcon />
                                                                        <span>
                                                                            {isViewing
                                                                                ? 'Abrindo...'
                                                                                : 'Visualizar'}
                                                                        </span>
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className="transparency-manager__action-doc"
                                                                        onClick={() =>
                                                                            handleDownloadPdf(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            Boolean(
                                                                                signingDocId
                                                                            ) ||
                                                                            deleting
                                                                        }
                                                                    >
                                                                        <DownloadIcon />
                                                                        <span>
                                                                            {isDownloading
                                                                                ? 'Gerando...'
                                                                                : 'Baixar'}
                                                                        </span>
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            startEditing(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting
                                                                        }
                                                                    >
                                                                        Editar
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className={
                                                                            item.is_published
                                                                                ? undefined
                                                                                : 'transparency-manager__action-publish'
                                                                        }
                                                                        onClick={() =>
                                                                            handleTogglePublished(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting
                                                                        }
                                                                    >
                                                                        {isItemBusy
                                                                            ? item.is_published
                                                                                ? 'Ocultando...'
                                                                                : 'Publicando...'
                                                                            : item.is_published
                                                                                ? 'Despublicar'
                                                                                : 'Publicar'}
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className="transparency-manager__delete"
                                                                        onClick={() =>
                                                                            openDeleteModal(
                                                                                item
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting
                                                                        }
                                                                    >
                                                                        Excluir
                                                                    </button>
                                                                </div>

                                                                <div
                                                                    className="transparency-manager__order-controls"
                                                                    aria-label={`Controles de ordem de ${item.title}`}
                                                                >
                                                                    <button
                                                                        type="button"
                                                                        className="transparency-manager__order-arrow"
                                                                        onClick={() =>
                                                                            handleMoveInCategory(
                                                                                item,
                                                                                -1
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting ||
                                                                            isFirst
                                                                        }
                                                                        title="Mover para cima nesta categoria"
                                                                        aria-label={`Mover ${item.title} para cima`}
                                                                    >
                                                                        <ArrowUpIcon />
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className="transparency-manager__order-arrow"
                                                                        onClick={() =>
                                                                            handleMoveInCategory(
                                                                                item,
                                                                                1
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting ||
                                                                            isLast
                                                                        }
                                                                        title="Mover para baixo nesta categoria"
                                                                        aria-label={`Mover ${item.title} para baixo`}
                                                                    >
                                                                        <ArrowDownIcon />
                                                                    </button>

                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        step="1"
                                                                        className="transparency-manager__order-input"
                                                                        value={
                                                                            draftOrderValue
                                                                        }
                                                                        onChange={(
                                                                            event
                                                                        ) =>
                                                                            setOrderDrafts(
                                                                                (
                                                                                    prev
                                                                                ) => ({
                                                                                    ...prev,
                                                                                    [item.id]:
                                                                                        event
                                                                                            .target
                                                                                            .value,
                                                                                })
                                                                            )
                                                                        }
                                                                        onKeyDown={(
                                                                            event
                                                                        ) => {
                                                                            if (
                                                                                event.key ===
                                                                                'Enter'
                                                                            ) {
                                                                                event.preventDefault()
                                                                                handleSaveInlineOrder(
                                                                                    item
                                                                                )
                                                                            }
                                                                        }}
                                                                        aria-label={`Número da ordem de ${item.title}`}
                                                                        disabled={
                                                                            isItemBusy ||
                                                                            saving ||
                                                                            deleting
                                                                        }
                                                                    />

                                                                    {orderChanged && (
                                                                        <button
                                                                            type="button"
                                                                            className="transparency-manager__order-save"
                                                                            onClick={() =>
                                                                                handleSaveInlineOrder(
                                                                                    item
                                                                                )
                                                                            }
                                                                            disabled={
                                                                                isItemBusy ||
                                                                                saving ||
                                                                                deleting
                                                                            }
                                                                        >
                                                                            {isItemBusy
                                                                                ? '...'
                                                                                : 'Aplicar'}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </article>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </section>

            {deleteTarget && (
                <div
                    className="transparency-manager__modal-backdrop"
                    onClick={closeDeleteModal}
                >
                    <div
                        className="transparency-manager__modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-transparency-modal-title"
                        aria-describedby="delete-transparency-modal-desc"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div
                            className="transparency-manager__modal-accent"
                            aria-hidden="true"
                        />

                        <div className="transparency-manager__modal-top">
                            <div className="transparency-manager__modal-icon">
                                <TrashAlertIcon />
                            </div>

                            <button
                                type="button"
                                className="transparency-manager__modal-close"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                                aria-label="Fechar janela de confirmação"
                            >
                                <ModalCloseIcon />
                            </button>
                        </div>

                        <div className="transparency-manager__modal-body">
                            <span className="transparency-manager__modal-eyebrow">
                                Confirmar exclusão
                            </span>
                            <h3
                                id="delete-transparency-modal-title"
                                className="transparency-manager__modal-title"
                            >
                                Deseja excluir este documento?
                            </h3>
                            <p
                                id="delete-transparency-modal-desc"
                                className="transparency-manager__modal-desc"
                            >
                                Essa ação remove definitivamente o cadastro no
                                banco de dados e o arquivo PDF correspondente no
                                bucket privado, não podendo ser desfeita.
                            </p>

                            <div className="transparency-manager__modal-preview">
                                <strong>{deleteTarget.title}</strong>
                                <span>
                                    {CATEGORY_MAP[deleteTarget.category]
                                        ?.label || deleteTarget.category}
                                    {deleteTarget.reference_period
                                        ? ` • ${deleteTarget.reference_period}`
                                        : ''}
                                </span>
                                {deleteTarget.file_name && (
                                    <span>{deleteTarget.file_name}</span>
                                )}
                            </div>
                        </div>

                        <div className="transparency-manager__modal-actions">
                            <button
                                ref={cancelDeleteButtonRef}
                                type="button"
                                className="transparency-manager__modal-btn transparency-manager__modal-btn--cancel"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                            >
                                Não
                            </button>

                            <button
                                type="button"
                                className="transparency-manager__modal-btn transparency-manager__modal-btn--danger"
                                onClick={confirmDelete}
                                disabled={deleting}
                            >
                                {deleting ? 'Excluindo...' : 'Sim, excluir'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    )
}
