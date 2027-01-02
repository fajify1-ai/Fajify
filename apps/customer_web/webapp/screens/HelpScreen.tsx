import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { requestKey } from '@faji/web-ui/client'
import type { Schema } from '@faji/web-ui/types'
import type { NavigateFn } from '../App'
import BottomNav from '../components/BottomNav'
import { IconGlyph, type IconName } from '../components/Icons'
import { useCustomerLanguage } from '../store/customerLanguage'
import { useDarkMode } from '../store/darkMode'

type Props = {
 navigate: NavigateFn
 onSendSupport?: (input: Schema<'SupportInput'>) => Promise<void>
 history?:ReactNode
 resourceContext?:{category:'reservation'|'order';resourceId:string}
}

const topics = [
  { icon: 'calendar', category: 'other', title: 'How to make a booking', desc: 'Step-by-step guide to reserving tables, events and venues' },
  { icon: 'card', category: 'other', title: 'Payment & Refunds', desc: 'Accepted payment methods, refund timelines and policies' },
  { icon: 'more', category: 'other', title: 'Cancellations', desc: 'How to cancel a booking and understand our cancellation policy' },
  { icon: 'tag', category: 'other', title: 'How to use promo codes', desc: 'Apply discount codes and check their validity' },
  { icon: 'user', category: 'account', title: 'Account & Profile', desc: 'Edit your profile, change email, password and preferences' },
  { icon: 'message', category: 'other', title: 'Other Questions', desc: 'Browse all FAQs or ask us anything' },
] as const

export default function HelpScreen({ navigate,onSendSupport,history,resourceContext }: Props) {
  const { dark } = useDarkMode()
  const { locale, tr } = useCustomerLanguage()
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [category, setCategory] = useState<Schema<'SupportInput'>['category']>('other')
  const [status, setStatus] = useState<'sending'|'sent'|'invalid'|'failed'|null>(null)
  const subjectRef = useRef<HTMLInputElement>(null)
  const inFlight = useRef(false)
  const submissionRef = useRef<{signature:string; key:string} | null>(null)

  const normalize = (text:string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(locale)
  const filter = normalize(query.trim())
  const visibleTopics = topics.filter(topic => !filter || normalize(`${tr(topic.title)} ${tr(topic.desc)} ${topic.title} ${topic.desc}`).includes(filter))

  function contact(topic?: typeof topics[number]) {
    if (topic && !subject.trim() && !inFlight.current) {
      setSubject(tr(topic.title))
      setCategory(topic.category)
    }
    subjectRef.current?.focus()
  }

  async function sendSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!onSendSupport || inFlight.current) return
    const payload = { category:resourceContext?.category??category, ...(resourceContext?{resourceId:resourceContext.resourceId}:{}), subject: subject.trim(), message: message.trim() }
    if (!payload.subject || !payload.message) {
      setStatus('invalid')
      return
    }
    inFlight.current = true
    setStatus('sending')
    try {
      const signature = JSON.stringify(payload)
      if (submissionRef.current?.signature !== signature) submissionRef.current = { signature, key: requestKey() }
      await onSendSupport({ ...payload, requestKey: submissionRef.current.key })
      setSubject('')
      setMessage('')
      setCategory('other')
      submissionRef.current = null
      setStatus('sent')
    } catch {
      setStatus('failed')
    } finally {
      inFlight.current = false
    }
  }

  const bg      = dark ? '#0F0F0F' : '#F8F8F8'
  const surface = dark ? '#1C1C1C' : '#FFFFFF'
  const ink     = dark ? '#F0F0F0' : '#1F1F1F'
  const muted   = dark ? '#888' : '#777477'
  const border  = dark ? '#2A2A2A' : '#E8E8E8'
  const iconBg  = dark ? '#2A2A2A' : '#F3F3F3'
  const inputBg = dark ? '#2A2A2A' : '#FFFFFF'

  return (
    <div className="min-h-screen w-full pb-24 md:pl-24" style={{ background: bg, fontFamily: "'Montserrat:Regular', sans-serif" }}>
      <div className="flex items-center gap-3 px-5 pb-4 pt-14 md:px-10 md:pt-8 lg:px-16" style={{ background: surface, borderBottom: `1px solid ${border}` }}>
        <button aria-label={tr('Back')} onClick={() => navigate({ name: 'profile' })} className="grid h-10 w-10 place-items-center rounded-full border" style={{ borderColor: border }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth="2.2"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 700, color: ink }}>{tr('Help & Support')}</h1>
          <p style={{ margin: 0, fontSize: 13, color: muted }}>{tr('How can we help you today?')}</p>
        </div>
      </div>

      <div className="w-full px-5 pb-28 pt-6 md:px-10 lg:px-16">
        <div style={{ position: 'relative', marginBottom: 22 }}>
          <input type="search" maxLength={120} value={query} onChange={event => setQuery(event.target.value)} aria-label={tr('Search for help...')} placeholder={tr('Search for help...')}
            className="focus-visible:ring-2 focus-visible:ring-[#FA3F38]"
            style={{ width: '100%', padding: '12px 16px', borderRadius: 12, border: `1.5px solid ${border}`, background: inputBg, fontSize: 14, color: ink, outline: 'none', boxSizing: 'border-box' }} />
        </div>

        <p style={{ margin: '0 0 14px', fontSize: 11, fontWeight: 700, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{tr('Popular Topics')}</p>

        <div className="grid grid-cols-1 gap-3 mb-6 md:grid-cols-2">
          {visibleTopics.map(topic => {
            const contents = <>
              <div style={{ width: 42, height: 42, borderRadius: 12, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <IconGlyph name={topic.icon as IconName} size={20} color="#FA3F38" />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ margin: '0 0 2px', fontSize: 14, fontWeight: 600, color: ink }}>{tr(topic.title)}</p>
                <p style={{ margin: 0, fontSize: 12, color: muted }}>{tr(topic.desc)}</p>
              </div>
              {onSendSupport && <span aria-hidden="true" style={{ fontSize: 16, color: muted }}>›</span>}
            </>
            const style = { background: surface, borderRadius: 14, border: `1px solid ${border}`, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' as const, width: '100%' }
            return onSendSupport
              ? <button type="button" key={topic.title} onClick={() => contact(topic)} className="cursor-pointer" style={style}>{contents}</button>
              : <div key={topic.title} style={style}>{contents}</div>
          })}
          {!visibleTopics.length && <p role="status" className="m-0 md:col-span-2" style={{ color: muted }}>{tr('No help topics match your search.')}</p>}
        </div>

        {onSendSupport && <>
          <div style={{ background: 'linear-gradient(135deg, #FA3F38, #e8a045)', borderRadius: 18, padding: '20px', color: '#fff', textAlign: 'center' }}>
            <span aria-hidden="true" style={{ fontSize: 32 }}>💬</span>
            <p style={{ margin: '10px 0 6px', fontSize: 16, fontWeight: 700 }}>{tr('Still need help?')}</p>
            <p style={{ margin: '0 0 16px', fontSize: 13, opacity: 0.9 }}>{tr('Send a support request and tell us how we can help.')}</p>
            <button type="button" onClick={() => contact()} style={{ padding: '11px 28px', borderRadius: 999, background: '#fff', color: '#FA3F38', fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer' }}>
              {tr('Contact support')}
            </button>
          </div>
          <form onSubmit={sendSupport} aria-busy={status === 'sending'} className="mt-6 grid gap-4 rounded-[18px] border p-5" style={{ background: surface, borderColor: border, color: ink }}>
            <h2 className="m-0 text-lg font-bold">{tr('Send a support request')}</h2>
            {resourceContext&&<p className="text-sm [overflow-wrap:anywhere]">{tr(resourceContext.category==='reservation'?'Reservation':'Order')} · {tr('Reference')}: {resourceContext.resourceId}</p>}
            <label className="grid gap-1.5 text-sm font-semibold">
              {tr('Subject')}
              <input ref={subjectRef} value={subject} onChange={event => setSubject(event.target.value)} required maxLength={160} disabled={status === 'sending'} className="min-w-0 rounded-xl border px-3 py-2.5" style={{ background: inputBg, borderColor: border, color: ink }} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              {tr('Message')}
              <textarea value={message} onChange={event => setMessage(event.target.value)} required maxLength={4000} disabled={status === 'sending'} rows={4} className="min-w-0 rounded-xl border px-3 py-2.5" style={{ background: inputBg, borderColor: border, color: ink }} />
            </label>
            <button type="submit" disabled={status === 'sending'} className="faji-primary w-fit">{tr(status === 'sending' ? 'Sending…' : 'Send support request')}</button>
            {status === 'sent' && <p role="status" className="m-0 text-sm">{tr('Support request received.')}</p>}
            {status === 'invalid' && <p role="alert" className="m-0 text-sm">{tr('Enter a subject and message.')}</p>}
            {status === 'failed' && <p role="alert" className="m-0 text-sm">{tr('Unable to send your support request. Please try again.')}</p>}
          </form>
          {history}
        </>}

      </div>

      <BottomNav active="profile" navigate={navigate} />
    </div>
  )
}
