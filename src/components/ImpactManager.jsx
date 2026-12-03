import { useCallback, useEffect, useRef, useState } from 'react'
import ImpactStatsSection from './ImpactStatsSection'
import ImpactMilestonesSection from './ImpactMilestonesSection'
import RecognitionsSection from './RecognitionsSection'
import './ImpactManager.css'

const TABS = [
    {
        id: 'indicadores',
        label: 'Indicadores de Impacto',
        shortLabel: 'Indicadores',
    },
    {
        id: 'marcos',
        label: 'Marcos e Lançamentos',
        shortLabel: 'Marcos',
    },
    {
        id: 'reconhecimentos',
        label: 'Prêmios e Reconhecimentos',
        shortLabel: 'Reconhecimentos',
    },
]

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

function sortImpactItems(list) {
    return [...(list || [])].sort((a, b) => {
        const orderA = Number.isInteger(a?.display_order) ? a.display_order : 0
        const orderB = Number.isInteger(b?.display_order) ? b.display_order : 0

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

function getNextDisplayOrder(list) {
    if (!Array.isArray(list) || !list.length) return 1

    const maxOrder = list.reduce(
        (max, item) =>
            Number.isInteger(item?.display_order) && item.display_order > max
                ? item.display_order
                : max,
        0
    )

    return maxOrder + 1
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

function ImageOffIcon() {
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
            <line x1="2" x2="22" y1="2" y2="22" />
            <path d="M10.41 10.41a2 2 0 1 1-2.83-2.83" />
            <line x1="13.5" x2="6" y1="13.5" y2="21" />
            <line x1="18" x2="21" y1="12" y2="15" />
            <path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59" />
            <path d="M21 15V5a2 2 0 0 0-2-2H9" />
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

function renderImpactFeedbackBanners({
    error,
    storageWarning,
    onDismissStorageWarning,
    refreshWarning,
    onDismissRefreshWarning,
    onRetryRefresh,
    refreshing,
    success,
}) {
    return (
        <>
            {error && (
                <div
                    className="impact-manager__message impact-manager__message--error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {storageWarning && (
                <div className="impact-manager__warning-box" role="alert">
                    <div className="impact-manager__warning-top">
                        <div className="impact-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>
                                {storageWarning.title ||
                                    'Pendência de limpeza no Storage'}
                            </strong>
                        </div>
                        <button
                            type="button"
                            className="impact-manager__warning-dismiss"
                            onClick={onDismissStorageWarning}
                            aria-label="Dispensar aviso de limpeza do Storage"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="impact-manager__warning-text">
                        {storageWarning.message}
                    </p>

                    {storageWarning.pendingPaths?.length > 0 && (
                        <div className="impact-manager__warning-paths">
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
                <div className="impact-manager__warning-box" role="alert">
                    <div className="impact-manager__warning-top">
                        <div className="impact-manager__warning-heading">
                            <WarningTriangleIcon />
                            <strong>
                                Alteração salva — falha ao sincronizar a
                                listagem
                            </strong>
                        </div>
                        <button
                            type="button"
                            className="impact-manager__warning-dismiss"
                            onClick={onDismissRefreshWarning}
                            aria-label="Dispensar aviso de sincronização"
                        >
                            <ModalCloseIcon />
                        </button>
                    </div>

                    <p className="impact-manager__warning-text">
                        {refreshWarning}
                    </p>

                    <div>
                        <button
                            type="button"
                            className="impact-manager__cancel"
                            onClick={onRetryRefresh}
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
                    className="impact-manager__message impact-manager__message--success"
                    role="status"
                >
                    {success}
                </div>
            )}
        </>
    )
}

function renderImpactFilterBar({
    search,
    onSearchChange,
    searchPlaceholder,
    statusFilter,
    onStatusFilterChange,
}) {
    return (
        <div className="impact-manager__filters">
            <input
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
            />

            <select
                value={statusFilter}
                onChange={(event) => onStatusFilterChange(event.target.value)}
                aria-label="Filtrar por situação"
            >
                <option value="all">Todos (ativos e inativos)</option>
                <option value="active">Somente ativos</option>
                <option value="inactive">Somente inativos</option>
            </select>
        </div>
    )
}

function renderImpactOrderControls({
    itemName,
    isFirst,
    isLast,
    disabled,
    draftValue,
    orderChanged,
    busy,
    onMoveUp,
    onMoveDown,
    onDraftChange,
    onApplyOrder,
}) {
    return (
        <div
            className="impact-manager__order-controls"
            aria-label={`Controles de ordem de ${itemName}`}
        >
            <button
                type="button"
                className="impact-manager__order-arrow"
                onClick={onMoveUp}
                disabled={disabled || isFirst}
                title="Mover para cima"
                aria-label={`Mover ${itemName} para cima`}
            >
                <ArrowUpIcon />
            </button>

            <button
                type="button"
                className="impact-manager__order-arrow"
                onClick={onMoveDown}
                disabled={disabled || isLast}
                title="Mover para baixo"
                aria-label={`Mover ${itemName} para baixo`}
            >
                <ArrowDownIcon />
            </button>

            <input
                type="number"
                min="0"
                step="1"
                className="impact-manager__order-input"
                value={draftValue}
                onChange={(event) => onDraftChange(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault()
                        onApplyOrder()
                    }
                }}
                aria-label={`Número da ordem de ${itemName}`}
                disabled={disabled}
            />

            {orderChanged && (
                <button
                    type="button"
                    className="impact-manager__order-save"
                    onClick={onApplyOrder}
                    disabled={disabled}
                >
                    {busy ? '...' : 'Aplicar'}
                </button>
            )}
        </div>
    )
}

const SHARED_HELPERS = {
    sortItems: sortImpactItems,
    buildOrderMoveUpdates: buildStepMoveOrderUpdates,
    getNextDisplayOrder,
    renderFeedbackBanners: renderImpactFeedbackBanners,
    renderFilterBar: renderImpactFilterBar,
    renderOrderControls: renderImpactOrderControls,
}

export default function ImpactManager() {
    const [activeTab, setActiveTab] = useState('indicadores')
    const [summaries, setSummaries] = useState({
        indicadores: { total: 0, active: 0, extra: '', loaded: false },
        marcos: { total: 0, active: 0, extra: '', loaded: false },
        reconhecimentos: { total: 0, active: 0, extra: '', loaded: false },
    })

    const [confirmModal, setConfirmModal] = useState(null)
    const [confirmBusy, setConfirmBusy] = useState(false)
    const cancelModalButtonRef = useRef(null)

    useEffect(() => {
        if (!confirmModal) return undefined

        cancelModalButtonRef.current?.focus()
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        function handleKeyDown(event) {
            if (event.key === 'Escape' && !confirmBusy) {
                setConfirmModal(null)
            }
        }

        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [confirmModal, confirmBusy])

    const handleSummaryChange = useCallback((sectionKey, summary) => {
        setSummaries((current) => {
            const prev = current[sectionKey]
            if (
                prev &&
                prev.total === summary.total &&
                prev.active === summary.active &&
                prev.extra === summary.extra &&
                prev.loaded === summary.loaded
            ) {
                return current
            }

            return {
                ...current,
                [sectionKey]: summary,
            }
        })
    }, [])

    const handleRequestConfirm = useCallback((config) => {
        setConfirmModal(config)
    }, [])

    function closeConfirmModal() {
        if (confirmBusy) return
        setConfirmModal(null)
    }

    async function handleConfirmModalAction() {
        if (!confirmModal || confirmBusy) return

        setConfirmBusy(true)

        try {
            await confirmModal.onConfirm()
            setConfirmModal(null)
        } catch (err) {
            console.error(err)
            setConfirmModal(null)
        } finally {
            setConfirmBusy(false)
        }
    }

    const statsSummary = summaries.indicadores
    const milestonesSummary = summaries.marcos
    const recognitionsSummary = summaries.reconhecimentos

    return (
        <section className="impact-manager">
            <header className="impact-manager__header">
                <div>
                    <span className="impact-manager__eyebrow">
                        MÓDULO EDITORIAL • FASE 2
                    </span>
                    <h1>Impacto e Reconhecimentos</h1>
                    <p>
                        Gerencie indicadores de atendimento, marcos e
                        lançamentos institucionais e os prêmios e certificados
                        oficiais exibidos no site do Coletivo.
                    </p>
                </div>
            </header>

            <div className="impact-manager__overview-stats">
                <article
                    className={`impact-manager__stat${
                        activeTab === 'indicadores'
                            ? ' impact-manager__stat--active'
                            : ''
                    }`}
                >
                    <span>Indicadores de Impacto</span>
                    <strong>
                        {statsSummary.loaded ? statsSummary.total : '—'}
                    </strong>
                    <small>
                        {statsSummary.loaded
                            ? `${statsSummary.active} ativos${
                                  statsSummary.extra
                                      ? ` • ${statsSummary.extra}`
                                      : ''
                              }`
                            : 'Carregando indicadores...'}
                    </small>
                </article>

                <article
                    className={`impact-manager__stat${
                        activeTab === 'marcos'
                            ? ' impact-manager__stat--active'
                            : ''
                    }`}
                >
                    <span>Marcos e Lançamentos</span>
                    <strong>
                        {milestonesSummary.loaded
                            ? milestonesSummary.total
                            : '—'}
                    </strong>
                    <small>
                        {milestonesSummary.loaded
                            ? `${milestonesSummary.active} ativos${
                                  milestonesSummary.extra
                                      ? ` • ${milestonesSummary.extra}`
                                      : ''
                              }`
                            : 'Carregando marcos...'}
                    </small>
                </article>

                <article
                    className={`impact-manager__stat${
                        activeTab === 'reconhecimentos'
                            ? ' impact-manager__stat--active'
                            : ''
                    }`}
                >
                    <span>Prêmios e Reconhecimentos</span>
                    <strong>
                        {recognitionsSummary.loaded
                            ? recognitionsSummary.total
                            : '—'}
                    </strong>
                    <small>
                        {recognitionsSummary.loaded
                            ? `${recognitionsSummary.active} ativos${
                                  recognitionsSummary.extra
                                      ? ` • ${recognitionsSummary.extra}`
                                      : ''
                              }`
                            : 'Carregando reconhecimentos...'}
                    </small>
                </article>
            </div>

            <nav
                className="impact-manager__tabs"
                role="tablist"
                aria-label="Seções de Impacto e Reconhecimentos"
            >
                {TABS.map((tab) => {
                    const isSelected = activeTab === tab.id
                    const tabSummary = summaries[tab.id]

                    return (
                        <button
                            key={tab.id}
                            id={`impact-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            aria-controls={`impact-panel-${tab.id}`}
                            className={`impact-manager__tab${
                                isSelected
                                    ? ' impact-manager__tab--active'
                                    : ''
                            }`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            <span>{tab.label}</span>
                            {tabSummary?.loaded && (
                                <span className="impact-manager__tab-count">
                                    {tabSummary.total}
                                </span>
                            )}
                        </button>
                    )
                })}
            </nav>

            <div
                id="impact-panel-indicadores"
                role="tabpanel"
                aria-labelledby="impact-tab-indicadores"
                hidden={activeTab !== 'indicadores'}
            >
                <ImpactStatsSection
                    helpers={SHARED_HELPERS}
                    confirmBusy={confirmBusy}
                    onRequestConfirm={handleRequestConfirm}
                    onSummaryChange={handleSummaryChange}
                />
            </div>

            <div
                id="impact-panel-marcos"
                role="tabpanel"
                aria-labelledby="impact-tab-marcos"
                hidden={activeTab !== 'marcos'}
            >
                <ImpactMilestonesSection
                    helpers={SHARED_HELPERS}
                    confirmBusy={confirmBusy}
                    onRequestConfirm={handleRequestConfirm}
                    onSummaryChange={handleSummaryChange}
                />
            </div>

            <div
                id="impact-panel-reconhecimentos"
                role="tabpanel"
                aria-labelledby="impact-tab-reconhecimentos"
                hidden={activeTab !== 'reconhecimentos'}
            >
                <RecognitionsSection
                    helpers={SHARED_HELPERS}
                    confirmBusy={confirmBusy}
                    onRequestConfirm={handleRequestConfirm}
                    onSummaryChange={handleSummaryChange}
                />
            </div>

            {confirmModal && (
                <div
                    className="impact-manager__modal-backdrop"
                    onClick={closeConfirmModal}
                >
                    <div
                        className={`impact-manager__modal${
                            confirmModal.variant === 'warning'
                                ? ' impact-manager__modal--warning'
                                : ''
                        }`}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="impact-confirm-modal-title"
                        aria-describedby="impact-confirm-modal-desc"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div
                            className="impact-manager__modal-accent"
                            aria-hidden="true"
                        />

                        <div className="impact-manager__modal-top">
                            <div className="impact-manager__modal-icon">
                                {confirmModal.iconType === 'image-off' ? (
                                    <ImageOffIcon />
                                ) : (
                                    <TrashAlertIcon />
                                )}
                            </div>

                            <button
                                type="button"
                                className="impact-manager__modal-close"
                                onClick={closeConfirmModal}
                                disabled={confirmBusy}
                                aria-label="Fechar janela de confirmação"
                            >
                                <ModalCloseIcon />
                            </button>
                        </div>

                        <div className="impact-manager__modal-body">
                            <span className="impact-manager__modal-eyebrow">
                                {confirmModal.eyebrow || 'Confirmar ação'}
                            </span>
                            <h3
                                id="impact-confirm-modal-title"
                                className="impact-manager__modal-title"
                            >
                                {confirmModal.title}
                            </h3>
                            <p
                                id="impact-confirm-modal-desc"
                                className="impact-manager__modal-desc"
                            >
                                {confirmModal.description}
                            </p>

                            {confirmModal.previewTitle && (
                                <div className="impact-manager__modal-preview">
                                    <strong>{confirmModal.previewTitle}</strong>
                                    {confirmModal.previewSubtitle && (
                                        <span>
                                            {confirmModal.previewSubtitle}
                                        </span>
                                    )}
                                    {confirmModal.previewMeta && (
                                        <span>{confirmModal.previewMeta}</span>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="impact-manager__modal-actions">
                            <button
                                ref={cancelModalButtonRef}
                                type="button"
                                className="impact-manager__modal-btn impact-manager__modal-btn--cancel"
                                onClick={closeConfirmModal}
                                disabled={confirmBusy}
                            >
                                {confirmModal.cancelLabel || 'Não'}
                            </button>

                            <button
                                type="button"
                                className={`impact-manager__modal-btn impact-manager__modal-btn--${
                                    confirmModal.variant === 'warning'
                                        ? 'warning'
                                        : 'danger'
                                }`}
                                onClick={handleConfirmModalAction}
                                disabled={confirmBusy}
                            >
                                {confirmBusy
                                    ? confirmModal.busyLabel || 'Processando...'
                                    : confirmModal.confirmLabel || 'Confirmar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    )
}
