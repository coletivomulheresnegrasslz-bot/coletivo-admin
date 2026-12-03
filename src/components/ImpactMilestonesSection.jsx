import { useEffect, useMemo, useState } from 'react'
import {
    ALLOWED_MILESTONE_ICONS,
    DEFAULT_MILESTONE_PERIOD,
    createImpactMilestone,
    deleteImpactMilestone,
    getImpactMilestones,
    updateImpactMilestone,
    updateImpactMilestoneActive,
    updateImpactMilestonesOrder,
} from '../lib/impactMilestonesService'

const ICON_LABELS = {
    smartphone: 'Smartphone',
    globe: 'Globo / Site',
    'file-text': 'Documento / PDF',
    'book-open': 'Livro / Guia',
    award: 'Prêmio / Selo',
    sparkles: 'Destaque',
}

function createEmptyForm(defaultOrder = '1') {
    return {
        tag: '',
        title: '',
        icon_key: 'smartphone',
        action_url: '',
        action_label: '',
        download_path: '',
        period: DEFAULT_MILESTONE_PERIOD,
        display_order: String(defaultOrder),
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

function MilestoneSvgIcon({ iconKey, size = 20 }) {
    switch (iconKey) {
        case 'smartphone':
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                    <path d="M12 18h.01" />
                </svg>
            )
        case 'globe':
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                    <path d="M2 12h20" />
                </svg>
            )
        case 'file-text':
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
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
        case 'book-open':
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M12 7v14" />
                    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
                </svg>
            )
        case 'award':
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" />
                    <circle cx="12" cy="8" r="6" />
                </svg>
            )
        default:
            return (
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                    <path d="M20 3v4" />
                    <path d="M22 5h-4" />
                </svg>
            )
    }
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

export default function ImpactMilestonesSection({
    helpers,
    confirmBusy,
    onRequestConfirm,
    onSummaryChange,
}) {
    const {
        sortItems,
        buildOrderMoveUpdates,
        getNextDisplayOrder,
        renderFeedbackBanners,
        renderFilterBar,
        renderOrderControls,
    } = helpers

    const [milestones, setMilestones] = useState([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [refreshWarning, setRefreshWarning] = useState('')

    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(() => createEmptyForm('1'))
    const [orderDrafts, setOrderDrafts] = useState({})

    useEffect(() => {
        let active = true

        async function initialize() {
            try {
                const data = await getImpactMilestones({
                    includeInactive: true,
                })
                if (!active) return
                const list = sortItems(data || [])
                setMilestones(list)
                setForm(createEmptyForm(getNextDisplayOrder(list)))
            } catch (err) {
                console.error(err)
                if (active) {
                    setError(
                        'Não foi possível carregar os marcos e lançamentos.'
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
    }, [sortItems, getNextDisplayOrder])

    const sortedMilestones = useMemo(
        () => sortItems(milestones),
        [milestones, sortItems]
    )

    useEffect(() => {
        if (loading) return
        const activeCount = milestones.filter((item) => item.is_active).length
        const withActionCount = milestones.filter(
            (item) => item.action_url || item.download_path
        ).length
        onSummaryChange('marcos', {
            total: milestones.length,
            active: activeCount,
            extra:
                withActionCount > 0 ? `${withActionCount} com link/arquivo` : '',
            loaded: true,
        })
    }, [milestones, loading, onSummaryChange])

    const filteredMilestones = useMemo(() => {
        const searchText = search.toLowerCase().trim()

        return sortedMilestones.filter((item) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'active' && item.is_active) ||
                (statusFilter === 'inactive' && !item.is_active)

            const matchesSearch =
                !searchText ||
                (item.tag || '').toLowerCase().includes(searchText) ||
                (item.title || '').toLowerCase().includes(searchText) ||
                (item.period || '').toLowerCase().includes(searchText) ||
                (item.action_label || '').toLowerCase().includes(searchText) ||
                (item.download_path || '').toLowerCase().includes(searchText)

            return matchesStatus && matchesSearch
        })
    }, [sortedMilestones, search, statusFilter])

    function clearFeedback() {
        setError('')
        setSuccess('')
        setRefreshWarning('')
    }

    async function refreshMilestones() {
        try {
            const data = await getImpactMilestones({ includeInactive: true })
            const list = sortItems(data || [])
            setMilestones(list)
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
            const result = await refreshMilestones()
            if (!result.ok) {
                setError(
                    'Não foi possível atualizar a listagem de marcos e lançamentos. Tente novamente.'
                )
            }
        } finally {
            setRefreshing(false)
        }
    }

    function resetForm(nextList = milestones) {
        setEditingId(null)
        setForm(createEmptyForm(getNextDisplayOrder(nextList)))
    }

    function startEditing(item) {
        setEditingId(item.id)
        setForm({
            tag: item.tag || '',
            title: item.title || '',
            icon_key: ALLOWED_MILESTONE_ICONS.includes(item.icon_key)
                ? item.icon_key
                : 'sparkles',
            action_url: item.action_url || '',
            action_label: item.action_label || '',
            download_path: item.download_path || '',
            period: item.period || DEFAULT_MILESTONE_PERIOD,
            display_order: String(
                Number.isInteger(item.display_order) ? item.display_order : 0
            ),
            is_active: Boolean(item.is_active),
        })
        clearFeedback()

        document
            .getElementById('impact-milestones-editor')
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

    async function handleSubmit(event) {
        event.preventDefault()
        clearFeedback()

        const trimmedTag = form.tag.trim()
        const trimmedTitle = form.title.trim()
        const trimmedActionUrl = form.action_url.trim()
        const trimmedActionLabel = form.action_label.trim()
        const trimmedDownloadPath = form.download_path.trim()
        const trimmedPeriod = form.period.trim() || DEFAULT_MILESTONE_PERIOD

        if (trimmedTag.length < 2) {
            setError('Informe a tag/categoria com pelo menos 2 caracteres.')
            return
        }

        if (trimmedTitle.length < 3) {
            setError('Informe o título do marco com pelo menos 3 caracteres.')
            return
        }

        if (!ALLOWED_MILESTONE_ICONS.includes(form.icon_key)) {
            setError('Selecione um ícone válido para o marco.')
            return
        }

        if (trimmedActionUrl && !isSafeHttpUrl(trimmedActionUrl)) {
            setError(
                'Informe uma URL de ação válida começando com http:// ou https://.'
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

        setSaving(true)

        try {
            const payload = {
                tag: trimmedTag,
                title: trimmedTitle,
                icon_key: form.icon_key,
                action_url: trimmedActionUrl || null,
                action_label: trimmedActionLabel || null,
                download_path: trimmedDownloadPath || null,
                period: trimmedPeriod,
                display_order: parsedOrder,
                is_active: Boolean(form.is_active),
            }

            if (editingId) {
                const updated = await updateImpactMilestone(editingId, payload)
                const refreshResult = await refreshMilestones()

                if (!refreshResult.ok && updated?.id) {
                    setMilestones((current) =>
                        sortItems(
                            current.map((item) =>
                                item.id === updated.id ? updated : item
                            )
                        )
                    )
                }

                resetForm(refreshResult.ok ? refreshResult.list : milestones)

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'O marco foi atualizado no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else {
                    setSuccess('Marco atualizado com sucesso!')
                }
            } else {
                const created = await createImpactMilestone(payload)
                const refreshResult = await refreshMilestones()

                if (!refreshResult.ok && created?.id) {
                    setMilestones((current) =>
                        sortItems([
                            ...current.filter((item) => item.id !== created.id),
                            created,
                        ])
                    )
                }

                resetForm(refreshResult.ok ? refreshResult.list : milestones)

                if (!refreshResult.ok) {
                    setRefreshWarning(
                        'O marco foi cadastrado no banco, mas não foi possível sincronizar a listagem completa.'
                    )
                } else {
                    setSuccess('Marco cadastrado com sucesso!')
                }
            }
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível salvar o marco.')
        } finally {
            setSaving(false)
        }
    }

    async function handleToggleActive(item) {
        if (busyId || saving || confirmBusy) return

        const nextActive = !item.is_active
        clearFeedback()
        setBusyId(item.id)

        try {
            const updated = await updateImpactMilestoneActive(
                item.id,
                nextActive
            )

            if (updated?.id) {
                setMilestones((current) =>
                    sortItems(
                        current.map((entry) =>
                            entry.id === updated.id ? updated : entry
                        )
                    )
                )
            }

            if (editingId === item.id) {
                setForm((current) => ({ ...current, is_active: nextActive }))
            }

            const refreshResult = await refreshMilestones()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    nextActive
                        ? `"${item.tag}" foi ativado no banco, mas não foi possível recarregar a listagem completa.`
                        : `"${item.tag}" foi desativado no banco, mas não foi possível recarregar a listagem completa.`
                )
            } else {
                setSuccess(
                    nextActive
                        ? `Marco "${item.tag}" ativado com sucesso!`
                        : `Marco "${item.tag}" desativado com sucesso.`
                )
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível alterar a situação do marco.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleSaveInlineOrder(item) {
        if (busyId || saving || confirmBusy) return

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
        setBusyId(item.id)

        try {
            const updated = await updateImpactMilestonesOrder(item.id, parsed)

            if (updated?.id) {
                setMilestones((current) =>
                    sortItems(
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

            const refreshResult = await refreshMilestones()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    `A nova ordem (${parsed}) do marco foi salva no banco, mas não foi possível recarregar a listagem.`
                )
            } else {
                setSuccess(`Ordem do marco atualizada para ${parsed}.`)
            }
        } catch (err) {
            console.error(err)
            setError(
                err.message || 'Não foi possível atualizar a ordem do marco.'
            )
        } finally {
            setBusyId(null)
        }
    }

    async function handleMoveMilestone(item, direction) {
        if (busyId || saving || confirmBusy) return

        const currentIndex = sortedMilestones.findIndex(
            (entry) => entry.id === item.id
        )
        const targetIndex = currentIndex + direction

        if (
            currentIndex < 0 ||
            targetIndex < 0 ||
            targetIndex >= sortedMilestones.length
        ) {
            return
        }

        const updates = buildOrderMoveUpdates(
            sortedMilestones,
            currentIndex,
            targetIndex
        )

        if (!updates.length) return

        clearFeedback()
        setBusyId(item.id)

        try {
            const updatedRecords = await updateImpactMilestonesOrder(updates)

            if (Array.isArray(updatedRecords) && updatedRecords.length) {
                const updatedById = new Map(
                    updatedRecords.map((record) => [record.id, record])
                )
                setMilestones((current) =>
                    sortItems(
                        current.map((entry) =>
                            updatedById.has(entry.id)
                                ? updatedById.get(entry.id)
                                : entry
                        )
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

            const refreshResult = await refreshMilestones()

            if (!refreshResult.ok) {
                setRefreshWarning(
                    'A nova ordenação foi salva no banco, mas não foi possível sincronizar a listagem completa.'
                )
            } else {
                setSuccess('Ordem dos marcos atualizada com sucesso!')
            }
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível reordenar os marcos.')
            const refreshResult = await refreshMilestones()
            if (!refreshResult.ok) {
                setRefreshWarning(
                    'Além do erro ao reordenar, não foi possível recarregar a listagem atual.'
                )
            }
        } finally {
            setBusyId(null)
        }
    }

    function requestDelete(item) {
        if (busyId || saving || confirmBusy) return

        onRequestConfirm({
            variant: 'danger',
            eyebrow: 'Confirmar exclusão',
            title: 'Deseja excluir este marco institucional?',
            description:
                'Essa ação remove definitivamente o registro do banco de dados e não poderá ser desfeita. Arquivos locais referenciados no site não são alterados.',
            previewTitle: item.title,
            previewSubtitle: item.tag,
            previewMeta: `Período: ${item.period || DEFAULT_MILESTONE_PERIOD}`,
            confirmLabel: 'Sim, excluir',
            busyLabel: 'Excluindo...',
            cancelLabel: 'Não',
            iconType: 'trash',
            onConfirm: async () => {
                clearFeedback()
                try {
                    const result = await deleteImpactMilestone(item.id)
                    const deletedId = result?.deletedId || item.id
                    const remaining = milestones.filter(
                        (entry) => entry.id !== deletedId
                    )
                    setMilestones(remaining)

                    if (editingId === deletedId) {
                        resetForm(remaining)
                    }

                    const refreshResult = await refreshMilestones()

                    if (!refreshResult.ok) {
                        setRefreshWarning(
                            'O marco foi excluído do banco, mas não foi possível recarregar a listagem completa.'
                        )
                    } else {
                        setSuccess('Marco excluído com sucesso!')
                    }
                } catch (err) {
                    console.error(err)
                    setError(err.message || 'Não foi possível excluir o marco.')
                }
            },
        })
    }

    return (
        <div>
            {renderFeedbackBanners({
                error,
                storageWarning: null,
                onDismissStorageWarning: () => {},
                refreshWarning,
                onDismissRefreshWarning: () => setRefreshWarning(''),
                onRetryRefresh: handleManualRefresh,
                refreshing,
                success,
            })}

            <section
                className="impact-manager__editor"
                id="impact-milestones-editor"
            >
                <div className="impact-manager__section-heading">
                    <div>
                        <h2>
                            {editingId
                                ? 'Editar marco ou lançamento'
                                : 'Novo marco ou lançamento'}
                        </h2>
                        <p>
                            Registre entregas institucionais, publicações e
                            lançamentos do Coletivo.
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(milestones)
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="impact-manager__editor-layout">
                        <div className="impact-manager__form-grid">
                            <label className="impact-manager__field">
                                <span>Tag / Categoria *</span>
                                <input
                                    name="tag"
                                    value={form.tag}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: Tecnologia & Proteção, Justiça Climática"
                                    maxLength={100}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>Ícone (icon_key) *</span>
                                <select
                                    name="icon_key"
                                    value={form.icon_key}
                                    onChange={handleFieldChange}
                                    required
                                >
                                    {ALLOWED_MILESTONE_ICONS.map((iconKey) => (
                                        <option key={iconKey} value={iconKey}>
                                            {ICON_LABELS[iconKey] || iconKey} (
                                            {iconKey})
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>Título do marco *</span>
                                <textarea
                                    name="title"
                                    rows={3}
                                    value={form.title}
                                    onChange={handleFieldChange}
                                    placeholder="Descreva o lançamento ou marco institucional..."
                                    maxLength={360}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
                                <span>URL de ação (opcional)</span>
                                <input
                                    type="url"
                                    name="action_url"
                                    value={form.action_url}
                                    onChange={handleFieldChange}
                                    placeholder="https://..."
                                    maxLength={500}
                                />
                                <small>
                                    Somente links externos com http:// ou
                                    https://.
                                </small>
                            </label>

                            <label className="impact-manager__field">
                                <span>Rótulo do botão (opcional)</span>
                                <input
                                    name="action_label"
                                    value={form.action_label}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: ACESSAR PROJETO, BAIXAR CARTILHA (PDF)"
                                    maxLength={80}
                                />
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
                                <span>
                                    Caminho de arquivo local no site
                                    (download_path — opcional)
                                </span>
                                <input
                                    name="download_path"
                                    value={form.download_path}
                                    onChange={handleFieldChange}
                                    placeholder="Ex.: src/assets/CartilhaLAB.pdf"
                                    maxLength={240}
                                />
                                <small>
                                    Referência textual a um arquivo já existente
                                    no código do site institucional (por
                                    exemplo,{' '}
                                    <code>src/assets/CartilhaLAB.pdf</code>).
                                    Este campo não faz upload de PDF para o
                                    Supabase Storage.
                                </small>
                            </label>

                            <label className="impact-manager__field">
                                <span>Período de referência *</span>
                                <input
                                    name="period"
                                    value={form.period}
                                    onChange={handleFieldChange}
                                    placeholder={DEFAULT_MILESTONE_PERIOD}
                                    maxLength={40}
                                    required
                                />
                            </label>

                            <label className="impact-manager__field">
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
                            </label>

                            <label className="impact-manager__field impact-manager__field--full">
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
                        </div>

                        <aside
                            className="impact-manager__preview-panel"
                            aria-label="Prévia do ícone e do cartão de marco"
                        >
                            <span className="impact-manager__preview-label">
                                Ícones disponíveis (SVG)
                            </span>

                            <div className="impact-manager__icon-grid">
                                {ALLOWED_MILESTONE_ICONS.map((iconKey) => (
                                    <button
                                        key={iconKey}
                                        type="button"
                                        className={`impact-manager__icon-option${
                                            form.icon_key === iconKey
                                                ? ' impact-manager__icon-option--active'
                                                : ''
                                        }`}
                                        onClick={() =>
                                            setForm((current) => ({
                                                ...current,
                                                icon_key: iconKey,
                                            }))
                                        }
                                        aria-pressed={form.icon_key === iconKey}
                                    >
                                        <MilestoneSvgIcon
                                            iconKey={iconKey}
                                            size={18}
                                        />
                                        <span>{iconKey}</span>
                                    </button>
                                ))}
                            </div>

                            <span className="impact-manager__preview-label">
                                Prévia do cartão
                            </span>

                            <div className="impact-manager__preview-card">
                                <div className="impact-manager__milestone-preview">
                                    <div className="impact-manager__item-meta">
                                        <div className="impact-manager__milestone-icon-badge">
                                            <MilestoneSvgIcon
                                                iconKey={form.icon_key}
                                                size={20}
                                            />
                                        </div>
                                        <div>
                                            <span className="impact-manager__stat-preview-axis">
                                                {form.tag.trim() ||
                                                    'Categoria do marco'}
                                            </span>
                                            <div className="impact-manager__item-sub">
                                                {form.period.trim() ||
                                                    DEFAULT_MILESTONE_PERIOD}
                                            </div>
                                        </div>
                                    </div>

                                    <h3 className="impact-manager__milestone-preview-title">
                                        {form.title.trim() ||
                                            'Título do marco ou lançamento institucional'}
                                    </h3>

                                    {(form.action_label.trim() ||
                                        form.action_url.trim() ||
                                        form.download_path.trim()) && (
                                        <div className="impact-manager__item-meta">
                                            {form.action_label.trim() && (
                                                <span className="impact-manager__chip impact-manager__chip--accent">
                                                    {form.action_label.trim()}
                                                </span>
                                            )}
                                            {form.download_path.trim() && (
                                                <span className="impact-manager__chip">
                                                    Ref. local
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </aside>
                    </div>

                    <div className="impact-manager__form-actions">
                        <button
                            type="submit"
                            className="impact-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar marco'}
                        </button>

                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={() => {
                                resetForm(milestones)
                                clearFeedback()
                            }}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="impact-manager__listing">
                <div className="impact-manager__section-heading">
                    <div>
                        <h2>Marcos e lançamentos cadastrados</h2>
                        <p>
                            Ordenados pela sequência de exibição, incluindo
                            ativos e inativos.
                        </p>
                    </div>

                    <div className="impact-manager__section-actions">
                        <button
                            type="button"
                            className="impact-manager__cancel impact-manager__inline-refresh"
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
                    </div>
                </div>

                {renderFilterBar({
                    search,
                    onSearchChange: setSearch,
                    searchPlaceholder:
                        'Buscar por tag, título, período ou referência...',
                    statusFilter,
                    onStatusFilterChange: setStatusFilter,
                })}

                {loading ? (
                    <p className="impact-manager__empty">
                        Carregando marcos e lançamentos...
                    </p>
                ) : milestones.length === 0 ? (
                    <div className="impact-manager__empty-state">
                        <strong>Nenhum marco cadastrado ainda.</strong>
                        <p>
                            Utilize o formulário acima para registrar o primeiro
                            marco ou lançamento institucional.
                        </p>
                    </div>
                ) : filteredMilestones.length === 0 ? (
                    <p className="impact-manager__empty">
                        Nenhum marco encontrado com os filtros aplicados.
                    </p>
                ) : (
                    <div className="impact-manager__list">
                        {filteredMilestones.map((item) => {
                            const isItemBusy = busyId === item.id
                            const hasSafeUrl = isSafeHttpUrl(item.action_url)
                            const indexInAll = sortedMilestones.findIndex(
                                (entry) => entry.id === item.id
                            )
                            const isFirst = indexInAll <= 0
                            const isLast =
                                indexInAll < 0 ||
                                indexInAll >= sortedMilestones.length - 1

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
                                    className={`impact-manager__item${
                                        item.is_active
                                            ? ''
                                            : ' impact-manager__item--inactive'
                                    }${
                                        editingId === item.id
                                            ? ' impact-manager__item--editing'
                                            : ''
                                    }`}
                                >
                                    <div className="impact-manager__milestone-icon-badge">
                                        <MilestoneSvgIcon
                                            iconKey={item.icon_key}
                                            size={20}
                                        />
                                    </div>

                                    <div className="impact-manager__item-content">
                                        <div className="impact-manager__item-meta">
                                            <span
                                                className={
                                                    item.is_active
                                                        ? 'impact-manager__status impact-manager__status--active'
                                                        : 'impact-manager__status impact-manager__status--inactive'
                                                }
                                            >
                                                {item.is_active
                                                    ? 'Ativo'
                                                    : 'Inativo'}
                                            </span>

                                            <span className="impact-manager__chip impact-manager__chip--accent">
                                                {item.tag}
                                            </span>

                                            <span className="impact-manager__chip">
                                                Ícone: {item.icon_key}
                                            </span>

                                            <span className="impact-manager__chip">
                                                Período:{' '}
                                                {item.period ||
                                                    DEFAULT_MILESTONE_PERIOD}
                                            </span>

                                            <span className="impact-manager__chip">
                                                Ordem: {item.display_order ?? 0}
                                            </span>
                                        </div>

                                        <h3 className="impact-manager__item-title">
                                            {item.title}
                                        </h3>

                                        {item.action_label && (
                                            <p className="impact-manager__item-sub">
                                                Botão: {item.action_label}
                                            </p>
                                        )}

                                        {hasSafeUrl && (
                                            <a
                                                href={item.action_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="impact-manager__item-link"
                                            >
                                                <span>{item.action_url}</span>
                                                <ExternalLinkIcon />
                                            </a>
                                        )}

                                        {item.download_path && (
                                            <p className="impact-manager__item-sub">
                                                Arquivo local do site:{' '}
                                                <code>{item.download_path}</code>
                                            </p>
                                        )}

                                        <div className="impact-manager__item-controls">
                                            <div className="impact-manager__item-actions">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        startEditing(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    Editar
                                                </button>

                                                <button
                                                    type="button"
                                                    className={
                                                        item.is_active
                                                            ? undefined
                                                            : 'impact-manager__action-activate'
                                                    }
                                                    onClick={() =>
                                                        handleToggleActive(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    {item.is_active
                                                        ? 'Desativar'
                                                        : 'Ativar'}
                                                </button>

                                                <button
                                                    type="button"
                                                    className="impact-manager__delete"
                                                    onClick={() =>
                                                        requestDelete(item)
                                                    }
                                                    disabled={
                                                        isItemBusy ||
                                                        saving ||
                                                        confirmBusy
                                                    }
                                                >
                                                    Excluir
                                                </button>
                                            </div>

                                            {renderOrderControls({
                                                itemName: item.tag,
                                                isFirst,
                                                isLast,
                                                disabled:
                                                    isItemBusy ||
                                                    saving ||
                                                    confirmBusy,
                                                draftValue: draftOrderValue,
                                                orderChanged,
                                                busy: isItemBusy,
                                                onMoveUp: () =>
                                                    handleMoveMilestone(
                                                        item,
                                                        -1
                                                    ),
                                                onMoveDown: () =>
                                                    handleMoveMilestone(
                                                        item,
                                                        1
                                                    ),
                                                onDraftChange: (val) =>
                                                    setOrderDrafts((prev) => ({
                                                        ...prev,
                                                        [item.id]: val,
                                                    })),
                                                onApplyOrder: () =>
                                                    handleSaveInlineOrder(item),
                                            })}
                                        </div>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>
        </div>
    )
}
