import {fillMessage,type MessageValues} from '@faji/web-ui/language'
import {LocationPicker,isCoordinate,type Coordinates} from '@faji/web-ui/location'
import {platform} from '@faji/web-ui/client'
import {snapshotEvidence,validVerificationFile} from '../../connected/verificationUpload'
import { useState, useEffect, useRef } from 'react'
import { useDarkMode } from '../store/darkMode'

export type OnboardingDraft={step:number;businessName:string;fields?:string};
export type BusinessEvidence={file:File;documentType:string};
export type BusinessSubmission={businessName:string;evidence?:BusinessEvidence[]};
type Props = { translate?: (copy:string,values?:MessageValues)=>string; submissionError?:string; light?:boolean; onComplete: (draft?: BusinessSubmission) => void | Promise<void>; onBack: () => void; connected?: boolean; submitting?: boolean; initialDraft?: OnboardingDraft; correction?:boolean; onDraftChange?: (draft:OnboardingDraft)=>void }

const RED = '#FA3F38'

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

function StepHeader({ step, s, onPrev, tr }: { step: number; s: S; onPrev: () => void; tr:(copy:string)=>string }) {
  return (
    <div className="relative px-5 pt-14 pb-4" style={{ background: s.bg }}>
      <div className="flex items-center gap-2 mb-5">
        <button aria-label={tr("Go back")} onClick={onPrev}
          className="h-9 w-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: s.surface, border: `1px solid ${s.border}` }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={s.ink} strokeWidth="2.2">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div className="flex-1 h-1.5 rounded-full overflow-hidden"
          style={{ background: s.dark ? '#222' : '#E8E8E8' }}>
          <div className="h-full rounded-full transition-all duration-300"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%`, background: RED }} />
        </div>
        <span className="text-[11px] font-black shrink-0" style={{ color: s.muted }}>
          {step}/{TOTAL_STEPS}
        </span>
      </div>
    </div>
  )
}

// ── Field — module-level so inputs keep focus across re-renders ───────────────

function Field({ label, value, onChange, placeholder, type = 'text', descriptionId, maxLength, s }: {
  label: string; value: string; onChange: (v: string) => void
  placeholder?: string; type?: string; descriptionId?: string; maxLength?: number; s: S
}) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: s.muted }}>
        {label}
      </p>
      <input
        aria-label={label} maxLength={maxLength} aria-describedby={descriptionId} type={type} value={value} placeholder={placeholder}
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
    <div className="onboarding-actions mx-auto w-full max-w-[430px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:max-w-[720px]"
      style={{ background: bg }}>
      <button onClick={action} disabled={disabled}
        className="w-full rounded-[18px] py-4 text-[15px] font-black text-white transition-opacity"
        style={{ background:connected?(disabled?'#65656c':'#ce2823'):RED,color:'#fff',opacity:disabled&&!connected?0.35:1 }}>
        {label}
      </button>
    </div>
  )
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function BusinessOnboardingScreen({ translate, submissionError,light,onComplete, onBack, connected = false, submitting = false, initialDraft, onDraftChange, correction=false }: Props) {
  const tr = translate ?? fillMessage
  const {dark:preferredDark}=useDarkMode()
  const dark=light===undefined?preferredDark:!light
  const [pendingPin,setPendingPin]=useState(false)

  const fields=JSON.parse(initialDraft?.fields??'{}') as Record<string,string|string[]|number>;
  // V2 corrections preserve the authoritative expression and location. These
  // are not legacy business-type or map editing steps.
  const v2Correction=correction&&typeof fields.v2==='string';
  const retainedSetup=v2Correction?JSON.parse(String(fields.v2)) as {kind:'restaurant'|'tickets';categoryLabel:string;locationDeferred?:boolean}:undefined;
  const firstEditableStep=v2Correction?4:1;
  const restoredStep=Math.max(firstEditableStep,initialDraft?.step??1);
  const [step, setStep] = useState(v2Correction&&restoredStep===7?8:restoredStep)

  const [category,    setCategory]    = useState(String(fields.category??''))
  const [services,    setServices]    = useState<string[]>(Array.isArray(fields.services)?fields.services:[])
  const [scale,       setScale]       = useState(String(fields.scale??''))
  const [fullName,    setFullName]    = useState(String(fields.fullName??''))
  const [email,       setEmail]       = useState(String(fields.email??''))
  const [phone,       setPhone]       = useState(String(fields.phone??''))
  const [bizName,     setBizName]     = useState(initialDraft?.businessName??'')
  const [regNum,      setRegNum]      = useState(String(fields.regNum??''))
  const [certificateName,setCertificateName]=useState(String(fields.certificateName??''))
  const [bizAddr,     setBizAddr]     = useState(String(fields.bizAddr??''))
  const [idType, setIdType] = useState(String(fields.idType??''))
  const [idFile, setIdFile] = useState<File|null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([])
  useEffect(()=>{
    const urls=photos.map(file=>URL.createObjectURL(file))
    setPhotoPreviews(urls)
    return ()=>urls.forEach(url=>URL.revokeObjectURL(url))
  },[photos])
  const [fileError, setFileError] = useState('')
  const [reading,setReading]=useState(false)
  const readingRef=useRef(false)
  async function selectEvidence(input:HTMLInputElement,photosOnly:boolean){
    const files=Array.from(input.files??[])
    input.value=''
    if(!files.length||readingRef.current)return
    readingRef.current=true
    setReading(true)
    setFileError('')
    if(photosOnly)setPhotos([]);else setIdFile(null)
    try{
      const types=['image/jpeg','image/png']
      if(!photosOnly)types.push('application/pdf')
      if(files.length>(photosOnly?5:1)||files.some(file=>!validVerificationFile(file,types)))
        throw Error(photosOnly?tr("Choose up to five JPEG or PNG photos, each up to 5 MB."):tr("Choose a JPEG, PNG or PDF document up to 5 MB."))
      const copies=await Promise.all(files.map(snapshotEvidence))
      if(photosOnly)setPhotos(copies);else setIdFile(copies[0])
    }catch(error){
      setFileError((photosOnly?tr("Business photos"):tr("ID document"))+' · '+tr(error instanceof Error?error.message:tr("Select the file again.")))
    }finally{readingRef.current=false;setReading(false)}
  }
  const evidence:BusinessEvidence[]=[...(idFile&&idType?[{file:idFile,documentType:idType}]:[]),...photos.map(file=>({file,documentType:'business_photo'}))]
  const [city,        setCity]        = useState(String(fields.city??''))
  const [lga,         setLga]         = useState(String(fields.lga??''))
  const [landmark,    setLandmark]    = useState(String(fields.landmark??''))

  const [point,setPoint]=useState<Coordinates|null>(()=>{
    const initial={latitude:typeof fields.latitude==="number"?fields.latitude:NaN,longitude:typeof fields.longitude==="number"?fields.longitude:NaN};
    return isCoordinate(initial)?initial:null;
  })
  const [manual,setManual]=useState(()=>!point&&Boolean(bizAddr||city||lga||landmark))
  useEffect(()=>{onDraftChange?.({step,businessName:bizName,fields:JSON.stringify({category,services,scale,fullName,email,phone,regNum,certificateName:regNum?certificateName:'',bizAddr,city,lga,landmark,idType,...point,...(v2Correction?{v2:fields.v2}:{})})});},[step,bizName,category,services,scale,fullName,email,phone,regNum,certificateName,bizAddr,city,lga,landmark,idType,point,onDraftChange,v2Correction,fields.v2]);


  const s: S = {
    bg:      dark ? '#0A0A0A' : '#F7F7F7',
    surface: dark ? '#191919' : '#FFFFFF',
    ink:     dark ? '#F5F5F5' : '#1C1C1E',
    muted:   dark ? '#A3A3A3' : '#737373',
    border:  dark ? '#2B2B2B' : '#E9E9E9',
    inputBg: dark ? '#141414' : '#F4F4F4',
    subBg:   dark ? '#141414' : '#F2F2F2',
    dark,
  }

  const toggleService = (id: string) =>
    setServices(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const phoneValid=/^(?:0[1-9]\d{9}|\+234[1-9]\d{9}|\+(?!234)[1-9]\d{7,14})$/.test(phone.replace(/[\s()-]/g,''))
  const phoneHint='Enter 11 digits starting with 0, or +234 followed by 10 digits. For other countries, include the country code.'

  const canAdvance = (current = step) => {
    if(v2Correction&&(current<firstEditableStep||current===7))return true;
    if (current === 1) return !!category
    if (current === 2) return services.length > 0
    if (current === 3) return !!scale
    if (current === 4) return fullName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && phoneValid && phone.trim().length <= 30
    if (current === 5) return bizName.trim().length >= 2 && bizName.trim().length <= 120 && (connected || !!bizAddr.trim())
    if (current === 6) return !reading && !fileError && (correction ? (!idFile || !!idType) : !!(idType && idFile && photos.length))
    if (current === 7 && connected&&!manual&&(!point||pendingPin)) return false
    if (current === 7) return !!bizAddr.trim()&&!!city.trim()&&!!lga.trim()&&bizAddr.length<=1000&&city.length<=120&&lga.length<=120&&landmark.length<=300
    return true
  }

  const next = () => { if (step < TOTAL_STEPS) {setStep(n => v2Correction&&n===6?8:n+1);window.scrollTo(0,0);} }
  const prev = () => { setPendingPin(false);if (step > firstEditableStep) {setStep(n => v2Correction&&n===8?6:n-1);window.scrollTo(0,0);} else onBack() }

  const wrap = (children: React.ReactNode) => (
    <div className="business-onboarding min-h-screen flex flex-col w-full font-[family-name:var(--font-ui)]"
      data-step={step} data-theme={dark?"dark":"light"} style={{ background:s.bg,color:s.ink }}>
      <StepHeader tr={tr} step={step} s={s} onPrev={prev} />
      {children}
    </div>
  )

  // ── STEP 1: Category ──────────────────────────────────────────────────────────
  if (step === 1) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("What best describes your business?") === "What best describes your business?" ? <>What best describes<br/>your business?</> : tr("What best describes your business?")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("We'll tailor your fajify experience around this.")}</p>
      </div>
      <div className="px-5 pb-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:px-10 lg:px-16">
        {CATEGORIES.map(c => (
          <button key={c.id} onClick={() => setCategory(c.id)}
            className="rounded-[20px] p-4 text-left transition-all"
            style={{
              background: category === c.id ? RED + '15' : s.surface,
              border: `2px solid ${category === c.id ? RED : s.border}`,
            }}>
            <p className="text-[28px] mb-2">{c.emoji}</p>
            <p className="text-[13px] font-black leading-tight" style={{ color: s.ink }}>{tr(c.label)}</p>
            <p className="text-[11px] mt-0.5 leading-snug" style={{ color: s.muted }}>{tr(c.sub)}</p>
          </button>
        ))}
      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 2: Services ──────────────────────────────────────────────────────────
  if (step === 2) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("What will you offer through fajify?") === "What will you offer through fajify?" ? <>What will you offer<br/>through fajify?</> : tr("What will you offer through fajify?")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("Select all that apply. You can change this later.")}</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-2.5">
        {SERVICES.map(svc => {
          const active = services.includes(svc.id)
          return (
            <button key={svc.id} onClick={() => toggleService(svc.id)}
              className="flex items-center gap-4 rounded-[16px] px-4 py-4 text-left transition-all"
              style={{
                background: active ? RED + '12' : s.surface,
                border: `1.5px solid ${active ? RED : s.border}`,
              }}>
              <div className="h-5 w-5 rounded-[6px] flex items-center justify-center shrink-0 transition-all"
                style={{
                  background: active ? RED : (s.dark ? '#2B2B2B' : '#E9E9E9'),
                  border: `1.5px solid ${active ? RED : s.border}`,
                }}>
                {active && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                )}
              </div>
              <p className="text-[14px] font-semibold" style={{ color: s.ink }}>{tr(svc.label)}</p>
            </button>
          )
        })}
      </div>
      <Cta connected={connected} label={tr("Continue — {count} selected", { count: services.length })} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 3: Scale ─────────────────────────────────────────────────────────────
  if (step === 3) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("How big is your operation?") === "How big is your operation?" ? <>How big is your<br/>operation?</> : tr("How big is your operation?")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("This helps us recommend the right plan for you.")}</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3">
        {SCALES.map(sc => (
          <button key={sc.id} onClick={() => setScale(sc.id)}
            className="flex items-center gap-4 rounded-[20px] px-5 py-4 text-left transition-all"
            style={{
              background: scale === sc.id ? RED + '12' : s.surface,
              border: `2px solid ${scale === sc.id ? RED : s.border}`,
            }}>
            <p className="text-[28px]">{sc.emoji}</p>
            <div className="flex-1">
              <p className="text-[15px] font-black" style={{ color: scale === sc.id ? (connected ? (dark ? '#FF9690' : '#AC211D') : RED) : s.ink }}>{tr(sc.label)}</p>
              <p className="text-[12px] mt-0.5" style={{ color: s.muted }}>{tr(sc.sub)}</p>
            </div>
            {scale === sc.id && (
              <div className="h-6 w-6 rounded-full flex items-center justify-center" style={{ background: RED }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 4: Contact info ──────────────────────────────────────────────────────
  if (step === 4) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("Tell us about yourself") === "Tell us about yourself" ? <>Tell us about<br/>yourself</> : tr("Tell us about yourself")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("This is the primary contact for this business account.")}</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3.5">
        <Field label={tr("Full Name")}     value={fullName} onChange={setFullName} placeholder="Ada Okafor"          s={s} />
        <Field label={tr("Email Address")} value={email}    onChange={setEmail}    placeholder="ada@business.com" type="email" s={s} />
        <div>
          <Field label={tr("Phone Number")} value={phone} onChange={setPhone} placeholder="+234 801 234 5678" type="tel" descriptionId="business-phone-format" s={s} />
          <p id="business-phone-format" className="mt-1 text-xs" style={{color:s.muted}}>{tr(phoneHint)}</p>
        </div>

      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 5: Business info ─────────────────────────────────────────────────────
  if (step === 5) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("Your business details") === "Your business details" ? <>Your business<br/>details</> : tr("Your business details")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("This appears on your fajify listing for customers to see.")}</p>
      </div>
      <div className="px-5 pb-8 flex flex-col gap-3.5">
        <Field label={tr("Business Name")}                       value={bizName} onChange={setBizName} placeholder="e.g. Shiro Lagos"               s={s} />
        <Field label={tr("CAC / Registration Number (optional)")} value={regNum}  onChange={setRegNum}  placeholder="RC-123456"                       s={s} />
        {correction&&regNum&&<Field label={tr("Registered certificate name (optional)")} value={certificateName} onChange={setCertificateName} maxLength={120} placeholder={tr("Name on the certificate")} s={s} />}
        {!connected&&<Field label={tr("Business Address")} value={bizAddr} onChange={setBizAddr} placeholder="12 Admiralty Way, Lekki, Lagos" s={s} />}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: s.muted }}>
            {tr("Category (from earlier)")}
          </p>
          <div className="rounded-[14px] px-4 py-3.5 flex items-center gap-3"
            style={{ background: RED + '12', border: `1.5px solid ${RED}40` }}>
            <p className="text-[22px]">{CATEGORIES.find(c => c.id === category)?.emoji}</p>
            <div>
              <p className="text-[14px] font-black" style={{ color: connected ? (s.dark ? '#FF9690' : '#AC211D') : RED }}>
                {retainedSetup?(retainedSetup.kind==='tickets'?tr('Ticketing'):tr('Reservations'))+(retainedSetup.categoryLabel?' · '+tr(retainedSetup.categoryLabel):''):tr(CATEGORIES.find(c => c.id === category)?.label ?? "")}
              </p>
              {!v2Correction&&<button onClick={() => setStep(1)} className="text-[11px] font-medium" style={{ color: s.muted }}>
                {tr("Change →")}
              </button>}
            </div>
          </div>
        </div>
      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // Step 6: Business evidence (separate from account identity verification).
  if (step === 6) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{color:s.ink}}>{tr("Verify your business")}</h1>
        <p className="text-[13px]" style={{color:s.muted}}>{tr("Required to keep fajify safe for everyone.")}</p>
        <p className="mt-3 text-[13px]" style={{color:s.ink}}>{tr("Corporate registration (CAC) is recommended for business verification however other ID documents can be accepted if Corporate registration (CAC) is not available")}</p>
      </div>
      <div className="px-5 pb-5 flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{color:s.muted}}>{tr("ID Type")}</legend>
          {ID_TYPES.map(t=><label key={t.value} className="evidence-choice rounded-[14px] px-4 py-3.5" style={{display:'flex',flexDirection:'row',alignItems:'center',gap:12,background:idType===t.value?RED+'12':s.surface,border:`1.5px solid ${idType===t.value?RED:s.border}`,color:s.ink}}><input type="radio" disabled={reading} name="business-evidence-type" checked={idType===t.value} style={{appearance:'none',width:20,height:20,minHeight:20,flex:'0 0 20px',margin:0,padding:0,borderRadius:'50%',border:`2px solid ${idType===t.value?RED:s.muted}`,background:idType===t.value?`radial-gradient(circle, ${RED} 0 44%, transparent 48%)`:'transparent'}} onChange={()=>{setIdType(t.value);setIdFile(null);setFileError('')}}/><span className="text-[13px] font-semibold">{tr(t.label==="Driver's License" ? "Driver’s License" : t.label)}</span></label>)}
        </fieldset>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{color:s.muted}}>{tr("Upload ID document")}</p>
          <label className="rounded-[18px] py-5 px-4 cursor-pointer" style={{position:'relative',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:8,textAlign:'center',background:idFile?'#22C55E15':s.surface,border:`2px dashed ${idFile?'#22C55E':s.border}`,color:s.ink,opacity:idType?1:0.6}}>
            <input key={idType} aria-label={tr("Upload ID document")} type="file" accept="image/jpeg,image/png,application/pdf" disabled={!idType||reading} style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:0,cursor:idType?'pointer':'not-allowed'}} onChange={event=>void selectEvidence(event.currentTarget,false)}/>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={idFile?'#22C55E':s.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{idFile?<path d="m5 12 4 4L19 6"/>:<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 8 5-5 5 5M12 3v12"/></>}</svg>
            <span className="text-[13px] font-semibold break-all" style={{color:idFile?'#22C55E':s.ink}}>{idFile?idFile.name:tr("Choose document")}</span>
            <span className="text-[11px]" style={{color:s.muted}}>{idFile?tr("Tap to replace"):tr("JPEG, PNG or PDF · up to 5 MB")}</span>
          </label>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{color:s.muted}}>{tr("Business Photos")}</p>
          <label className="rounded-[18px] py-5 px-4 cursor-pointer" style={{position:'relative',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:8,textAlign:'center',background:photos.length?'#22C55E15':s.surface,border:`2px dashed ${photos.length?'#22C55E':s.border}`,color:s.ink}}>
            <input aria-label={tr("Business Photos")} type="file" accept="image/jpeg,image/png" multiple style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:0,cursor:'pointer'}} disabled={reading} onChange={event=>void selectEvidence(event.currentTarget,true)}/>
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={photos.length?'#22C55E':s.muted} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4H10L8 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4Z"/><circle cx="12" cy="14" r="4"/></svg>
            <span className="text-[13px] font-semibold" style={{color:photos.length?'#22C55E':s.ink}}>{photos.length?tr("{count} photo(s) selected", { count: photos.length }):tr("Choose business photos")}</span>
            <span className="text-[11px]" style={{color:s.muted}}>{tr("Clear photos showcasing your business")}</span>
            <span className="text-[11px]" style={{color:s.muted}}>{tr("JPEG or PNG · up to 5 photos, 5 MB each")}</span>
          </label>
          {photoPreviews.length>0&&<ul className="mt-3 flex flex-wrap gap-3" aria-label={tr("Selected business photos")}>
            {photos.map((file,index)=>photoPreviews[index]&&<li key={photoPreviews[index]} className="w-24">
              {/* Blob URLs preview local files before they are uploaded. */}
              <img src={photoPreviews[index]} alt="" className="h-20 w-24 rounded-lg object-cover"/>
              <span className="block break-words text-xs">{file.name}</span>
            </li>)}
          </ul>}
        </div>
        {reading&&<p role="status">{tr("Checking selected files…")}</p>}
        {fileError&&<p role="alert" className="text-sm" style={{color:s.ink}}>{fileError}</p>}
        {connected?(!correction&&(idFile||photos.length>0)&&<p className="text-xs" style={{color:s.muted}}>{tr("If you refresh before submitting, select the files again.")}</p>):<p className="text-xs" style={{color:s.muted}}>{tr("Sign in to submit business evidence.")}</p>}
      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg}/>
    </>
  )

  // ── STEP 7: Location ──────────────────────────────────────────────────────────
  if (step === 7) return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("Where is your business?")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("Choose a map pin or enter the address of your first branch.")}</p>
      </div>
      <div className="px-5 pb-5 flex flex-col gap-4">
        {connected&&<button type="button" className="rounded-[14px] px-4 py-3.5 text-[14px] font-bold border"
          style={{color:s.ink,background:s.inputBg,borderColor:s.border}}
          onClick={()=>{setPendingPin(false);setPoint(null);setManual(!manual)}}>
          {manual?tr("Use search or a map pin"):tr("Enter address manually")}
        </button>}
        {connected&&!manual?<LocationPicker translate={translate} address={bizAddr} onPending={setPendingPin} value={point}
          onConfirm={({latitude,longitude,address,city,area})=>{
            setPoint({latitude,longitude});setBizAddr(address);setCity(city);setLga(area);setLandmark('');
          }} lookup={input=>platform('business/onboarding/location-search',input)}/>:<>
          {connected&&<>
            <p style={{color:s.muted}}>{tr("You can submit without a map pin. Add a pin later in Location & Contact to help customers find you nearby.")}</p>
            <Field label={tr("Business address")} maxLength={1000} value={bizAddr} onChange={setBizAddr} placeholder="12 Admiralty Way, Lekki" s={s} />
          </>}
          <Field label={tr("City")} maxLength={120} value={city} onChange={setCity} placeholder={tr("City or town")} s={s} />
          <Field label={tr("LGA / Area")} maxLength={120} value={lga} onChange={setLga} placeholder="e.g. Victoria Island, Lekki Phase 1" s={s} />
          <Field label={tr("Closest Landmark (optional)")} maxLength={300} value={landmark} onChange={setLandmark} placeholder="e.g. Near Eko Hotel" s={s} />
        </>}
      </div>
      <Cta connected={connected} label={tr("Continue")} action={next} disabled={!canAdvance()} bg={s.bg} />
    </>
  )

  // ── STEP 8: Review & Submit ───────────────────────────────────────────────────
  const catObj   = CATEGORIES.find(c => c.id === category)
  const scaleObj = SCALES.find(sc => sc.id === scale)

  return wrap(
    <>
      <div className="px-5 pb-4">
        <h1 className="text-[26px] font-black leading-tight mb-1" style={{ color: s.ink }}>
          {tr("Review your application") === "Review your application" ? <>Review your<br/>application</> : tr("Review your application")}
        </h1>
        <p className="text-[13px]" style={{ color: s.muted }}>{tr("Check everything looks right before submitting.")}</p>
      </div>

      <div className="px-5 pb-8 flex flex-col gap-3">
        {[
          { title: 'Business Type', step: 1, content: retainedSetup?(retainedSetup.kind==='tickets'?tr('Ticketing'):tr('Reservations'))+(retainedSetup.categoryLabel?' · '+tr(retainedSetup.categoryLabel):''):catObj?`${catObj.emoji} ${tr(catObj.label)}`:'—' },
          { title: 'Services',      step: 2, content: services.length > 0 ? services.map(id => tr(SERVICES.find(sv => sv.id === id)?.label ?? "")).join(', ') : '—' },
          { title: 'Scale',         step: 3, content: scaleObj ? `${scaleObj.emoji} ${tr(scaleObj.label)}` : '—' },
          { title: 'Contact',       step: 4, content: [fullName, email, phone].filter(Boolean).join(' · ') || '—' },
          { title: 'Business',      step: 5, content: [bizName, bizAddr].filter(Boolean).join(' — ')    || '—' },
          { title: 'Verification',  step: 6, content: evidence.length ? `${tr(ID_TYPES.find(type=>type.value===idType)?.label??"Document")} · ${tr("{count} business photo(s) selected", { count: photos.length })}` : correction ? tr("Existing evidence remains attached") : tr("Documents not selected") },
          ...(retainedSetup?.kind==='tickets'?[]:[{ title: 'Location',      step: 7, content: v2Correction?tr('Location changes are managed in business settings.'):[city, lga, landmark].filter(Boolean).join(' · ') || '—' }]),
        ].filter(row=>!v2Correction||row.step!==3||!!scaleObj).map(row => (
          <div key={tr(row.title)} className="rounded-[18px] p-4 flex items-start justify-between gap-3"
            style={{ background: s.surface, border: `1px solid ${s.border}` }}>
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: s.muted }}>{row.title}</p>
              <p className="text-[13px] font-semibold leading-snug" style={{ color: s.ink }}>{row.content}</p>
            </div>
            {(!v2Correction||row.step>=firstEditableStep&&row.step!==7)&&<button onClick={() => setStep(row.step)}
              className="text-[11px] font-black shrink-0 mt-0.5" style={{ color: connected ? (s.dark ? '#FF9690' : '#AC211D') : RED }}>
              {tr("Edit")}
            </button>}
          </div>
        ))}


      </div>

      <div className="onboarding-actions mx-auto w-full max-w-[430px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:max-w-[720px]"
        style={{ background: s.bg }}>
        {submissionError&&<p role="alert" className="onboarding-error">{submissionError}</p>}
        <button disabled={submitting} onClick={() => {if(connected){for(let current=1;current<8;current++){if(!canAdvance(current)){setStep(current);return;}}}void onComplete({businessName:bizName,evidence});}}
          className="w-full rounded-[18px] py-4 text-[15px] font-black text-white"
          style={{ background: RED, color:'#fff', opacity:submitting?0.65:1, boxShadow:'0 8px 32px rgba(206,40,35,0.22)' }}>
          {submitting ? tr("Submitting…") : tr("Submit Application")}
        </button>

      </div>
    </>
  )
}
