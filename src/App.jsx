
import { useEffect, useState } from 'react'
import { useAuth } from './context/AuthContext'
import logoBranca from './assets/logomarca.png'
import logoPreta from './assets/logo-preta.png'
import './App.css'
import NewsManager from './components/NewsManager'
import TeamManager from './components/TeamManager'
import PartnersManager from './components/PartnersManager'
import ImpactManager from './components/ImpactManager'
import TransparencyManager from './components/TransparencyManager'

const NAV_SECTIONS = [
  {
    id: 'visao-geral',
    label: 'Visão Geral',
    title: 'Visão Geral do Painel',
    description:
      'Acompanhe o status da sua sessão e acesse os módulos editoriais do site do Coletivo Mulheres Negras da Periferia.',
  },
  {
    id: 'noticias',
    label: 'Notícias',
    title: 'Gerenciador de Notícias (Na Mídia)',
    description:
      'Cadastre, edite, publique e exclua matérias com upload automático de foto otimizada em WebP para a Home e para a página /noticias.',
  },
  {
    id: 'equipe',
    label: 'Equipe',
    title: 'Equipe do Coletivo',
    description:
      'Gerencie os integrantes dos núcleos Diretor, Gestor e Operacional exibidos no carrossel da página Nosso Propósito.',
  },
  {
    id: 'parceiros',
    label: 'Apoiadores e Parceiros',
    title: 'Apoiadores e Parceiros',
    description:
      'Atualize as marcas, logos e ordem de exibição da faixa de Apoiadores e Parceiros na página inicial.',
  },
  {
    id: 'impacto',
    label: 'Impacto e Prêmios',
    title: 'Impacto e Reconhecimentos',
    description:
      'Atualize indicadores de atendimento, marcos, lançamentos e certificados oficiais da página Impacto e Reconhecimentos.',
  },
  {
    id: 'transparencia',
    label: 'Transparência',
    title: 'Portal da Transparência',
    description:
      'Cadastre, edite, publique e exclua documentos oficiais em PDF nas categorias do Portal da Transparência com visualização e download por links temporários.',
  },
]

const OVERVIEW_MODULES = [
  {
    id: 'noticias',
    eyebrow: 'Aba lateral • Na Mídia',
    title: 'Notícias',
    description:
      'Cadastre e edite notícias externas ou publicações próprias com foto otimizada em WebP, controle de rascunhos e publicação imediata na Home e em /noticias.',
    icon: 'news',
  },
  {
    id: 'equipe',
    eyebrow: 'Aba lateral • Nosso Propósito',
    title: 'Equipe',
    description:
      'Gerencie os integrantes dos núcleos Diretor, Gestor e Operacional, ajustando fotografias, enquadramento, ordem de exibição e ativação no carrossel do site.',
    icon: 'team',
  },
  {
    id: 'parceiros',
    eyebrow: 'Aba lateral • Página Inicial',
    title: 'Apoiadores e Parceiros',
    description:
      'Cadastre e organize novos apoiadores e parceiros na página inicial, com logotipo transparente em WebP, controle de altura, link opcional, ordem e situação.',
    icon: 'partners',
  },
  {
    id: 'impacto',
    eyebrow: 'Aba lateral • Impacto e Reconhecimentos',
    title: 'Impacto e Prêmios',
    description:
      'Atualize os indicadores de impacto, os marcos e lançamentos institucionais e os prêmios com certificados oficiais exibidos na página de Impacto.',
    icon: 'impact',
  },
  {
    id: 'transparencia',
    eyebrow: 'Aba lateral • Portal da Transparência',
    title: 'Transparência',
    description:
      'Gerencie documentos institucionais em PDF de Estatuto Social, Atas, Relatórios, Balanços e Publicações e editais, controlando publicação, ordem e links temporários de acesso.',
    icon: 'transparency',
  },
]

function MailIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

function EyeIcon({ open }) {
  if (open) {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
        <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
        <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
        <path d="m2 2 20 20" />
      </svg>
    )
  }

  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function ArrowUpRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 7h10v10" />
      <path d="M7 17 17 7" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  )
}

function MenuIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" x2="20" y1="12" y2="12" />
      <line x1="4" x2="20" y1="6" y2="6" />
      <line x1="4" x2="20" y1="18" y2="18" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" x2="6" y1="6" y2="18" />
      <line x1="6" x2="18" y1="6" y2="18" />
    </svg>
  )
}

function NewspaperIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  )
}

function UsersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}

function HandshakeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m11 17 2 2a1 1 0 1 0 3-3" />
      <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
      <path d="m21 3 1 11h-2" />
      <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
      <path d="M3 4h8" />
    </svg>
  )
}

function AwardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" />
      <circle cx="12" cy="8" r="6" />
    </svg>
  )
}

function FileTextIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  )
}

function OverviewModuleIcon({ type }) {
  if (type === 'team') return <UsersIcon />
  if (type === 'partners') return <HandshakeIcon />
  if (type === 'impact') return <AwardIcon />
  if (type === 'transparency') return <FileTextIcon />
  return <NewspaperIcon />
}

export default function App() {
  const { user, loading, signIn, signOut } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [activeSection, setActiveSection] = useState('visao-geral')
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const { error: authError } = await signIn(email.trim(), password)

      if (authError) {
        if (authError.message === 'Usuário sem autorização administrativa.') {
          setError('Seu usuário não possui autorização para acessar o painel administrativo.')
        } else if (authError.message?.includes('Invalid login credentials')) {
          setError('E-mail ou senha inválidos. Verifique suas credenciais e tente novamente.')
        } else {
          setError('Não foi possível verificar sua autorização. Tente novamente.')
        }
      }
    } catch {
      setError('Ocorreu um erro inesperado. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="cmn-loading" role="status" aria-live="polite">
        <img
          src={logoPreta}
          alt="Coletivo Mulheres Negras da Periferia"
          className="cmn-loading__logo"
        />
        <div className="cmn-loading__spinner" aria-hidden="true" />
        <p className="cmn-loading__text">Carregando painel editorial...</p>
      </div>
    )
  }

  if (user) {
    const current = NAV_SECTIONS.find((s) => s.id === activeSection) ?? NAV_SECTIONS[0]
    const initial = (user.email?.[0] || 'A').toUpperCase()

    return (
      <div className="cmn-dash">
        {menuOpen && (
          <div
            className="cmn-dash__backdrop"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`cmn-dash__sidebar${menuOpen ? ' cmn-dash__sidebar--open' : ''}`}
          aria-label="Navegação do painel administrativo"
        >
          <div className="cmn-dash__sidebar-top">
            <div className="cmn-dash__sidebar-brand-row">
              <img
                src={logoBranca}
                alt="Coletivo Mulheres Negras da Periferia"
                className="cmn-dash__logo"
              />
              <button
                type="button"
                className="cmn-dash__sidebar-close"
                onClick={() => setMenuOpen(false)}
                aria-label="Fechar menu lateral"
              >
                <CloseIcon />
              </button>
            </div>
            <span className="cmn-dash__env-badge">Casa das Pretas • Admin</span>
          </div>

          <nav className="cmn-dash__nav">
            <span className="cmn-dash__nav-group-label">Conteúdo do Site</span>
            {NAV_SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cmn-dash__nav-btn${activeSection === item.id ? ' cmn-dash__nav-btn--active' : ''
                  }`}
                onClick={() => {
                  setActiveSection(item.id)
                  setMenuOpen(false)
                }}
              >
                <span className="cmn-dash__nav-left">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="cmn-dash__sidebar-footer">
            <div className="cmn-dash__user">
              <span className="cmn-dash__avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="cmn-dash__user-info">
                <span className="cmn-dash__user-role">Administradora</span>
                <span className="cmn-dash__user-email" title={user.email}>
                  {user.email}
                </span>
              </div>
            </div>

            <button type="button" className="cmn-dash__logout" onClick={signOut}>
              <LogoutIcon />
              <span>Sair do painel</span>
            </button>
          </div>
        </aside>

        <div className="cmn-dash__content-wrap">
          <header className="cmn-dash__topbar">
            <div className="cmn-dash__topbar-left">
              <button
                type="button"
                className="cmn-dash__mobile-menu-btn"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Abrir menu lateral"
                aria-expanded={menuOpen}
              >
                <MenuIcon />
              </button>
              <span className="cmn-dash__topbar-title">{current.label}</span>
            </div>

            <span className="cmn-dash__status-pill">
              <span className="cmn-dash__status-dot" aria-hidden="true" />
              Conectado ao Supabase
            </span>
          </header>

          <main className="cmn-dash__main">
            {activeSection === 'visao-geral' ? (
              <>
                <section className="cmn-dash__hero">
                  <span className="cmn-dash__hero-eyebrow">
                    〰 ÁREA EDITORIAL • CASA DAS PRETAS
                  </span>
                  <h1 className="cmn-dash__hero-title">
                    Bem-vinda ao painel administrativo.
                  </h1>
                  <p className="cmn-dash__hero-desc">
                    Você está autenticada como <strong>{user.email}</strong>. A partir daqui,
                    a equipe gerencia as publicações, fotografias e atualizações do site oficial
                    com segurança e autonomia.
                  </p>
                </section>

                <section className="cmn-dash__grid" aria-label="Guia das abas do painel">
                  {OVERVIEW_MODULES.map((moduleItem) => (
                    <article key={moduleItem.id} className="cmn-dash__card">
                      <div className="cmn-dash__card-icon">
                        <OverviewModuleIcon type={moduleItem.icon} />
                      </div>
                      <span className="cmn-dash__card-eyebrow">
                        {moduleItem.eyebrow}
                      </span>
                      <h2 className="cmn-dash__card-title">{moduleItem.title}</h2>
                      <p className="cmn-dash__card-desc">
                        {moduleItem.description}
                      </p>
                      <button
                        type="button"
                        className="cmn-dash__card-link"
                        onClick={() => setActiveSection(moduleItem.id)}
                      >
                        <span>Abrir {moduleItem.title}</span>
                        <ArrowUpRightIcon />
                      </button>
                    </article>
                  ))}
                </section>
              </>
            ) : activeSection === 'noticias' ? (
              <NewsManager />
            ) : activeSection === 'equipe' ? (
              <TeamManager />
            ) : activeSection === 'parceiros' ? (
              <PartnersManager />
            ) : activeSection === 'impacto' ? (
              <ImpactManager />
            ) : activeSection === 'transparencia' ? (
              <TransparencyManager />
            ) : (
              <section className="cmn-dash__module-box">
                <span className="cmn-dash__module-pill">
                  {current.tag || 'Módulo editorial'}
                </span>
                <h1 className="cmn-dash__module-title">{current.title}</h1>
                <p className="cmn-dash__module-desc">{current.description}</p>
              </section>
            )}
          </main>
        </div>
      </div>
    )
  }

  return (
    <main className="cmn-login">
      <section className="cmn-login__shell" aria-label="Formulário de acesso administrativo">
        <div className="cmn-login__brand">
          <img
            src={logoPreta}
            alt="Coletivo Mulheres Negras da Periferia"
            className="cmn-login__logo"
          />
          <span className="cmn-login__badge">
            <span className="cmn-login__badge-dot" aria-hidden="true" />
            Painel Editorial • Casa das Pretas
          </span>
        </div>

        <div className="cmn-login__card">
          <div className="cmn-login__card-accent" aria-hidden="true" />

          <header className="cmn-login__heading">
            <span className="cmn-login__eyebrow">
              <span aria-hidden="true">〰</span>
              <span>ACESSO RESTRITO</span>
            </span>
            <h1 className="cmn-login__title">Entrar no painel</h1>
            <p className="cmn-login__desc">
              Use suas credenciais autorizadas para gerenciar o site oficial.
            </p>
          </header>

          <form onSubmit={handleLogin} className="cmn-login__form">
            <div className="cmn-field">
              <label htmlFor="admin-email" className="cmn-field__label">
                E-mail
              </label>
              <div className="cmn-field__control">
                <span className="cmn-field__icon">
                  <MailIcon />
                </span>
                <input
                  id="admin-email"
                  className="cmn-field__input"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@coletivo.org.br"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="cmn-field">
              <label htmlFor="admin-password" className="cmn-field__label">
                Senha
              </label>
              <div className="cmn-field__control">
                <span className="cmn-field__icon">
                  <LockIcon />
                </span>
                <input
                  id="admin-password"
                  className="cmn-field__input cmn-field__input--password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="cmn-field__toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </div>

            {error && (
              <div className="cmn-login__error" role="alert">
                <AlertIcon />
                <span>{error}</span>
              </div>
            )}

            <button
              className="cmn-btn-primary"
              type="submit"
              disabled={submitting}
            >
              <span className="cmn-btn-primary__label">
                {submitting ? 'Entrando...' : 'Entrar no painel'}
              </span>
              <span className="cmn-btn-primary__badge" aria-hidden="true">
                <ArrowUpRightIcon />
              </span>
            </button>
          </form>

          <footer className="cmn-login__footer">
            <ShieldIcon />
            <span>Acesso exclusivo à equipe administrativa autorizada.</span>
          </footer>
        </div>

        <p className="cmn-login__meta">
          <span className="cmn-login__diamond" aria-hidden="true" />
          <span>Coroadinho • São Luís - MA</span>
        </p>
      </section>
    </main>
  )
}
