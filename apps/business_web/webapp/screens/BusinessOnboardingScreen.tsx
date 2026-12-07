import {LocationPicker,isCoordinate,type Coordinates} from '@faji/web-ui/location'
import {platform} from '@faji/web-ui/client'
import { useState, useEffect } from 'react'
import { useDarkMode } from '../store/darkMode'

export type OnboardingDraft={step:number;businessName:string;fields?:string};
export type BusinessEvidence={file:File;documentType:string};
export type BusinessSubmission={businessName:string;evidence?:BusinessEvidence[]};
type Props = { onComplete: (draft?: BusinessSubmission) => void | Promise<void>; onBack: () => void; connected?: boolean; submitting?: boolean; initialDraft?: OnboardingDraft; correction?:boolean; onDraftChange?: (draft:OnboardingDraft)=>void }

const AMBER = '#F59E0B'

const CATEGORIES = [
  { id: 'restaurant', emoji: '🍽', label: 'Restaurant / Bar',       sub: 'Dine-in, takeout, cocktail bar' },
  { id: 'hotel',      emoji: '🏨', label: 'Hotel / Resort',         sub: 'Accommodation & hospitality' },
  { id: 'venue',      emoji: '🎪', label: 'Event Venue',            sub: 'Weddings, concerts, private events' },
  { id: 'spa',        emoji: '💆', label: 'Spa & Wellness',         sub: 'Beauty, massage, grooming' },
  { id: 'cinema',     emoji: '🎬', label: 'Cinema & Entertainment', sub: 'Movies, comedy shows, gaming' },
  { id: 'retail',     emoji: '🛍', label: 'Retail / Shop',          sub: 'Fashion, gifts, lifestyle goods' },
  { id: 'park',       emoji: '🌳', label: 'Park / Outdoor',         sub: 'Nature, beach, adventure' },
  { id: 'other',      emoji: '✦',  label: 'Other',                  sub: "Something we haven't listed" },
]

const SERVICES = [
  { id: 'reservations', label: 'Table / Seat Reservations' },
  { id: 'ordering',     label: 'In-venue Ordering' },
  { id: 'tickets',      label: 'Event Tickets' },
  { id: 'delivery',     label: 'Delivery & Takeout' },
  { id: 'transport',    label: 'Customer Transport (fajify Ride)' },
  { id: 'loyalty',      label: 'Loyalty & Rewards' },
  { id: 'packages',     label: 'Curated Date Packages' },
  { id: 'gifting',      label: 'Gifting & Add-ons' },
]

const SCALES = [
  { id: 'solo',       label: 'Solo / Micro',   sub: '1–5 staff, single location',    emoji: '👤' },
  { id: 'small',      label: 'Small',          sub: '5–30 staff, 1–3 locations',     emoji: '🏠' },
  { id: 'medium',     label: 'Medium',         sub: '30–100 staff, multiple sites',  emoji: '🏢' },
  { id: 'enterprise', label: 'Enterprise',     sub: '100+ staff, chain or franchise', emoji: '🌐' },
]

const ID_TYPES = [
  {label:'Corporate Registration (CAC)',value:'business_registration'},
  {label:'National ID (NIN)',value:'business_nin'},
  {label:'International Passport',value:'business_passport'},
  {label:"Driver's License",value:'business_drivers_license'},
]

const TOTAL_STEPS = 8

// ── Shared style bag ──────────────────────────────────────────────────────────

interface S {
  bg: string; surface: string; ink: string; muted: string
  border: string; inputBg: string; subBg: string; dark: boolean
}

// ── Dummy map (street-grid SVG) ───────────────────────────────────────────────

function StepHeader({ step, s, onPrev }: { step: number; s: S; onPrev: () => void }) {
  return (
    <div className="relative px-5 pt-14 pb-4" style={{ background: s.bg }}>
      <div className="flex items-center gap-2 mb-5">
        <button aria-label="Go back" onClick={onPrev}
          className="h-9 w-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: s.surface, border: `1px solid ${s.border}` }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={s.ink} strokeWidth="2.2">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div className="flex-1 h-1.5 rounded-full overflow-hidden"
          style={{ background: s.dark ? '#222' : '#E8E8E8' }}>
          <div className="h-full rounded-full transition-all duration-300"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%`, background: AMBER }} />
        </div>
        <span className="text-[11px] font-black shrink-0" style={{ color: s.muted }}>
          {step}/{TOTAL_STEPS}
        </span>
      </div>
    </div>
  )
}

// ── Field — module-level so inputs keep focus across re-renders ───────────────

function Field({ label, value, onChange, placeholder, type = 'text', s }: {
  label: string; value: string; onChange: (v: string) => void
  placeholder?: string; type?: string; s: S
}) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: s.muted }}>
        {label}
      </p>
      <input
        aria-label={label} type={type} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="w-full rounded-[14px] px-4 py-3.5 text-[14px] font-medium outline-none border"
        style={{ background: s.inputBg, borderColor: s.border, color: s.ink }}
      />
    </div>
  )
}

// ── Continue button (module-level so it doesn't remount on state change) ──────

function Cta({ label, action, disabled, bg, connected = false }: { label: string; action: () => void; disabled: boolean; bg: string; connected?:boolean }) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto mx-auto w-full max-w-[430px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:max-w-[720px]"
      style={{ background: bg }}>
      <button onClick={action} disabled={disabled}
        className="w-full rounded-[18px] py-4 text-[15px] font-black text-white transition-opacity"
        style={{ background: AMBER, color:connected ? '#1A1A1A' : '#fff', opacity: disabled ? 0.35 : 1 }}>
        {label}
      </button>
    </div>
  )
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function BusinessOnboardingScreen({ onComplete, onBack, connected = false, submitting = false, initialDraft, onDraftChange, correction=false }: Props) {
  const { dark } = useDarkMode()

  const fields=JSON.parse(initialDraft?.fields??'{}') as Record<string,string|string[]|number>;
  const [step, setStep] = useState(initialDraft?.step??1)

  const [category,    setCategory]    = useState(String(fields.category??''))
  const [services,    setServices]    = useState<string[]>(Array.isArray(fields.services)?fields.services:[])
  const [scale,       setScale]       = useState(String(fields.scale??''))
  const [fullName,    setFullName]    = useState(String(fields.fullName??''))
  const [email,       setEmail]       = useState(String(fields.email??''))
  const [phone,       setPhone]       = useState(String(fields.phone??''))
  const [bizName,     setBizName]     = useState(initialDraft?.businessName??'')
  const [regNum,      setRegNum]      = useState(String(fields.regNum??''))
  const [bizAddr,     setBizAddr]     = useState(String(fields.bizAddr??''))
  const [idType, setIdType] = useState(String(fields.idType??''))
  const [idFile, setIdFile] = useState<File|null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const validFile=(file:File,types:string[])=>types.includes(file.type)&&file.size>=8&&file.size<=5*1024*1024&&file.name.length<=120
  const evidence:BusinessEvidence[]=[...(idFile&&idType?[{file:idFile,documentType:idType}]:[]),...photos.map(file=>({file,documentType:'business_photo'}))]
  const [city,        setCity]        = useState(String(fields.city??''))
  const [lga,         setLga]         = useState(String(fields.lga??''))
  const [landmark,    setLandmark]    = useState(String(fields.landmark??''))

  const [point,setPoint]=useState<Coordinates|null>(()=>{
    const initial={latitude:typeof fields.latitude==="number"?fields.latitude:NaN,longitude:typeof fields.longitude==="number"?fields.longitude:NaN};
    return isCoordinate(initial)?initial:null;
  })
  useEffect(()=>{onDraftChange?.({step,businessName:bizName,fields:JSON.stringify({category,services,scale,fullName,email,phone,regNum,bizAddr,city,lga,landmark,idType,...point})});},[step,bizName,category,services,scale,fullName,email,phone,regNum,bizAddr,city,lga,landmark,idType,point,onDraftChange]);


  const s: S = {
    bg:      dark ? '#080808' : '#F8F8F8',
    surface: dark ? '#1A1A1A' : '#FFFFFF',
    ink:     dark ? '#F0F0F0' : '#1A1A1A',
    muted:   connected ? (dark ? '#AAA' : '#666666') : (dark ? '#777' : '#888888'),
    border:  dark ? '#2A2A2A' : '#EEEEEE',
    inputBg: dark ? '#222'    : '#F4F4F6',
    subBg:   dark ? '#141414' : '#F0F0F4',
    dark,
  }

  const toggleService = (id: string) =>
    setServices(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const canAdvance = (current = step) => {
    if (current === 1) return !!category
    if (current === 2) return services.length > 0
    if (current === 3) return !!scale
    if (current === 4) return fullName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && /^[+()\d\s-]{7,30}$/.test(phone.trim())
    if (current === 5) return bizName.trim().length >= 2 && bizName.trim().length <= 120 && !!bizAddr.trim()
    if (current === 6) return !fileError && (correction ? (!idFile || !!idType) : !!(idType && idFile && photos.length))
    if (current === 7 && connected&&!point) return false
    if (current === 7) return !!city.trim()&&!!lga.trim()
    return true
  }

  const next = () => { if (step < TOTAL_STEPS) {setStep(n => n + 1);window.scrollTo(0,0);} }
  const prev = () => { if (step > 1) {setStep(n => n - 1);window.scrollTo(0,0);} else onBack() }

  const wrap = (children: React.ReactNode) => (
    <div className="business-onboarding min-h-screen flex flex-col w-full font-[family-name:var(--font-ui)]"
      style={{ background: s.bg }}>
      <StepHeader step={step} s={s} onPrev={prev} />
      {children}
    </div>
  )

  // ── STEP 1: Category ──────────────────────────────────────────────────────────
  if (step === 1) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          What best describes<br/>your business?
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>We'll tailor your fajify experience around this.</p>
      </div>
      <div className="px-5 pb-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:px-10 lg:px-16">
        {CATEGORIES.map(c => (
          <button key={c.id} onClick={() => setCategory(c.id)}
            className="rounded-[20px] p-4 text-left transition-all"
            style={{
              background: category === c.id ? AMBER + '15' : s.surface,
              border: `2px solid ${category === c.id ? AMBER : s.border}`,
            }}>
            <p className="text-[28px] mb-2">{c.emoji}</p>
            <p className="text-[13px] font-black leading-tight" style={{ color: s.ink }}>{c.label}</p>
            <p className="text-[11px] mt-0.5 leading-snug" style={{ color: s.muted }}>{c.sub}</p>
          </button>
        ))}
      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 2: Services ──────────────────────────────────────────────────────────
  if (step === 2) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          What will you offer<br/>through fajify?
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>Select all that apply. You can change this later.</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-2.5">
        {SERVICES.map(svc => {
          const active = services.includes(svc.id)
          return (
            <button key={svc.id} onClick={() => toggleService(svc.id)}
              className="flex items-center gap-4 rounded-[16px] px-4 py-4 text-left transition-all"
              style={{
                background: active ? AMBER + '12' : s.surface,
                border: `1.5px solid ${active ? AMBER : s.border}`,
              }}>
              <div className="h-5 w-5 rounded-[6px] flex items-center justify-center shrink-0 transition-all"
                style={{
                  background: active ? AMBER : (s.dark ? '#2A2A2A' : '#EEEEEE'),
                  border: `1.5px solid ${active ? AMBER : s.border}`,
                }}>
                {active && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                )}
              </div>
              <p className="text-[14px] font-semibold" style={{ color: s.ink }}>{svc.label}</p>
            </button>
          )
        })}
      </div>
      <Cta connected={connected} label={`Continue — ${services.length} selected`} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 3: Scale ─────────────────────────────────────────────────────────────
  if (step === 3) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          How big is your<br/>operation?
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>This helps us recommend the right plan for you.</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3">
        {SCALES.map(sc => (
          <button key={sc.id} onClick={() => setScale(sc.id)}
            className="flex items-center gap-4 rounded-[20px] px-5 py-4 text-left transition-all"
            style={{
              background: scale === sc.id ? AMBER + '12' : s.surface,
              border: `2px solid ${scale === sc.id ? AMBER : s.border}`,
            }}>
            <p className="text-[28px]">{sc.emoji}</p>
            <div className="flex-1">
              <p className="text-[15px] font-black" style={{ color: scale === sc.id ? (connected ? (dark ? '#FBBF24' : '#8C5200') : AMBER) : s.ink }}>{sc.label}</p>
              <p className="text-[12px] mt-0.5" style={{ color: s.muted }}>{sc.sub}</p>
            </div>
            {scale === sc.id && (
              <div className="h-6 w-6 rounded-full flex items-center justify-center" style={{ background: AMBER }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 4: Contact info ──────────────────────────────────────────────────────
  if (step === 4) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          Tell us about<br/>yourself
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>This is the primary contact for this business account.</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3.5">
        <Field label="Full Name"     value={fullName} onChange={setFullName} placeholder="Ada Okafor"          s={s} />
        <Field label="Email Address" value={email}    onChange={setEmail}    placeholder="ada@business.com" type="email" s={s} />
        <Field label="Phone Number"  value={phone}    onChange={setPhone}    placeholder="+234 801 234 5678" type="tel"   s={s} />

      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 5: Business info ─────────────────────────────────────────────────────
  if (step === 5) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          Your business<br/>details
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>This appears on your fajify listing for customers to see.</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3.5">
        <Field label="Business Name"                       value={bizName} onChange={setBizName} placeholder="e.g. Shiro Lagos"               s={s} />
        <Field label="CAC / Registration Number (optional)" value={regNum}  onChange={setRegNum}  placeholder="RC-123456"                       s={s} />
        <Field label="Business Address"                    value={bizAddr} onChange={setBizAddr} placeholder="12 Admiralty Way, Lekki, Lagos" s={s} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: s.muted }}>
            Category (from earlier)
          </p>
          <div className="rounded-[14px] px-4 py-3.5 flex items-center gap-3"
            style={{ background: AMBER + '12', border: `1.5px solid ${AMBER}40` }}>
            <p className="text-[22px]">{CATEGORIES.find(c => c.id === category)?.emoji}</p>
            <div>
              <p className="text-[14px] font-black" style={{ color: connected ? (s.dark ? '#FBBF24' : '#8C5200') : AMBER }}>
                {CATEGORIES.find(c => c.id === category)?.label}
              </p>
              <button onClick={() => setStep(1)} className="text-[11px] font-medium" style={{ color: s.muted }}>
                Change →
              </button>
            </div>
          </div>
        </div>
      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // Step 6: Business evidence (separate from account identity verification).
  if (step === 6) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{color:s.ink}}>Verify your<br/>business</h1>
        <p className="text-[13px]" style={{color:s.muted}}>Required to keep fajify safe for everyone.</p>
        <p className="mt-3 text-[13px]" style={{color:s.ink}}>Corporate registration (CAC) is recommended for business verification however other ID documents can be accepted if Corporate registration (CAC) is not available</p>
      </div>
      <div className="px-5 pb-32 flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{color:s.muted}}>ID Type</legend>
          {ID_TYPES.map(t=><label key={t.value} className="flex items-center gap-3 rounded-[14px] px-4 py-3.5" style={{background:idType===t.value?AMBER+'12':s.surface,border:`1.5px solid ${idType===t.value?AMBER:s.border}`,color:s.ink}}><input type="radio" name="business-evidence-type" checked={idType===t.value} onChange={()=>{setIdType(t.value);setIdFile(null);setFileError('')}}/><span>{t.label}</span></label>)}
        </fieldset>
        <label className="flex flex-col gap-2 rounded-[18px] p-5" style={{background:s.surface,border:`2px dashed ${s.border}`,color:s.ink}}>
          <span className="font-semibold">Upload ID document</span>
          <span className="text-[11px]" style={{color:s.muted}}>JPEG, PNG or PDF · up to 5 MB</span>
          <input aria-label="Upload ID document" type="file" accept="image/jpeg,image/png,application/pdf" disabled={!idType} onChange={event=>{const file=event.target.files?.[0];setIdFile(null);setFileError('');if(file){if(!validFile(file,['image/jpeg','image/png','application/pdf'])){setFileError('Choose a JPEG, PNG or PDF document up to 5 MB.');event.target.value='';return;}setIdFile(file);}}}/>
          {idFile&&<span className="break-all text-xs">Selected: {idFile.name}</span>}
        </label>
        <label className="flex flex-col gap-2 rounded-[18px] p-5" style={{background:s.surface,border:`2px dashed ${s.border}`,color:s.ink}}>
          <span className="font-semibold">Business Photos</span>
          <span className="text-[11px]" style={{color:s.muted}}>Clear photos showcasing your business</span>
          <span className="text-[11px]" style={{color:s.muted}}>JPEG or PNG · up to 5 photos, 5 MB each</span>
          <input aria-label="Business Photos" type="file" accept="image/jpeg,image/png" multiple onChange={event=>{const files=Array.from(event.target.files??[]);setPhotos([]);setFileError('');if(files.length>5||files.some(file=>!validFile(file,['image/jpeg','image/png']))){setFileError('Choose up to five JPEG or PNG photos, each up to 5 MB.');event.target.value='';return;}setPhotos(files);}}/>
          {photos.map((file,index)=><span key={index} className="break-all text-xs">Selected: {file.name}</span>)}
        </label>
        {fileError&&<p role="alert" className="text-sm" style={{color:s.ink}}>{fileError}</p>}
        {connected?<p className="text-xs" style={{color:s.muted}}>{correction?'New files will be added to your existing application.':'Selected files will be uploaded when you submit. If you refresh before submitting, select the files again.'}</p>:<p className="text-xs" style={{color:s.muted}}>Sign in to submit business evidence.</p>}
      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg}/>
    </>
  )

  // ── STEP 7: Location ──────────────────────────────────────────────────────────
  if (step === 7) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          Where are you<br/>located?
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>Customers nearby will discover you on fajify.</p>
      </div>
      <div className="px-5 pb-32 flex flex-col gap-4">
        {connected&&<LocationPicker value={point} onChange={setPoint} lookup={input=>platform('business/onboarding/location-search',input)}/>}
        <Field label="City" value={city} onChange={setCity} placeholder="City or town" s={s} />
        <Field label="LGA / Area"        value={lga}      onChange={setLga}      placeholder="e.g. Victoria Island, Lekki Phase 1" s={s} />
        <Field label="Closest Landmark"  value={landmark} onChange={setLandmark} placeholder="e.g. Near Eko Hotel"                 s={s} />
      </div>
      <Cta connected={connected} label="Continue" action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 8: Review & Submit ───────────────────────────────────────────────────
  const catObj   = CATEGORIES.find(c => c.id === category)
  const scaleObj = SCALES.find(sc => sc.id === scale)

  return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          Review your<br/>application
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>Check everything looks right before submitting.</p>
      </div>

      <div className="px-5 pb-8 flex flex-col gap-3">
        {[
          { title: 'Business Type', step: 1, content: catObj   ? `${catObj.emoji} ${catObj.label}`     : '—' },
          { title: 'Services',      step: 2, content: services.length > 0 ? services.map(id => SERVICES.find(sv => sv.id === id)?.label).join(', ') : '—' },
          { title: 'Scale',         step: 3, content: scaleObj ? `${scaleObj.emoji} ${scaleObj.label}` : '—' },
          { title: 'Contact',       step: 4, content: [fullName, email, phone].filter(Boolean).join(' · ') || '—' },
          { title: 'Business',      step: 5, content: [bizName, bizAddr].filter(Boolean).join(' — ')    || '—' },
          { title: 'Verification',  step: 6, content: evidence.length ? `${ID_TYPES.find(type=>type.value===idType)?.label??'Document'} · ${photos.length} business photo(s) selected` : correction ? 'Existing evidence remains attached' : 'Documents not selected' },
          { title: 'Location',      step: 7, content: [city, lga, landmark,point&&`${point.latitude}, ${point.longitude}`].filter(Boolean).join(' · ') || '—' },
        ].map(row => (
          <div key={row.title} className="rounded-[18px] p-4 flex items-start justify-between gap-3"
            style={{ background: s.surface, border: `1px solid ${s.border}` }}>
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: s.muted }}>{row.title}</p>
              <p className="text-[13px] font-semibold leading-snug" style={{ color: s.ink }}>{row.content}</p>
            </div>
            <button onClick={() => setStep(row.step)}
              className="text-[11px] font-black shrink-0 mt-0.5" style={{ color: connected ? (s.dark ? '#FBBF24' : '#8C5200') : AMBER }}>
              Edit
            </button>
          </div>
        ))}


      </div>

      <div className="sticky bottom-0 z-10 mt-auto mx-auto w-full max-w-[430px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:max-w-[720px]"
        style={{ background: s.bg }}>
        <button disabled={submitting} onClick={() => {if(connected){for(let current=1;current<8;current++){if(!canAdvance(current)){setStep(current);return;}}}void onComplete({businessName:bizName,evidence});}}
          className="w-full rounded-[18px] py-4 text-[15px] font-black text-white"
          style={{ background: AMBER, color:connected ? '#1A1A1A' : '#fff', boxShadow: '0 8px 32px rgba(245,158,11,0.3)' }}>
          {submitting ? 'Submitting…' : 'Submit Application'}
        </button>

      </div>
    </>
  )
}
