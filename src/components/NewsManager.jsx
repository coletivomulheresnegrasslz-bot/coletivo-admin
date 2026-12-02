
import { useEffect, useMemo, useState } from 'react'
import {
    createNews,
    deleteNews,
    getNews,
    getNewsImageUrl,
    updateNews,
    updateNewsStatus,
} from '../lib/newsService'
import './NewsManager.css'

const CATEGORIES = [
    'Reportagens',
    'Entrevistas',
    'Reconhecimentos',
    'Eventos',
    'Outras notícias',
]

const EMPTY_FORM = {
    title: '',
    source: '',
    category: 'Reportagens',
    url: '',
    published_on: new Date().toISOString().slice(0, 10),
    status: 'draft',
}

function formatDate(date) {
    if (!date) return ''

    return new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')
}

export default function NewsManager() {
    const [news, setNews] = useState([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [editingId, setEditingId] = useState(null)
    const [form, setForm] = useState(EMPTY_FORM)
    const [imageFile, setImageFile] = useState(null)
    const [imageInputKey, setImageInputKey] = useState(0)

    async function loadNews() {
        setLoading(true)
        setError('')

        try {
            const data = await getNews()
            setNews(data || [])
        } catch (err) {
            console.error(err)
            setError('Não foi possível carregar as notícias.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadNews()
    }, [])

    const filteredNews = useMemo(() => {
        return news.filter((item) => {
            const matchesFilter =
                filter === 'all' || item.status === filter

            const searchText = search.toLowerCase().trim()

            const matchesSearch =
                !searchText ||
                item.title.toLowerCase().includes(searchText) ||
                item.source.toLowerCase().includes(searchText)

            return matchesFilter && matchesSearch
        })
    }, [news, filter, search])

    const publishedCount = news.filter(
        (item) => item.status === 'published'
    ).length

    const draftCount = news.filter(
        (item) => item.status === 'draft'
    ).length

    function handleChange(event) {
        const { name, value } = event.target

        setForm((current) => ({
            ...current,
            [name]: value,
        }))
    }

    function resetForm() {
        setForm(EMPTY_FORM)
        setEditingId(null)
        setImageFile(null)
        setImageInputKey((current) => current + 1)
    }

    function startEditing(item) {
        setEditingId(item.id)

        setForm({
            title: item.title,
            source: item.source,
            category: item.category,
            url: item.url,
            published_on: item.published_on,
            status: item.status,
        })

        setImageFile(null)
        setImageInputKey((current) => current + 1)

        setError('')
        setSuccess('')

        document
            .getElementById('news-editor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    async function handleSubmit(event) {
        event.preventDefault()

        setError('')
        setSuccess('')

        if (form.title.trim().length < 5) {
            setError('O título precisa ter pelo menos 5 caracteres.')
            return
        }

        if (form.title.trim().length > 200) {
            setError('O título pode ter no máximo 200 caracteres.')
            return
        }

        if (form.source.trim().length < 2) {
            setError('Informe uma fonte com pelo menos 2 caracteres.')
            return
        }

        if (form.source.trim().length > 120) {
            setError('A fonte pode ter no máximo 120 caracteres.')
            return
        }

        if (!/^https?:\/\/[^\s]+$/i.test(form.url.trim())) {
            setError('Informe uma URL válida começando com http:// ou https://.')
            return
        }

        if (form.url.trim().length > 600) {
            setError('A URL pode ter no máximo 600 caracteres.')
            return
        }

        if (form.category.length > 40) {
            setError('A categoria pode ter no máximo 40 caracteres.')
            return
        }

        if (!form.published_on) {
            setError('Informe a data da notícia.')
            return
        }

        if (imageFile && !imageFile.type.startsWith('image/')) {
            setError('Selecione um arquivo de imagem válido.')
            return
        }

        setSaving(true)

        try {
            const payload = {
                ...form,
                title: form.title.trim(),
                source: form.source.trim(),
                category: form.category.trim(),
                url: form.url.trim(),
            }

            if (editingId) {
                await updateNews(editingId, payload, imageFile)
                setSuccess('Notícia atualizada com sucesso!')
            } else {
                await createNews(payload, imageFile)
                setSuccess('Notícia cadastrada com sucesso!')
            }

            resetForm()
            await loadNews()
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível salvar a notícia.')
        } finally {
            setSaving(false)
        }
    }

    async function handleStatus(item) {
        const newStatus =
            item.status === 'published' ? 'draft' : 'published'

        const action =
            newStatus === 'published'
                ? 'publicar'
                : 'retirar a publicação de'

        const confirmed = window.confirm(
            `Deseja ${action} esta notícia?`
        )

        if (!confirmed) return

        setError('')
        setSuccess('')

        try {
            await updateNewsStatus(item.id, newStatus)
            setSuccess(
                newStatus === 'published'
                    ? 'Notícia publicada com sucesso!'
                    : 'Notícia voltou para rascunho.'
            )
            await loadNews()
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível alterar o status.')
        }
    }

    async function handleDelete(item) {
        const confirmed = window.confirm(
            `Tem certeza que deseja excluir "${item.title}"? Essa ação não poderá ser desfeita.`
        )

        if (!confirmed) return

        setError('')
        setSuccess('')

        try {
            await deleteNews(item.id)

            if (editingId === item.id) {
                resetForm()
            }

            setSuccess('Notícia excluída com sucesso!')
            await loadNews()
        } catch (err) {
            console.error(err)
            setError(err.message || 'Não foi possível excluir a notícia.')
        }
    }

    return (
        <section className="news-manager">
            <header className="news-manager__header">
                <div>
                    <span className="news-manager__eyebrow">
                        MÓDULO EDITORIAL
                    </span>

                    <h1>Gerenciador de notícias</h1>

                    <p>
                        Cadastre, edite e gerencie as matérias exibidas na
                        seção Na Mídia do site.
                    </p>
                </div>

                <button
                    type="button"
                    className="news-manager__new-button"
                    onClick={() => {
                        resetForm()
                        setError('')
                        setSuccess('')
                        document
                            .getElementById('news-editor')
                            ?.scrollIntoView({ behavior: 'smooth' })
                    }}
                >
                    + Nova notícia
                </button>
            </header>

            <div className="news-manager__stats">
                <article className="news-manager__stat">
                    <span>Total de notícias</span>
                    <strong>{news.length}</strong>
                </article>

                <article className="news-manager__stat">
                    <span>Publicadas</span>
                    <strong>{publishedCount}</strong>
                </article>

                <article className="news-manager__stat">
                    <span>Rascunhos</span>
                    <strong>{draftCount}</strong>
                </article>
            </div>

            {error && (
                <div className="news-manager__message news-manager__message--error">
                    {error}
                </div>
            )}

            {success && (
                <div className="news-manager__message news-manager__message--success">
                    {success}
                </div>
            )}

            <section
                className="news-manager__editor"
                id="news-editor"
            >
                <div className="news-manager__section-heading">
                    <div>
                        <h2>
                            {editingId ? 'Editar notícia' : 'Cadastrar notícia'}
                        </h2>
                        <p>
                            Preencha os dados da matéria abaixo.
                        </p>
                    </div>

                    {editingId && (
                        <button
                            type="button"
                            className="news-manager__cancel"
                            onClick={resetForm}
                        >
                            Cancelar edição
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="news-manager__form-grid">
                        <label className="news-manager__field news-manager__field--full">
                            <span>Título da notícia *</span>
                            <input
                                name="title"
                                value={form.title}
                                onChange={handleChange}
                                placeholder="Digite o título da matéria"
                                maxLength={200}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Fonte *</span>
                            <input
                                name="source"
                                value={form.source}
                                onChange={handleChange}
                                placeholder="Ex.: Agência Brasil"
                                maxLength={120}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Categoria *</span>
                            <select
                                name="category"
                                value={form.category}
                                onChange={handleChange}
                                required
                            >
                                {CATEGORIES.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="news-manager__field news-manager__field--full">
                            <span>Link da matéria *</span>
                            <input
                                type="url"
                                name="url"
                                value={form.url}
                                onChange={handleChange}
                                placeholder="https://..."
                                maxLength={600}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Data de publicação *</span>
                            <input
                                type="date"
                                name="published_on"
                                value={form.published_on}
                                onChange={handleChange}
                                required
                            />
                        </label>

                        <label className="news-manager__field">
                            <span>Status *</span>
                            <select
                                name="status"
                                value={form.status}
                                onChange={handleChange}
                                required
                            >
                                <option value="draft">Rascunho</option>
                                <option value="published">Publicada</option>
                            </select>
                        </label>

                        <label className="news-manager__field news-manager__field--full">
                            <span>Imagem da notícia</span>
                            <input
                                key={imageInputKey}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(event) => {
                                    setImageFile(event.target.files?.[0] || null)
                                }}
                            />
                            <small>
                                JPG, PNG ou WebP. Máximo de 10 MB. A imagem será
                                convertida e otimizada automaticamente.
                            </small>
                        </label>
                    </div>

                    <div className="news-manager__form-actions">
                        <button
                            type="submit"
                            className="news-manager__save-button"
                            disabled={saving}
                        >
                            {saving
                                ? 'Salvando...'
                                : editingId
                                    ? 'Salvar alterações'
                                    : 'Cadastrar notícia'}
                        </button>

                        <button
                            type="button"
                            className="news-manager__cancel"
                            onClick={resetForm}
                            disabled={saving}
                        >
                            Limpar formulário
                        </button>
                    </div>
                </form>
            </section>

            <section className="news-manager__listing">
                <div className="news-manager__section-heading">
                    <div>
                        <h2>Notícias cadastradas</h2>
                        <p>Gerencie as matérias do coletivo.</p>
                    </div>
                </div>

                <div className="news-manager__filters">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar por título ou fonte..."
                    />

                    <select
                        value={filter}
                        onChange={(event) => setFilter(event.target.value)}
                    >
                        <option value="all">Todas as notícias</option>
                        <option value="published">Publicadas</option>
                        <option value="draft">Rascunhos</option>
                    </select>
                </div>

                {loading ? (
                    <p className="news-manager__empty">
                        Carregando notícias...
                    </p>
                ) : filteredNews.length === 0 ? (
                    <p className="news-manager__empty">
                        Nenhuma notícia encontrada.
                    </p>
                ) : (
                    <div className="news-manager__list">
                        {filteredNews.map((item) => {
                            const imageUrl = getNewsImageUrl(
                                item.thumb_path || item.image_path
                            )

                            return (
                                <article
                                    className="news-manager__item"
                                    key={item.id}
                                >
                                    {imageUrl ? (
                                        <img
                                            src={imageUrl}
                                            alt=""
                                            className="news-manager__image"
                                        />
                                    ) : (
                                        <div className="news-manager__image news-manager__image--empty">
                                            Sem imagem
                                        </div>
                                    )}

                                    <div className="news-manager__item-content">
                                        <div className="news-manager__item-meta">
                                            <span
                                                className={
                                                    item.status === 'published'
                                                        ? 'news-manager__status news-manager__status--published'
                                                        : 'news-manager__status news-manager__status--draft'
                                                }
                                            >
                                                {item.status === 'published'
                                                    ? 'Publicada'
                                                    : 'Rascunho'}
                                            </span>

                                            <span>{item.category}</span>
                                            <span>{formatDate(item.published_on)}</span>
                                        </div>

                                        <h3>{item.title}</h3>

                                        <p>
                                            Fonte: {item.source}
                                        </p>

                                        <div className="news-manager__item-actions">
                                            <button
                                                type="button"
                                                onClick={() => startEditing(item)}
                                            >
                                                Editar
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => handleStatus(item)}
                                            >
                                                {item.status === 'published'
                                                    ? 'Retirar publicação'
                                                    : 'Publicar'}
                                            </button>

                                            <button
                                                type="button"
                                                className="news-manager__delete"
                                                onClick={() => handleDelete(item)}
                                            >
                                                Excluir
                                            </button>

                                            <a
                                                href={item.url}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                Ver matéria
                                            </a>
                                        </div>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </section>
        </section>
    )
}
