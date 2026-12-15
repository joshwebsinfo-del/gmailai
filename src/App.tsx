import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowRight, BarChart3, Bell, CalendarDays, Check, ChevronRight, CircleAlert,
  Inbox, KeyRound, LayoutDashboard, Link2, LockKeyhole, LogOut, Mail,
  Settings, ShieldCheck, Sparkles, Target, Users, WandSparkles,
} from 'lucide-react'
import { supabase, supabaseConfigured } from './lib/supabase'

type Route = 'home' | 'login' | 'signup' | 'forgot' | 'dashboard' | 'gmail' | 'analyses' | 'deadlines' | 'opportunities' | 'settings' | 'admin'

const routeFromHash = (): Route => {
  const route = window.location.hash.replace('#/', '') as Route
  return ['home','login','signup','forgot','dashboard','gmail','analyses','deadlines','opportunities','settings','admin'].includes(route) ? route : 'home'
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <div className="brand-mark"><Mail size={18} strokeWidth={2.4} /></div>
      {!compact && <span>JoshWebs <span style={{color:'#718096', fontWeight:650}}>Mail AI</span></span>}
    </div>
  )
}

function getUserName(user: User | null) {
  const metadataName = user?.user_metadata?.full_name
  if (typeof metadataName === 'string' && metadataName.trim()) return metadataName.trim()
  const emailName = user?.email?.split('@')[0]
  return emailName || 'Account'
}

function getInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || 'U'
}

async function getFunctionErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'context' in error) {
    const context = (error as {context?: Response}).context
    if (context instanceof Response) {
      try {
        const body = await context.clone().json() as {error?: unknown}
        if (typeof body.error === 'string') return body.error
      } catch {
        // Fall through to the generic message.
      }
    }
  }
  return error instanceof Error ? error.message : fallback
}

function Landing() {
  return (
    <div className="shell">
      <header className="nav">
        <Logo />
        <nav className="nav-links">
          <a href="#features">Features</a><a href="#how">How it works</a><a href="#security">Security</a><a href="#faq">FAQ</a>
        </nav>
        <div className="nav-actions">
          <a className="btn btn-ghost" href="#/login">Sign in</a>
          <a className="btn btn-primary" href="#/signup">Get Started</a>
        </div>
      </header>

      <main>
        <section className="hero">
          <div>
            <div className="eyebrow">Email intelligence for everyday work</div>
            <h1>Take control of your inbox.</h1>
            <p className="hero-copy">JoshWebs AI Mail Assistant reads what matters, finds deadlines and opportunities, and helps you act on important emails before they get buried.</p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="#/signup">Get Started Free <ArrowRight size={16} /></a>
              <a className="btn btn-secondary" href="#how">See How It Works</a>
            </div>
            <div className="trust-row">
              <span><Check size={14} /> Free to start</span>
              <span><Check size={14} /> No credit card</span>
              <span><Check size={14} /> You control access</span>
            </div>
          </div>
          <div className="preview-wrap">
            <div className="preview-glow" />
            <div className="preview-card">
              <div className="preview-top">
                <Logo compact />
                <div style={{display:'flex',gap:7}}><div className="icon-btn" style={{width:30,height:30}}><Bell size={13}/></div><div className="user-avatar" style={{width:30,height:30}}>JW</div></div>
              </div>
              <div className="preview-body">
                <aside className="preview-side"><div className="mini-nav active"/><div className="mini-nav"/><div className="mini-nav"/><div className="mini-nav"/></aside>
                <div className="preview-main">
                  <h3>Inbox overview</h3>
                  <div className="metric-row">
                    <div className="mini-metric"><b>1,284</b><span>Emails analysed</span></div>
                    <div className="mini-metric"><b>18</b><span>High priority</span></div>
                    <div className="mini-metric"><b>7</b><span>Deadlines</span></div>
                  </div>
                  {[
                    ['AC','Acme Cloud','Proposal deadline moved to Friday','92'],
                    ['N','Northstar Labs','Job opportunity — Senior Product Designer','88'],
                    ['P','Payment Advisory','Invoice approval required','76'],
                  ].map(([initial,sender,subject,score]) => (
                    <div className="email-row" key={sender}>
                      <div className="avatar">{initial}</div><div><strong>{sender}</strong><p>{subject}</p></div><div className="score">{score}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="features">
          <div className="section-heading"><div className="eyebrow">What it handles</div><h2>Less sorting. More follow-through.</h2><p>Turn a crowded inbox into a clear view of what needs attention, what is useful, and what can wait.</p></div>
          <div className="feature-grid">
            {[
              [WandSparkles,'AI email summaries','Understand the key message, context and requested action without reading every line.'],
              [CircleAlert,'Threat detection','Spot suspicious payment requests and unusual urgency before you respond.'],
              [CalendarDays,'Deadline tracking','Extract due dates and keep them organised in one reliable view.'],
            ].map(([Icon,title,text]: any) => <article className="feature-card" key={title}><div className="feature-icon"><Icon size={20}/></div><h3>{title}</h3><p>{text}</p></article>)}
          </div>
        </section>

        <section className="section" id="how">
          <div className="section-heading"><div className="eyebrow">How it works</div><h2>From inbox to insight in minutes</h2></div>
          <div className="steps">
            <div className="step"><div className="step-number">1</div><h3>Connect Gmail</h3><p>Securely authorise your own Gmail account using Google OAuth.</p></div>
            <div className="step"><div className="step-number">2</div><h3>Run an analysis</h3><p>Send a job to the automation engine and continue while it works.</p></div>
            <div className="step"><div className="step-number">3</div><h3>Take action</h3><p>Review priorities, deadlines, opportunities and recommended next steps.</p></div>
          </div>
        </section>

        <section className="privacy-band" id="security">
          <div className="section">
            <div><div className="eyebrow" style={{color:'#c8d4ed'}}>Tight security</div><h2>Your email stays yours.</h2><p>Google OAuth controls account access. Email tokens and private credentials stay on restricted server-side systems, are never exposed to browsers, and are isolated per user.</p></div>
            <div className="security-list">
              <div className="security-item"><ShieldCheck size={18}/> Supabase Row Level Security</div><div className="security-item"><LockKeyhole size={18}/> Server-side OAuth secrets</div><div className="security-item"><KeyRound size={18}/> Restricted token storage</div>
            </div>
          </div>
        </section>

        <section className="section" id="faq">
          <div className="section-heading"><div className="eyebrow">Questions</div><h2>Frequently asked questions</h2></div>
          <div className="faq-grid">
            <details className="faq"><summary>Is JoshWebs AI Mail Assistant free? <ChevronRight size={15}/></summary><p>Yes. The initial service is free, with configurable usage limits managed by the administrator.</p></details>
            <details className="faq"><summary>Can I connect my own Gmail account? <ChevronRight size={15}/></summary><p>Yes. Each user will authorise their own account through Google's secure OAuth 2.0 flow.</p></details>
            <details className="faq"><summary>Does the app store my Gmail password? <ChevronRight size={15}/></summary><p>No. Passwords are never requested or stored. Google authorisation is handled through OAuth.</p></details>
          </div>
        </section>
      </main>

      <footer className="footer"><div className="footer-inner"><Logo/><div className="footer-links"><a href="#">About</a><a href="#">Privacy Policy</a><a href="#">Terms</a><a href="#">Contact</a></div><span>Created by JoshWebs</span></div></footer>
    </div>
  )
}

function AuthPage({ mode }: { mode: 'login'|'signup'|'forgot' }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'error'|'success'>('error')
  const isSignup = mode === 'signup'
  const isForgot = mode === 'forgot'
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) {
      setMessageType('error')
      setMessage('Supabase is not configured in this Vite app. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local in the project root, then restart the dev server.')
      return
    }

    setLoading(true)
    setMessage('')
    setMessageType('error')
    const formData = new FormData(e.currentTarget)
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')

    try {
      if (isForgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        })
        if (error) throw error
        setMessageType('success')
        setMessage('If an account exists for this address, a password reset email has been sent.')
      } else if (isSignup) {
        const fullName = String(formData.get('full_name') ?? '').trim()
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
          },
        })
        if (error) throw error
        if (data.session) {
          window.location.hash = '/dashboard'
        } else {
          setMessageType('success')
          setMessage('Account created. Check your email to confirm your address before signing in.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        window.location.hash = '/dashboard'
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Authentication failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function signInWithGoogle() {
    if (!supabase) {
      setMessageType('error')
      setMessage('Supabase is not configured in this Vite app. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local in the project root, then restart the dev server.')
      return
    }
    setLoading(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      })
      if (error) throw error
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google sign-in failed. Please try again.')
      setLoading(false)
    }
  }
  return (
    <div className="auth-page">
      <aside className="auth-side"><Logo/><h2>{isSignup ? 'Make every important email count.' : 'A calmer, clearer way to manage email.'}</h2><p className="auth-quote">“The best tool is the one that helps you move from an overloaded inbox to confident action.”</p></aside>
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <Logo/>
          <h1>{isForgot ? 'Reset your password' : isSignup ? 'Create your account' : 'Welcome back'}</h1>
          <p>{isForgot ? 'We will send you a secure reset link.' : isSignup ? 'Start managing your inbox with AI.' : 'Sign in to your email intelligence dashboard.'}</p>
          {isSignup && <div className="field"><label>Full name</label><input name="full_name" required placeholder="Munashe Kadovi"/></div>}
          <div className="field"><label>Email address</label><input name="email" required type="email" placeholder="munashe@example.co.zw"/></div>
          {!isForgot && <div className="field"><label>Password</label><input name="password" required minLength={8} type="password" placeholder="At least 8 characters"/></div>}
          {message && <div role="status" style={{marginBottom:12,padding:'10px 12px',borderRadius:8,fontSize:12,background:messageType==='success'?'#edf8f1':'#fff1ef',color:messageType==='success'?'#287146':'#a4473b'}}>{message}</div>}
          <button className="btn btn-primary" disabled={loading}>{loading ? 'Please wait…' : isForgot ? 'Send reset link' : isSignup ? 'Create free account' : 'Sign in'} {!loading && <ArrowRight size={15}/>}</button>
          {!isForgot && <><div className="divider">or</div><button type="button" className="btn btn-secondary" disabled={loading} onClick={signInWithGoogle}><b style={{color:'#4285f4'}}>G</b> Continue with Google</button></>}
          <div className="auth-switch">{isForgot ? <a href="#/login">Back to sign in</a> : isSignup ? <>Already have an account? <a href="#/login">Sign in</a></> : <>New to JoshWebs? <a href="#/signup">Create account</a><br/><br/><a href="#/forgot">Forgot password?</a></>}</div>
        </form>
      </main>
    </div>
  )
}

const navItems = [
  ['dashboard',LayoutDashboard,'Overview'],['gmail',Link2,'Gmail connection'],['analyses',Inbox,'Email intelligence'],['deadlines',CalendarDays,'Deadlines'],['opportunities',Target,'Opportunities'],['settings',Settings,'Settings'],
] as const

function Dashboard({route, user}: {route: Route; user: User | null}) {
  const [signOutError, setSignOutError] = useState('')
  const [analysisMessage, setAnalysisMessage] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [analysing, setAnalysing] = useState(false)
  const title = navItems.find(item => item[0] === route)?.[2] || 'Overview'
  const userName = getUserName(user)
  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      setSignOutError('Unable to sign out. Please try again.')
      console.error('Sign-out failed:', error.message)
      return
    }
    window.location.hash = '/home'
  }

  async function analyseEmails() {
    if (!supabase) {
      setAnalysisError('Supabase is not configured.')
      return
    }
    setAnalysing(true)
    setAnalysisError('')
    setAnalysisMessage('')
    try {
      const {data, error} = await supabase.functions.invoke<{
        job_id: string
        status: string
        email_count: number
      }>('analyze-email')
      if (error) throw error
      if (!data?.job_id) throw new Error('The server did not return an analysis job.')
      setAnalysisMessage(`Analysis started for ${data.email_count} emails. Processing…`)

      for (let attempt = 0; attempt < 40; attempt += 1) {
        await new Promise(resolve => window.setTimeout(resolve, 3000))
        const {data: job, error: jobError} = await supabase
          .from('analysis_jobs')
          .select('status, error_message')
          .eq('id', data.job_id)
          .maybeSingle()
        if (jobError) throw jobError
        if (job?.status === 'completed') {
          setAnalysisMessage(`Analysis completed for ${data.email_count} emails.`)
          return
        }
        if (job?.status === 'failed') {
          throw new Error(job.error_message || 'Email analysis failed.')
        }
      }
      setAnalysisMessage(`Analysis is still processing ${data.email_count} emails. Check the Email intelligence page shortly.`)
    } catch (error) {
      setAnalysisError(await getFunctionErrorMessage(error, 'Unable to start email analysis.'))
    } finally {
      setAnalysing(false)
    }
  }

  const renderContent = () => {
    if (route === 'gmail') return <GmailPage user={user} key={user?.id ?? 'guest'}/>
    if (route === 'analyses') return <AnalysesPage/>
    if (route === 'deadlines') return <DeadlinesPage/>
    if (route === 'opportunities') return <OpportunitiesPage/>
    if (route === 'settings') return <SettingsPage user={user} key={user?.id ?? 'account'}/>
    if (route === 'admin') return <AdminPage/>
    return <Overview user={user} key={user?.id ?? 'guest'}/>
  }
  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-brand"><Logo/></div>
        <nav className="side-nav">
          {navItems.map(([id,Icon,label]) => <a className={`side-link ${route===id?'active':''}`} href={`#/${id}`} key={id}><Icon size={17}/><span>{label}</span></a>)}
          <a className={`side-link ${route==='admin'?'active':''}`} href="#/admin"><ShieldCheck size={17}/><span>Admin</span></a>
        </nav>
        <div className="side-bottom"><button className="side-link" onClick={signOut}><LogOut size={17}/><span>Sign out</span></button></div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button className="icon-btn" aria-label="Notifications"><Bell size={16}/></button>
          <div className="user-chip"><div className="user-avatar">{getInitials(userName)}</div><span>{userName}</span></div>
        </header>
        <div className="dashboard-content">
          {signOutError && <div role="alert" className="panel" style={{marginBottom:16,color:'#a4473b'}}>{signOutError}</div>}
          <div className="page-title-row"><div><h1>{title}</h1><p>{route==='dashboard'?'Here is what is happening in your inbox.':'Manage and review your email intelligence.'}</p></div><button className="btn btn-primary" onClick={analyseEmails} disabled={analysing || !user}><Sparkles size={15}/> {analysing ? 'Analyzing…' : 'Analyse emails'}</button></div>
          {analysisMessage && <div role="status" className="panel" style={{marginBottom:16,color:'#287146'}}>{analysisMessage}</div>}
          {analysisError && <div role="alert" className="panel" style={{marginBottom:16,color:'#a4473b'}}>{analysisError}</div>}
          {renderContent()}
        </div>
      </main>
    </div>
  )
}

function MetricCard({icon:Icon,label,value,note}:{icon:any,label:string,value:string|number,note:string}) {
  return <div className="metric-card"><div className="metric-card-top"><span>{label}</span><div className="metric-icon"><Icon size={16}/></div></div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></div>
}

type OverviewAnalysis = {
  id: string
  subject: string | null
  sender: string | null
  category: string | null
  priority: string | null
  priority_score: number | null
  created_at: string
}

type OverviewJob = {
  id: string
  status: string
  created_at: string
}

function Overview({user}: {user: User | null}) {
  const [loading, setLoading] = useState(Boolean(supabase && user))
  const [loadError, setLoadError] = useState('')
  const [counts, setCounts] = useState({analyses: 0, highPriority: 0, deadlines: 0, opportunities: 0})
  const [recentAnalyses, setRecentAnalyses] = useState<OverviewAnalysis[]>([])
  const [recentJobs, setRecentJobs] = useState<OverviewJob[]>([])
  const [gmailAddress, setGmailAddress] = useState<string | null>(null)
  const userId = user?.id

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase

    let active = true
    async function loadOverview(api: NonNullable<typeof supabase>) {
      const now = new Date().toISOString()
      const [analyses, highPriority, deadlines, opportunities, recent, jobs, gmail] = await Promise.all([
        api.from('email_intelligence').select('id', {count: 'exact', head: true}).eq('user_id', userId),
        api.from('email_intelligence').select('id', {count: 'exact', head: true}).eq('user_id', userId).ilike('priority', 'high'),
        api.from('email_deadlines').select('id', {count: 'exact', head: true}).eq('user_id', userId).gte('deadline_date', now),
        api.from('email_opportunities').select('id', {count: 'exact', head: true}).eq('user_id', userId),
        api.from('email_intelligence').select('id, subject, sender, category, priority, priority_score, created_at').eq('user_id', userId).order('created_at', {ascending: false}).limit(3),
        api.from('analysis_jobs').select('id, status, created_at').eq('user_id', userId).order('created_at', {ascending: false}).limit(4),
        api.from('gmail_connections').select('gmail_address').eq('user_id', userId).eq('connection_status', 'connected').order('connected_at', {ascending: false}).limit(1).maybeSingle(),
      ])
      const error = analyses.error ?? highPriority.error ?? deadlines.error ?? opportunities.error ?? recent.error ?? jobs.error ?? gmail.error
      if (error) {
        if (active) {
          setLoadError('Unable to load your dashboard data. Please try again.')
          setLoading(false)
        }
        console.error('Dashboard data request failed:', error.message)
        return
      }
      if (!active) return
      setCounts({
        analyses: analyses.count ?? 0,
        highPriority: highPriority.count ?? 0,
        deadlines: deadlines.count ?? 0,
        opportunities: opportunities.count ?? 0,
      })
      setRecentAnalyses(recent.data ?? [])
      setRecentJobs(jobs.data ?? [])
      setGmailAddress(gmail.data?.gmail_address ?? null)
      setLoading(false)
    }

    void loadOverview(client)
    return () => { active = false }
  }, [userId])

  return <>
    <div className="metric-grid">
      <MetricCard icon={Mail} label="Emails analysed" value={loading ? '—' : counts.analyses} note="From your account"/>
      <MetricCard icon={CircleAlert} label="High priority" value={loading ? '—' : counts.highPriority} note="Marked high priority"/>
      <MetricCard icon={CalendarDays} label="Upcoming deadlines" value={loading ? '—' : counts.deadlines} note="Upcoming dates found"/>
      <MetricCard icon={Target} label="Opportunities" value={loading ? '—' : counts.opportunities} note="Found in your email"/>
    </div>
    {loadError && <div role="alert" className="panel" style={{marginBottom:16,color:'#a4473b'}}>{loadError}</div>}
    <div className="connection-alert"><div className="connection-alert-left"><div className="gmail-mark">M</div><div><strong style={{fontSize:13}}>{gmailAddress ? `Connected: ${gmailAddress}` : 'Gmail is not connected'}</strong><p style={{margin:'3px 0 0',color:'#748196',fontSize:11}}>{gmailAddress ? 'Email intelligence is linked to your account.' : 'Connect your account to begin your first analysis.'}</p></div></div><button className="btn btn-primary" onClick={() => location.hash='/gmail'}>{gmailAddress ? 'Manage connection' : 'Connect Gmail'}</button></div>
    <div className="dashboard-grid" style={{marginTop:16}}>
      <div className="panel"><div className="panel-header"><h2>Recent email analyses</h2><button>View all</button></div>
        {loading ? <p className="empty-note">Loading your analyses…</p> : recentAnalyses.length ? recentAnalyses.map(analysis => <div className="analysis-row" key={analysis.id}><div className="avatar">{getInitials(analysis.sender || '?')}</div><div><strong>{analysis.subject || 'Untitled email'}</strong><p>{analysis.sender || 'Unknown sender'}</p></div><div className="badge">{analysis.category || 'Uncategorised'}</div><div className="score-label" style={{color:'#8a96a7',fontSize:11}}>Priority</div><div className="score">{analysis.priority_score ?? '—'}</div></div>) : <p className="empty-note">No email analyses yet. Connect Gmail to get started.</p>}
      </div>
      <div className="panel"><div className="panel-header"><h2>Latest activity</h2><button>View all</button></div>
        {loading ? <p className="empty-note">Loading activity…</p> : recentJobs.length ? recentJobs.map(job => <div className="activity-item" key={job.id}><div className="activity-dot"/><div><strong>Analysis {job.status}</strong><p>{new Date(job.created_at).toLocaleString()}</p></div></div>) : <p className="empty-note">No activity yet.</p>}
      </div>
    </div>
  </>
}

function GmailPage({user}: {user: User | null}) {
  const [gmailAddress, setGmailAddress] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase && user))
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [connectError, setConnectError] = useState('')
  const callbackStatus = new URLSearchParams(window.location.search).get('gmail')
  const notice = callbackStatus === 'connected' ? 'Gmail was connected successfully.' : ''
  const callbackError = callbackStatus === 'error'
    ? 'Gmail authorization did not complete. Check the Google OAuth and Edge Function configuration, then try again.'
    : ''
  const errorMessage = connectError || connectionError || callbackError
  const userId = user?.id

  useEffect(() => {
    const client = supabase
    if (!client || !userId) return

    let active = true
    client.from('gmail_connections')
      .select('gmail_address, connection_status')
      .eq('user_id', userId)
      .eq('connection_status', 'connected')
      .maybeSingle()
      .then(({data, error}) => {
        if (!active) return
        if (error) {
          setConnectionError('Unable to check your Gmail connection. Please try again.')
          console.error('Gmail connection status lookup failed:', error.message)
        } else {
          setGmailAddress(data?.gmail_address ?? null)
        }
        setLoading(false)
      })

    return () => { active = false }
  }, [userId])

  async function connectGmail() {
    if (!supabase) {
      setConnectError('Supabase is not configured.')
      return
    }
    setConnecting(true)
    setConnectError('')
    try {
      const {data, error} = await supabase.functions.invoke<{authorization_url: string}>('rapid-processor')
      if (error) throw error
      if (!data?.authorization_url) throw new Error('The server did not return a Google authorization URL.')
      window.location.assign(data.authorization_url)
    } catch (error) {
      setConnectError(error instanceof Error ? error.message : 'Unable to start Gmail authorization.')
      setConnecting(false)
    }
  }

  return <div className="panel" style={{maxWidth:760}}>
    <div style={{display:'flex',gap:16,alignItems:'flex-start'}}>
      <div className="gmail-mark" style={{width:52,height:52,fontSize:20}}>M</div>
      <div><h2 style={{margin:'0 0 8px'}}>Connect Gmail</h2><p style={{margin:0,color:'#748196',fontSize:14,lineHeight:1.7}}>Authorise JoshWebs AI to securely read email metadata and message content so the assistant can identify priorities, deadlines and opportunities.</p></div>
    </div>
    <div style={{margin:'22px 0',borderTop:'1px solid #edf1f6',borderBottom:'1px solid #edf1f6',padding:'16px 0'}}>
      {['Read-only access to Gmail messages','Analyse subjects, senders and email content','Create summaries and extract dates','Never send or delete email'].map(t => <div key={t} style={{display:'flex',gap:9,alignItems:'center',fontSize:13,padding:'7px 0'}}><Check size={15} color="#5574c2"/>{t}</div>)}
    </div>
    {loading && <p className="empty-note">Checking Gmail connection…</p>}
    {gmailAddress && <p className="connection-alert" style={{display:'block',fontSize:13}}>Connected as <strong>{gmailAddress}</strong></p>}
    {notice && <p role="status" style={{marginBottom:14,color:'#287146',fontSize:13}}>{notice}</p>}
    {errorMessage && <p role="alert" style={{marginBottom:14,color:'#a4473b',fontSize:13}}>{errorMessage}</p>}
    <button className="btn btn-primary" onClick={connectGmail} disabled={loading || connecting || !user}>
      <Link2 size={15}/>{connecting ? 'Redirecting to Google…' : gmailAddress ? 'Reconnect Gmail' : 'Connect Gmail'}
    </button>
  </div>
}

function AnalysesPage() {
  return <div className="panel"><div className="panel-header"><h2>Email intelligence</h2><div style={{display:'flex',gap:8}}><button className="btn btn-secondary" style={{height:34}}>All categories</button><button className="btn btn-secondary" style={{height:34}}>All priorities</button></div></div>
    <div style={{padding:'50px 20px',textAlign:'center',color:'#748196'}}><Inbox size={30} style={{margin:'0 auto 12px'}}/><strong style={{display:'block',color:'#42506a',marginBottom:5}}>No email analyses yet</strong><span style={{fontSize:13}}>Connect Gmail and start your first analysis.</span></div>
  </div>
}

function DeadlinesPage() {
  return <div className="panel"><div className="panel-header"><h2>Upcoming deadlines</h2><button className="btn btn-secondary" style={{height:34}}>Calendar view</button></div><div style={{padding:'50px 20px',textAlign:'center',color:'#748196'}}><CalendarDays size={30} style={{margin:'0 auto 12px'}}/><strong style={{display:'block',color:'#42506a'}}>No deadlines detected</strong></div></div>
}

function OpportunitiesPage() {
  return <div className="panel"><div className="panel-header"><h2>Opportunities</h2><div style={{display:'flex',gap:8}}><button className="btn btn-secondary" style={{height:34}}>All types</button></div></div><div style={{padding:'50px 20px',textAlign:'center',color:'#748196'}}><Target size={30} style={{margin:'0 auto 12px'}}/><strong style={{display:'block',color:'#42506a'}}>No opportunities found yet</strong></div></div>
}

function SettingsPage({user}: {user: User | null}) {
  const [fullName, setFullName] = useState(getUserName(user))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function saveProfile() {
    if (!supabase) {
      setMessage('Supabase is not configured.')
      return
    }
    if (!fullName.trim()) {
      setMessage('Enter your name before saving.')
      return
    }
    setSaving(true)
    setMessage('')
    const { error } = await supabase.auth.updateUser({data: {full_name: fullName.trim()}})
    setSaving(false)
    setMessage(error ? error.message : 'Profile updated.')
  }

  return <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
    <div className="panel">
      <div className="panel-header"><h2>Profile</h2></div>
      <div className="field"><label htmlFor="profile-name">Full name</label><input id="profile-name" value={fullName} onChange={event => setFullName(event.target.value)}/></div>
      <div className="field"><label htmlFor="profile-email">Email</label><input id="profile-email" value={user?.email ?? ''} readOnly/></div>
      {message && <p role="status" style={{marginBottom:12,color:message==='Profile updated.'?'#287146':'#a4473b',fontSize:13}}>{message}</p>}
      <button className="btn btn-primary" onClick={saveProfile} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
    </div>
    <div className="panel"><div className="panel-header"><h2>Notifications</h2></div><p className="empty-note">Notification preferences are not configured yet.</p></div>
  </div>
}

function AdminPage() {
  return <><div className="metric-grid"><MetricCard icon={Users} label="Registered users" value="—" note="Admin reporting is not configured"/><MetricCard icon={Link2} label="Gmail connections" value="—" note="Admin reporting is not configured"/><MetricCard icon={BarChart3} label="Total analyses" value="—" note="Admin reporting is not configured"/><MetricCard icon={CircleAlert} label="Failed jobs" value="—" note="Admin reporting is not configured"/></div><div className="panel"><div className="panel-header"><h2>Usage limits</h2></div><p className="empty-note">Usage limits are stored in the administrator configuration and are not editable here yet.</p></div></>
}

export default function App() {
  const [route,setRoute] = useState<Route>(routeFromHash())
  const [sessionReady, setSessionReady] = useState(!supabaseConfigured)
  const [user, setUser] = useState<User | null>(null)
  useEffect(() => {
    const update = () => setRoute(routeFromHash())
    window.addEventListener('hashchange',update)
    if (!window.location.hash) window.location.hash='/home'
    if (!supabase) return () => window.removeEventListener('hashchange',update)

    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error('Unable to restore the Supabase session:', error.message)
      if (!active) return
      setUser(data.session?.user ?? null)
      setSessionReady(true)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setSessionReady(true)
      if (session) window.location.hash = '/dashboard'
    })
    return () => {
      active = false
      subscription.unsubscribe()
      window.removeEventListener('hashchange',update)
    }
  },[])
  const authenticated = Boolean(user)
  const privateRoute = !['home','login','signup','forgot'].includes(route)
  useEffect(() => {
    if (privateRoute && supabaseConfigured && sessionReady && !authenticated && window.location.hash !== '#/login') {
      window.location.hash = '/login'
    }
  }, [privateRoute, sessionReady, authenticated])
  if (privateRoute && supabaseConfigured && sessionReady && !authenticated) {
    return <AuthPage mode="login"/>
  }
  if (route === 'login'||route==='signup'||route==='forgot') return <AuthPage mode={route}/>
  if (route !== 'home') return <Dashboard route={route} user={user}/>
  return <Landing/>
}
