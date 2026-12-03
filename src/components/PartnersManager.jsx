import { useEffect, useMemo, useRef, useState } from 'react'
import {
    DEFAULT_LOGO_HEIGHT,
    MAX_LOGO_HEIGHT,
    MIN_LOGO_HEIGHT,
    createPartner,
    deletePartner,
    getPartnerImageUrl,
    getPartners,
    updatePartner,
    updatePartnerActive,
    updatePartnerOrder,
} from '../lib/partnerService'
import './PartnersManager.css'

const ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
]

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

function createEmptyForm() {
    return {
        name: '',
        label: '',
        website_url: '',
        logo_height: String(DEFAULT_LOGO_HEIGHT),
        display_order: '0',
        is_active: true,
    }
}

function isSafeHttpUrl(url) {
    if (typeof url !== 'string') return false
    const trimmed = url.trim()
    if (!trimmed || /\s/.test(trimmed)) return false

    try {
        const parsed = new URL(trimmed)
        return (
            (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
            Boolean(parsed.hostname)
        )
    } catch {
        return false
    }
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

function sortPartners(list) {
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

function buildStepMoveOrderUpdates(orderedList, currentIndex, targetIndex) {
    const reordered = [...orderedList]
    const [movedItem] = reordered.splice(currentIndex, 1)
    reordered.splice(targetIndex, 0, movedItem)

    const currentItem = orderedList[currentIndex]
    const neighborItem = orderedList[targetIndex]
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

function ImagePlaceholderIcon() {
    return (
        <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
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

function ExternalLinkIcon() {
    return (
        <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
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

export default function PartnersManager() {
    const [partners, setPartners] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [busyPartnerId, setBusyPartnerId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')
    const [storageWarning, setStorageWarning] = useState(null)

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(createEmptyForm)
    const [logoFile, setLogoFile] = useState(null)
    const [logoInputKey, setLogoInputKey] = useState(0)
    const [previewSurface, setPreviewSurface] = useState('light')
    const [brokenImages, setBrokenImages] = useState({})
    const [orderDrafts, setOrderDrafts] = useState({})

    const [deleteTarget, setDeleteTarget] = useState(null)
    const [deleting, setDeleting] = useState(false)
    const cancelDeleteButtonRef = useRef(null)

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getPartners({ includeInactive: true })
                if (!active) return
                setPartners(sortPartners(data || []))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError(
                        'Não foi possível carregar os apoiadores e parceiros cadastrados.'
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

    const logoPreviewUrl = useMemo(
        () => (logoFile ? URL.createObjectURL(logoFile) : null),
        [logoFile]
    )

    useEffect(() => {
        if (!logoPreviewUrl) return undefined

        return () => {
            URL.revokeObjectURL(logoPreviewUrl)
        }
    }, [logoPreviewUrl])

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

    async function refreshPartners() {
        try {
            const data = await getPartners({ includeInactive: true })
            const list = sortPartners(data || [])
            setPartners(list)
            setBrokenImages({})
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
            const result = await refreshPartners()

            if (!result.ok) {
                setError(
                    'Não foi possível atualizar a listagem de apoiadores e parceiros. Tente novamente.'
                )
            }
        } finally {
            setRefreshing(false)
        }
    }

    const sortedPartners = useMemo(() => sortPartners(partners), [partners])

    const filteredPartners = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return sortedPartners.filter((item) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && item.is_active) ||
                (statusFilter === 'inactive' && !item.is_active)

            const matchesSearch =
                !searchText ||
                (item.name || '').toLowerCase().includes(searchText) ||
                (item.label || '').toLowerCase().includes(searchText) ||
                (item.website_url || '').toLowerCase().includes(searchText)

            return matchesStatus && matchesSearch
        })
    }, [sortedPartners, search, statusFilter])

    const activeCount = useMemo(
        () => partners.filter((item) => item.is_active).length,
        [partners]
    )

    const inactiveCount = partners.length - activeCount

    const editingPartner = useMemo(
        () => partners.find((item) => item.id === editingId) || null,
        [partners, editingId]
    )

    const existingEditingLogoUrl = useMemo(() => {
        if (!editingPartner?.image_path) return null
        return getPartnerImageUrl(editingPartner.image_path)
    }, [editingPartner])

    const activePreviewUrl = logoPreviewUrl || existingEditingLogoUrl

    const previewHeightValue = useMemo(() => {
        const parsed = Number(form.logo_height)
        if (!Number.isFinite(parsed)) return DEFAULT_LOGO_HEIGHT
        return Math.min(
            MAX_LOGO_HEIGHT,
            Math.max(MIN_LOGO_HEIGHT, Math.round(parsed))
        )
    }, [form.logo_height])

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
                'A operação no cadastro foi concluída, mas o arquivo anterior pode permanecer armazenado no Storage.',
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
                    'Não foi possível remover automaticamente o logotipo temporário no Storage.',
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

    function resetForm() {
        setEditingId(null)
        setForm(createEmptyForm())
        setLogoFile(null)
        setLogoInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            name: item.name || '',
            label: item.label || '',
            website_url: item.website_url || '',
            logo_height: String(
                Number.isInteger(item.logo_height)
                    ? item.logo_height
                    : DEFAULT_LOGO_HEIGHT
            ),
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_active: Boolean(item.is_active),
        })
        setLogoFile(null)
        setLogoInputKey((current) => current + 1)
        clearFeedback()

        document
            .getElementById('partners-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    function handleFieldChange(event) {
        const { name, value } = event.target

        if (name === 'is_active') {
            setForm((current) => ({
                ...current,
                is_active: value === 'active',
            }))
            return
        }

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function handleLogoFileChange(event) {
        const selected = event.target.files?.[0] || null

        if (!selected) {
            setLogoFile(null)
            return
        }

        if (
            !selected.type ||
            !ALLOWED_IMAGE_TYPES.includes(selected.type.toLowerCase())
        ) {
            setError('Formato não permitido. Use JPG, JPEG, PNG ou WebP.')
            setLogoFile(null)
            setLogoInputKey((current) => current + 1)
            return
        }

        if (!selected.size) {
            setError('O arquivo de imagem selecionado está vazio.')
            setLogoFile(null)
            setLogoInputKey((current) => current + 1)
            return
        }

        if (selected.size > MAX_IMAGE_SIZE_BYTES) {
            setError('O logotipo deve ter no máximo 10 MB.')
            setLogoFile(null)
            setLogoInputKey((current) => current + 1)
            return
        }

        setError('')
        setLogoFile(selected)
    }

    function clearSelectedLogoFile() {
        setLogoFile(null)
        setLogoInputKey((current) => current + 1)
    }

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedName = form.name.trim()
        const trimmedLabel = form.label.trim()
        const trimmedUrl = form.website_url.trim()

        if (trimmedName.length < 2) {
            setError('Informe o nome do parceiro com pelo menos 2 caracteres.')
            return
        }

        if (trimmedName.length > 120) {
            setError('O nome do parceiro pode ter no máximo 120 caracteres.')
            return
        }

        if (trimmedLabel.length > 120) {
            setError('A legenda pode ter no máximo 120 caracteres.')
            return
        }

        if (trimmedUrl) {
            if (trimmedUrl.length > 500) {
                setError('O website pode ter no máximo 500 caracteres.')
                return
            }

            if (!isSafeHttpUrl(trimmedUrl)) {
                setError(
                    'Informe uma URL válida começando com http:// ou https://.'
                )
                return
            }
        }

        const parsedHeight = Number(form.logo_height)
        if (
            form.logo_height === '' ||
            !Number.isInteger(parsedHeight) ||
            parsedHeight < MIN_LOGO_HEIGHT ||
            parsedHeight > MAX_LOGO_HEIGHT
        ) {
            setError(
                `A altura do logotipo deve ser um número inteiro entre ${MIN_LOGO_HEIGHT} e ${MAX_LOGO_HEIGHT} px.`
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

        if (!editingId && !logoFile) {
            setError('Selecione o logotipo do parceiro para cadastrar.')
            return
        }

        setSaving(true)

        try {
            const payload = {
                name: trimmedName,
                label: trimmedLabel || null,
                website_url: trimmedUrl || null,
                logo_height: parsedHeight,
                display_order: parsedOrder,
                is_active: Boolean(form.is_active),
            }

            if (editingId) {
                const result = await updatePartner(editingId, payload, logoFile)

                if (result?.data) {
                    setPartners((current) =>
                        sortPartners(
                            current.map((item) =>
                                item.id === result.data.id ? result.data : item
                            )
                        )
                    )
                    setBrokenImages((prev) => {
                        const next = { ...prev }
                        delete next[result.data.id]
                        return next
                    })
                }

                const refreshResult = await refreshPartners()
                resetForm()

                const hasWarning = captureCleanupWarning(
                    'Parceiro atualizado — atenção à limpeza do Storage',
                    result?.warning ||
                        (result?.storageCleanup && !result.storageCleanup.ok
                            ? 'Os dados do parceiro foram atualizados, mas a imagem anterior pode permanecer armazenada no Storage.'
                            : null),
                    result?.storageCleanup
                )

                applyPostMutationFeedback({
                    successMessage: 'Parceiro atualizado com sucesso!',
                    refreshFailedMessage:
                        'Os dados do parceiro foram atualizados, mas não foi possível sincronizar a listagem completa com o servidor.',
                    refreshResult,
                    hasStorageWarning: hasWarning,
                })
            } else {
                const created = await createPartner(payload, logoFile)
                const refreshResult = await refreshPartners()

                if (!refreshResult.ok && created?.id) {
                    setPartners((current) =>
                        sortPartners([
                            ...current.filter((item) => item.id !== created.id),
                            created,
                        ])
                    )
                }

                resetForm()

                applyPostMutationFeedback({
                    successMessage: 'Parceiro cadastrado com sucesso!',
                    refreshFailedMessage:
                        'O parceiro foi cadastrado no banco, mas não foi possível sincronizar a listagem completa com o servidor.',
                    refreshResult,
                })
            }
        } catch (err) {
            console.error(err)
            captureErrorWithCleanup(
                err,
                'Não foi possível salvar os dados do parceiro.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function handleToggleActive(item) {
        if (busyPartnerId || saving || deleting) return

        const nextActive = !item.is_active
        clearFeedback()
        setBusyPartnerId(item.id)

        try {
            const updated = await updatePartnerActive(item.id, nextActive)

            if (updated?.id) {
                setPartners((current) =>
                    sortPartners(
                        current.map((entry) =>
                            entry.id === updated.id ? updated : entry
                        )
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    is_active: nextActive,
                }))
            }

            const refreshResult = await refreshPartners()

            applyPostMutationFeedback({
                successMessage: nextActive
                    ? `"${item.name}" foi ativado e ficará visível no site.`
                    : `"${item.name}" foi desativado e ficará oculto no site.`,
                refreshFailedMessage: nextActive
                    ? `"${item.name}" foi ativado no banco, mas não foi possível recarregar a listagem completa.`
                    : `"${item.name}" foi desativado no banco, mas não foi possível recarregar a listagem completa.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(
                err.message ||
                    'Não foi possível alterar a situação do parceiro.'
            )
        } finally {
            setBusyPartnerId(null)
        }
    }

    async function handleSaveInlineOrder(item) {
        if (busyPartnerId || saving || deleting) return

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
        setBusyPartnerId(item.id)

        try {
            const updated = await updatePartnerOrder(item.id, parsed)

            if (updated?.id) {
                setPartners((current) =>
                    sortPartners(
                        current.map((entry) =>
                            entry.id === updated.id ? updated : entry
                        )
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({
                    ...current,
                    display_order: String(parsed),
                }))
            }

            const refreshResult = await refreshPartners()

            applyPostMutationFeedback({
                successMessage: `Ordem de "${item.name}" atualizada para ${parsed}.`,
                refreshFailedMessage: `A ordem de "${item.name}" foi salva no banco, mas não foi possível sincronizar a listagem completa.`,
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível atualizar a ordem de exibição.'
            )
        } finally {
            setBusyPartnerId(null)
        }
    }

    async function handleMovePartner(item, direction) {
        if (busyPartnerId || saving || deleting) return

        const currentIndex = sortedPartners.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= sortedPartners.length
        ) {
            return
        }

        const updates = buildStepMoveOrderUpdates(
            sortedPartners,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyPartnerId(item.id)

        try {
            const updatedRecords = await updatePartnerOrder(updates)

            if (Array.isArray(updatedRecords) && updatedRecords.length) {
                const updatedById = new Map(
                    updatedRecords.map((record) => [record.id, record])
                )
                setPartners((current) =>
                    sortPartners(
                        current.map((entry) =>
                            updatedById.has(entry.id)
                                ? updatedById.get(entry.id)
                                : entry
                        )
                    )
                )

                if (editingId && updatedById.has(editingId)) {
                    const updatedEdited = updatedById.get(editingId)
                    setForm((current) => ({
                        ...current,
                        display_order: String(updatedEdited.display_order ?? 0),
                    }))
                }
            }

            const refreshResult = await refreshPartners()

            applyPostMutationFeedback({
                successMessage: 'Ordem de exibição atualizada com sucesso!',
                refreshFailedMessage:
                    'A nova ordem foi salva no banco, mas não foi possível sincronizar a listagem completa.',
                refreshResult,
            })
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível reordenar os parceiros.')
            const refreshResult = await refreshPartners()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual.'
                )
            }
        } finally {
            setBusyPartnerId(null)
        }
    }

    function openDeleteModal(item) {
        if (saving || busyPartnerId || deleting) return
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
            const result = await deletePartner(item.id)
            const deletedId = result?.deletedId || item.id

            setPartners((current) =>
                current.filter((entry) => entry.id !== deletedId)
            )

            if (editingId === deletedId) {
                resetForm()
            }

            setDeleteTarget(null)

            const refreshResult = await refreshPartners()

            const hasWarning = captureCleanupWarning(
                'Cadastro excluído — atenção à limpeza do Storage',
                result?.warning ||
                    (result?.storageCleanup && !result.storageCleanup.ok
                        ? `O cadastro de "${item.name}" foi excluído, mas o arquivo do logotipo pode continuar armazenado no Storage.`
                        : null),
                result?.storageCleanup
            )

            applyPostMutationFeedback({
                successMessage: `Parceiro "${item.name}" excluído com sucesso!`,
                refreshFailedMessage: `O parceiro "${item.name}" foi excluído do banco, mas não foi possível sincronizar a listagem completa.`,
                refreshResult,
                hasStorageWarning: hasWarning,
            })
        } catch (err) {
            console.error(err)
            setDeleteTarget(null)
            setError(err.message || 'Não foi possível excluir o parceiro.')
        } finally {
            setDeleting(false)
        }
    }

    return (
        <section className="partners-manager">
            <header className="partners-manager__header">
                <div>
                    <span className="partners-manager__eyebrow">
                        MÓDULO EDITORIAL • FASE 2
                    </span>

                    <h1>Apoiadores e Parceiros</h1>

                    <p>
                        Cadastre e gerencie novos apoiadores e parceiros
                        exibidos no site institucional. Os sete parceiros já
                        presentes no site permanecem fixos no código e não
                        precisam ser recadastrados aqui.
                    </p>
                </div>

                <div className="partners-manager__header-actions">
                    <button
                        type="button"
                        className="partners-manager__refresh-button"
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
                        className="partners-manager__new-button"
                        onClick={() => {
                            resetForm()
                            clearFeedback()
                            document
                                .getElementById('partners-editor')
                                ?.scrollIntoView({ behavior: 'smooth' })
                        }}
                    >
                        + Novo parceiro
                    </button>
                </div>
            </header>

            <div className="partners-manager__stats">
                <article className="partners-manager__stat">
                    <span>Novos cadastrados</span>
                    <strong>{partners.length}</strong>
                    <small>Registros gerenciados pelo painel</small>
                </article>

                <article className="partners-manager__stat">
                    <span>Ativos no site</span>
                    <strong>{activeCount}</strong>
                    <small>Exibidos junto aos parceiros fixos</small>
                </article>

                <article className="partners-manager__stat">
                    <span>Inativos</span>
                    <strong>{inactiveCount}</strong>
                    <small>Ocultos na página pública</small>
                </article>
            </div>

            {error && (
                <div
                    className="partners-manager__message partners-manager__message--error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {storageWarning && (
                <div className="partners-manager__warning-box" role="alert">
                    <div className="partners-manager__warning-top">
                        <div className="partners-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>{storageWarning.title}</strong>
                        </div>
                        <button
                            type="button"
                            className="partners-manager__warning-dismiss"
                            onClick={() => setStorageWarning(null)}
                            aria-label="Dispensar aviso de limpeza do Storage"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="partners-manager__warning-text">
                        {storageWarning.message}
                    </p>

                    {storageWarning.pendingPaths.length > 0 && (
                        <div className="partners-manager__warning-paths">
                            <span>
                                Caminhos pendentes no bucket{' '}
                                <code>site-media</code>:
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
                <div className="partners-manager__warning-box" role="alert">
                    <div className="partners-manager__warning-top">
                        <div className="partners-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>
                                Alteração salva — falha ao atualizar a listagem
                            </strong>
                        </div>
                        <button
                            type="button"
                            className="partners-manager__warning-dismiss"
                            onClick={() => setRefreshWarning('')}
                            aria-label="Dispensar aviso de atualização da listagem"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="partners-manager__warning-text">
                        {refreshWarning}
                    </p>

                    <div>
                        <button
                            type="button"
                            className="partners-manager__cancel"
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
                    className="partners-manager__message partners-manager__message--success"
                    role="status"
                >
                    {success}
                </div>
            )}

            <section className="partners-manager__editor" id="partners-editor">
                <div className="partners-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar parceiro'
                                : 'Cadastrar novo parceiro'}
                        </h2>
                        <p>
                            {editingId
                                ? 'Atualize os dados do parceiro. Se não selecionar um novo logotipo, o arquivo atual será mantido.'
                                : 'Preencha os dados abaixo e envie o logotipo com fundo transparente ou limpo.'}
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="partners-manager__cancel"
                            onClick={() => {
                                resetForm()
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="partners-manager__editor-layout">
                        <div className="partners-manager__form-grid">
                            <label className="partners-manager__field partners-manager__field--full">
                                <span>Nome do parceiro *</span>
                                <input
                                    name="name"
                                    value={form.name}
                                    onChange={handleFieldChange}
                                    placeholder="Digite o nome da instituição ou marca"
                                    maxLength={120}
                                    required
                                />
                            </label>

                            <label className="partners-manager__field">
                                <span>Legenda (opcional)</span>
                                <input
                                    name="label"
                                    value={form.label}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Apoio institucional, Parceria técnica"
                                    maxLength={120}
                                />
                            </label>

                            <label className="partners-manager__field">
                                <span>Website (opcional)</span>
                                <input
                                    type="url"
                                    name="website_url"
                                    value={form.website_url}
                                    onChange={handleFieldChange}
                                    placeholder="https://exemplo.org.br"
                                    maxLength={500}
                                />
                            </label>

                            <label className="partners-manager__field">
                                <span>Altura do logotipo (px) *</span>
                                <input
                                    type="number"
                                    name="logo_height"
                                    min={MIN_LOGO_HEIGHT}
                                    max={MAX_LOGO_HEIGHT}
                                    step="1"
                                    value={form.logo_height}
                                    onChange={handleFieldChange}
                                    required
                                />
                                <small>
                                    Inteiro entre {MIN_LOGO_HEIGHT} e{' '}
                                    {MAX_LOGO_HEIGHT} px (padrão{' '}
                                    {DEFAULT_LOGO_HEIGHT} px).
                                </small>
                            </label>

                            <label className="partners-manager__field">
                                <span>Ordem de exibição *</span>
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
                                    Número inteiro maior ou igual a 0. Menores
                                    aparecem primeiro.
                                </small>
                            </label>

                            <label className="partners-manager__field partners-manager__field--full">
                                <span>Situação *</span>
                                <select
                                    name="is_active"
                                    value={
                                        form.is_active ? 'active' : 'inactive'
                                    }
                                    onChange={handleFieldChange}
                                    required
                                >
                                    <option value="active">
                                        Ativo (exibido no site)
                                    </option>
                                    <option value="inactive">
                                        Inativo (oculto no site)
                                    </option>
                                </select>
                            </label>

                            <div className="partners-manager__field partners-manager__field--full">
                                <label
                                    htmlFor="partner-logo-input"
                                    className="partners-manager__field-label"
                                >
                                    Logotipo{' '}
                                    {editingId
                                        ? '(opcional — selecionar novo arquivo substitui o logotipo atual)'
                                        : '*'}
                                </label>
                                <input
                                    id="partner-logo-input"
                                    key={logoInputKey}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleLogoFileChange}
                                    required={!editingId}
                                />
                                <small>
                                    Aceita JPG, JPEG, PNG ou WebP (máx. 10 MB).
                                    O logotipo será convertido automaticamente
                                    para WebP preservando a transparência
                                    original, limitado a 1000×600 px e sem
                                    criação de miniaturas.
                                </small>

                                {logoFile && (
                                    <div className="partners-manager__file-pill">
                                        <span>
                                            Arquivo selecionado:{' '}
                                            <strong>{logoFile.name}</strong>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={clearSelectedLogoFile}
                                            disabled={saving}
                                        >
                                            Remover seleção
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <aside
                            className="partners-manager__preview-panel"
                            aria-label="Pré-visualização do logotipo"
                        >
                            <div className="partners-manager__preview-top">
                                <span className="partners-manager__preview-label">
                                    Pré-visualização do logotipo
                                </span>
                                <div
                                    className="partners-manager__surface-toggle"
                                    role="group"
                                    aria-label="Fundo da pré-visualização"
                                >
                                    <button
                                        type="button"
                                        className={`partners-manager__surface-btn${
                                            previewSurface === 'light'
                                                ? ' partners-manager__surface-btn--active'
                                                : ''
                                        }`}
                                        onClick={() =>
                                            setPreviewSurface('light')
                                        }
                                    >
                                        Claro
                                    </button>
                                    <button
                                        type="button"
                                        className={`partners-manager__surface-btn${
                                            previewSurface === 'checker'
                                                ? ' partners-manager__surface-btn--active'
                                                : ''
                                        }`}
                                        onClick={() =>
                                            setPreviewSurface('checker')
                                        }
                                    >
                                        Transparência
                                    </button>
                                </div>
                            </div>

                            <div className="partners-manager__preview-card">
                                <div
                                    className={`partners-manager__preview-stage partners-manager__preview-stage--${previewSurface}`}
                                >
                                    {activePreviewUrl ? (
                                        <img
                                            src={activePreviewUrl}
                                            alt={
                                                form.name.trim()
                                                    ? `Prévia do logotipo de ${form.name.trim()}`
                                                    : 'Prévia do logotipo do parceiro'
                                            }
                                            className="partners-manager__preview-logo"
                                            style={{
                                                height: `${previewHeightValue}px`,
                                            }}
                                        />
                                    ) : (
                                        <div className="partners-manager__preview-empty">
                                            <ImagePlaceholderIcon />
                                            <span>
                                                Selecione um logotipo para
                                                visualizar
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="partners-manager__preview-meta">
                                    <strong className="partners-manager__preview-name">
                                        {form.name.trim() || 'Nome do parceiro'}
                                    </strong>

                                    {form.label.trim() && (
                                        <span className="partners-manager__preview-caption">
                                            {form.label.trim()}
                                        </span>
                                    )}

                                    <div className="partners-manager__preview-chips">
                                        <span>
                                            Altura: {previewHeightValue}px
                                        </span>
                                        <span>
                                            Ordem:{' '}
                                            {form.display_order !== ''
                                                ? form.display_order
                                                : '0'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="partners-manager__height-control">
                                <div className="partners-manager__slider-header">
                                    <label htmlFor="partner-height-slider">
                                        Ajuste rápido de altura
                                    </label>
                                    <strong>{previewHeightValue} px</strong>
                                </div>
                                <input
                                    id="partner-height-slider"
                                    type="range"
                                    min={MIN_LOGO_HEIGHT}
                                    max={MAX_LOGO_HEIGHT}
                                    step="1"
                                    value={previewHeightValue}
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            logo_height: event.target.value,
                                        }))
                                    }
                                />
                                <div className="partners-manager__slider-scale">
                                    <span>{MIN_LOGO_HEIGHT}px</span>
                                    <span>Padrão ({DEFAULT_LOGO_HEIGHT}px)</span>
                                    <span>{MAX_LOGO_HEIGHT}px</span>
                                </div>
                            </div>
                        </aside>
                    </div>

                    <div className="partners-manager__form-actions">
                        <button
                            type="submit"
                            className="partners-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar parceiro'}
                        </button>

                        <button
                            type="button"
                            className="partners-manager__cancel"
                            onClick={() => {
                                resetForm()
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="partners-manager__listing">
                <div className="partners-manager__section-heading">
                    <div>
                        <h2>Parceiros cadastrados</h2>
                        <p>
                            Ordenados pelo campo <code>display_order</code> e
                            pela data de criação. Inclui registros ativos e
                            inativos.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="partners-manager__cancel partners-manager__inline-refresh"
                        onClick={handleManualRefresh}
                        disabled={refreshing || loading}
                    >
                        <RefreshIcon />
                        <span>
                            {refreshing ? 'Atualizando...' : 'Atualizar'}
                        </span>
                    </button>
                </div>

                <div className="partners-manager__filters">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por nome, legenda ou website..."
                    />

                    <select
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filtrar por situação"
                    >
                        <option value="all">Ativos e inativos</option>
                        <option value="active">Somente ativos</option>
                        <option value="inactive">Somente inativos</option>
                    </select>
                </div>

                {loading ? (
                    <p className="partners-manager__empty">
                        Carregando apoiadores e parceiros...
                    </p>
                ) : partners.length === 0 ? (
                    <div className="partners-manager__empty-state">
                        <strong>Nenhum novo parceiro cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para cadastrar o primeiro
                            apoiador ou parceiro adicional. Os sete parceiros
                            fixos do site já permanecem publicados
                            automaticamente.
                        </p>
                    </div>
                ) : filteredPartners.length === 0 ? (
                    <p className="partners-manager__empty">
                        Nenhum parceiro encontrado com os filtros aplicados.
                    </p>
                ) : (
                    <div className="partners-manager__list">
                        {filteredPartners.map((item) => {
                            const logoUrl = getPartnerImageUrl(item.image_path)
                            const showLogo =
                                Boolean(logoUrl) && !brokenImages[item.id]
                            const isItemBusy = busyPartnerId === item.id
                            const hasSafeWebsite = isSafeHttpUrl(
                                item.website_url
                            )
                            const configuredHeight = Number.isInteger(
                                item.logo_height
                            )
                                ? item.logo_height
                                : DEFAULT_LOGO_HEIGHT

                            const indexInAll = sortedPartners.findIndex(
                                (entry) => entry.id === item.id
                            )
                            const isFirst = indexInAll <= 0
                            const isLast =
                                indexInAll < 0 ||
                                indexInAll >= sortedPartners.length - 1

                            const draftOrderValue =
                                orderDrafts[item.id] !== undefined
                                    ? orderDrafts[item.id]
                                    : String(item.display_order ?? 0)
                            const orderChanged =
                                draftOrderValue !==
                                String(item.display_order ?? 0)

                            return (
                                <article
                                    key={item.id}
                                    className={`partners-manager__item${
                                        item.is_active
                                            ? ''
                                            : ' partners-manager__item--inactive'
                                    }${
                                        editingId === item.id
                                            ? ' partners-manager__item--editing'
                                            : ''
                                    }`}
                                >
                                    <div className="partners-manager__logo-box">
                                        {showLogo ? (
                                            <img
                                                src={logoUrl}
                                                alt={`Logotipo de ${item.name}`}
                                                className="partners-manager__logo-img"
                                                style={{
                                                    maxHeight: `${Math.min(
                                                        configuredHeight,
                                                        74
                                                    )}px`,
                                                }}
                                                loading="lazy"
                                                onError={() =>
                                                    setBrokenImages((prev) => ({
                                                        ...prev,
                                                        [item.id]: true,
                                                    }))
                                                }
                                            />
                                        ) : (
                                            <div className="partners-manager__logo-empty">
                                                <ImagePlaceholderIcon />
                                                <span>Sem prévia</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="partners-manager__item-content">
                                        <div className="partners-manager__item-meta">
                                            <span
                                                className={
                                                    item.is_active
                                                        ? 'partners-manager__status partners-manager__status--active'
                                                        : 'partners-manager__status partners-manager__status--inactive'
                                                }
                                            >
                                                {item.is_active
                                                    ? 'Ativo'
                                                    : 'Inativo'}
                                            </span>

                                            <span className="partners-manager__chip">
                                                Ordem: {item.display_order ?? 0}
                                            </span>

                                            <span className="partners-manager__chip">
                                                Altura: {configuredHeight}px
                                            </span>
                                        </div>

                                        <h3 className="partners-manager__item-name">
                                            {item.name}
                                        </h3>

                                        {item.label && (
                                            <p className="partners-manager__item-label">
                                                {item.label}
                                            </p>
                                        )}

                                        {hasSafeWebsite && (
                                            <a
                                                href={item.website_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="partners-manager__item-link"
                                            >
                                                <span>{item.website_url}</span>
                                                <ExternalLinkIcon />
                                            </a>
                                        )}

                                        <div className="partners-manager__item-controls">
                                            <div className="partners-manager__item-actions">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        startEditing(item)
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
                                                        item.is_active
                                                            ? undefined
                                                            : 'partners-manager__action-activate'
                                                    }
                                                    onClick={() =>
                                                        handleToggleActive(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        deleting
                                                    }
                                                >
                                                    {isItemBusy
                                                        ? item.is_active
                                                            ? 'Desativando...'
                                                            : 'Ativando...'
                                                        : item.is_active
                                                            ? 'Desativar'
                                                            : 'Ativar'}
                                                </button>

                                                <button
                                                    type="button"
                                                    className="partners-manager__delete"
                                                    onClick={() =>
                                                        openDeleteModal(item)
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
                                                className="partners-manager__order-controls"
                                                aria-label={`Controles de ordem de ${item.name}`}
                                            >
                                                <button
                                                    type="button"
                                                    className="partners-manager__order-arrow"
                                                    onClick={() =>
                                                        handleMovePartner(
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
                                                    title="Mover para cima"
                                                    aria-label={`Mover ${item.name} para cima`}
                                                >
                                                    <ArrowUpIcon />
                                                </button>

                                                <button
                                                    type="button"
                                                    className="partners-manager__order-arrow"
                                                    onClick={() =>
                                                        handleMovePartner(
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
                                                    title="Mover para baixo"
                                                    aria-label={`Mover ${item.name} para baixo`}
                                                >
                                                    <ArrowDownIcon />
                                                </button>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    className="partners-manager__order-input"
                                                    value={draftOrderValue}
                                                    onChange={(event) =>
                                                        setOrderDrafts(
                                                            (prev) => ({
                                                                ...prev,
                                                                [item.id]:
                                                                    event.target
                                                                        .value,
                                                            })
                                                        )
                                                    }
                                                    onKeyDown={(event) => {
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
                                                    aria-label={`Número da ordem de ${item.name}`}
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        deleting
                                                    }
                                                />

                                                {orderChanged && (
                                                    <button
                                                        type="button"
                                                        className="partners-manager__order-save"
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
            </section>

            {deleteTarget && (
                <div
                    className="partners-manager__modal-backdrop"
                    onClick={closeDeleteModal}
                >
                    <div
                        className="partners-manager__modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-partner-modal-title"
                        aria-describedby="delete-partner-modal-desc"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div
                            className="partners-manager__modal-accent"
                            aria-hidden="true"
                        />

                        <div className="partners-manager__modal-top">
                            <div className="partners-manager__modal-icon">
                                <TrashAlertIcon />
                            </div>

                            <button
                                type="button"
                                className="partners-manager__modal-close"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                                aria-label="Fechar janela de confirmação"
                            >
                                <ModalCloseIcon />
                            </button>
                        </div>

                        <div className="partners-manager__modal-body">
                            <span className="partners-manager__modal-eyebrow">
                                Confirmar exclusão
                            </span>
                            <h3
                                id="delete-partner-modal-title"
                                className="partners-manager__modal-title"
                            >
                                Deseja excluir este parceiro?
                            </h3>
                            <p
                                id="delete-partner-modal-desc"
                                className="partners-manager__modal-desc"
                            >
                                Essa ação remove definitivamente o registro do
                                banco de dados e o logotipo associado no Storage
                                e não poderá ser desfeita.
                            </p>

                            <div className="partners-manager__modal-preview">
                                <strong>{deleteTarget.name}</strong>
                                {deleteTarget.label && (
                                    <span>{deleteTarget.label}</span>
                                )}
                                {deleteTarget.website_url && (
                                    <span>{deleteTarget.website_url}</span>
                                )}
                            </div>
                        </div>

                        <div className="partners-manager__modal-actions">
                            <button
                                ref={cancelDeleteButtonRef}
                                type="button"
                                className="partners-manager__modal-btn partners-manager__modal-btn--cancel"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                            >
                                Não
                            </button>

                            <button
                                type="button"
                                className="partners-manager__modal-btn partners-manager__modal-btn--danger"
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
