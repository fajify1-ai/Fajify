import {PasswordToggle} from '@faji/web-auth/visibility';
import { SocialOptions } from "@faji/web-auth/social"
import { BusinessPolicyConsent, BusinessVerificationNotice } from "@faji/web-auth/businessPolicy"
import { useState } from "react"
import { passwordsMatch } from "@faji/web-auth/password"
import FajifyLogo from "../components/FajifyLogo"
import { customerLanguages, useCustomerLanguage } from '../store/customerLanguage'
import { useBusinessLanguage } from "@faji/business-web/connected/businessLanguage"

type AuthMode = "signin" | "register"

type Props = {
  initialMode: AuthMode
  onBack: () => void
  handoffPending?: boolean
  onComplete: () => void
  authenticate?: (mode: AuthMode, form: {name:string;email:string;phone:string;password:string;termsAccepted:boolean;rememberMe:boolean}) => Promise<void>
  onRecovery?: () => void
  businessExperience?: boolean
}

export default function CustomerAuthScreen({ initialMode, onBack, onComplete, authenticate, onRecovery, businessExperience = false, handoffPending = false }: Props) {
  const { code, choose, tr } = useCustomerLanguage()
  const business = useBusinessLanguage()
  const t = businessExperience ? business.tr : tr
  const [submitting,setBusy] = useState(false)
  const busy = submitting || handoffPending
  const [error,setError] = useState('')
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm,setShowConfirm]=useState(false);
  const [confirmPassword, setConfirmPassword] = useState("")
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
  })
  const [rememberMe,setRememberMe]=useState(false)
  const [termsAccepted,setTermsAccepted] = useState(false)

  const update = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }))
  const heading = businessExperience ? "Your operation, clearly managed." : "We simplify the planning. You enjoy the moments."
  const description = businessExperience
    ? "Manage reservations, orders, availability, performance and payouts from one responsive workspace."
    : "Save places, manage bookings, keep every ticket together and make plans without the back-and-forth."

  return (
    <main data-account={businessExperience?"business":"customer"} data-form={mode} data-connected-auth={authenticate ? true : undefined} className="grid min-h-screen bg-white font-[family-name:var(--font-ui)] lg:grid-cols-[1.18fr_1fr]">
      {!authenticate && <p role="note" style={{position:"fixed",bottom:8,left:8,zIndex:9999,background:"white",color:"#363437",padding:"8px 12px",borderRadius:8,fontSize:12}}>{t("Visual preview only · No account is created or signed in")}</p>}
      <section className={`relative hidden min-h-screen overflow-hidden lg:block ${businessExperience ? "bg-[#171717]" : "bg-[#171313]"}`}>
        <img
          src={businessExperience ? "/reference/v2/bottles.jpg" : "/reference/d8af0027ad38dbe5.jpg"}
          alt={t(businessExperience ? "A busy restaurant prepared for service" : "Friends enjoying an evening together")}
          fetchPriority="high" className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/15" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white xl:p-16">
          <p className={`text-xs font-bold uppercase tracking-[0.18em] ${businessExperience ? "text-white/60" : "text-[#FF8A85]"}`}>{businessExperience ? "fajify Business" : "fajify"}</p>
          <h1 className="mt-4 max-w-xl text-4xl font-black leading-[1.02] tracking-[-0.055em]">
            {t(heading)}
          </h1>
          <p className="mt-5 max-w-lg text-sm font-medium leading-6 text-white/70">
            {t(description)}
          </p>
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-16 xl:px-24">
        <div className={businessExperience?"v2-auth-header flex flex-wrap items-center justify-between gap-2":"flex flex-wrap items-center justify-between gap-2"}>
        <button onClick={onBack} className="flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-bold text-[#5F5A5B] hover:bg-[#F5F5F5]">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          {businessExperience?<span className="sr-only">{t("Back")}</span>:t("Back")}
        </button>
        {businessExperience&&<div className="v2-auth-brand"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></div>}
        {!businessExperience&&<label className="flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-bold text-[#5F5A5B]">
          <span>{t('Language')}</span>
          <select
            className="max-w-full rounded-lg border border-[#E4E4E4] bg-white px-2 py-1.5 text-[#1A1A1A]"
            value={code}
            onChange={event=>choose(event.target.value)}
          >
            {Object.entries(customerLanguages).map(([value, label]) => <option key={value} value={value} lang={value}>{label}</option>)}
          </select>
        </label>}
        </div>

        <div className="mx-auto flex w-full max-w-[364px] flex-1 flex-col justify-center py-10">
          <div className="mb-6">
            {!businessExperience&&<FajifyLogo />}
            {businessExperience&&mode==="register"&&<div className="v2-auth-step" aria-label={t("Account creation, step 1 of 9")}><span aria-hidden="true"/><span>1/9</span></div>}
            <h2 className={`mt-6 ${businessExperience ? "text-2xl" : "text-3xl"} font-black tracking-[-0.045em] text-[#1A1A1A]`}>
              {mode === "signin" ? t("Welcome back") : businessExperience ? t("Create your business account") : t("Create your account")}
            </h2>
            <p className="mt-2 text-sm font-medium text-[#777477]">
              {businessExperience
                ? mode === "signin" ? t("Log in to manage your bookings, tickets and payouts.") : t("Set up your business in a few minutes. Run more than one? Add each with the same email and pick one when you log in.")
                : mode === "signin"
                ? t("Sign in to manage your plans and bookings.")
                : t("Join fajify and keep every experience in one place.")}
            </p>
          </div>

          <form
            aria-busy={busy} className="auth-credentials flex flex-col gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              if(busy)return
              setError('')
              if(mode==='register'&&!passwordsMatch(form.password,confirmPassword)){
                setError('Passwords do not match.')
                return
              }
              if(!authenticate){onComplete();return}
              setBusy(true)
              try{
                await authenticate(mode,{...form,email:form.email.trim(),phone:form.phone.replace(/\s/g,""),termsAccepted,rememberMe})
              }catch(error){setError(error instanceof Error?error.message:'Sign-in unavailable. Please retry.')}finally{setBusy(false)}
            }}
          >
            {mode === "register" && (
              <label className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#4F4A4B]">{t("Full name")}</span>
                <input
                  required={!!authenticate}
                  autoComplete="name"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder={t("Your full name")}
                  className="h-14 rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 text-sm font-medium outline-none focus:border-[#FA3F38]"
                />
              </label>
            )}

            {mode === "register" && businessExperience && (
              <label className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#4F4A4B]">{t("Phone number")}</span>
                <input
                  type="tel"
                  required={!!authenticate}
                  pattern="\+[1-9][0-9]{6,14}"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value.replace(/\s/g,""))}
                  autoComplete="tel" title={t("Include country code, for example +2348012345678")} placeholder="+2348012345678"
                  className="h-14 rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 text-sm font-medium outline-none focus:border-[#FA3F38]"
                />
              </label>
            )}

            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#4F4A4B]">{t("Email address")}</span>
              <input
                type="email"
                required={!!authenticate}
                autoComplete="email"
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
                placeholder={businessExperience?"you@business.com":"you@example.com"}
                className="h-14 rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 text-sm font-medium outline-none focus:border-[#FA3F38]"
              />
            </label>



            {mode === "register" && !businessExperience && (
              <label className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#4F4A4B]">{t("Phone number")}</span>
                <input
                  type="tel"
                  required={!!authenticate}
                  pattern="\+[1-9][0-9]{6,14}"
                  value={form.phone}
                  onChange={(event) => update("phone", event.target.value.replace(/\s/g,""))}
                  autoComplete="tel" title={t("Include country code, for example +2348012345678")} placeholder="+2348012345678"
                  className="h-14 rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 text-sm font-medium outline-none focus:border-[#FA3F38]"
                />
              </label>
            )}

            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#4F4A4B]">{t("Password")}</span>
              <span className="relative flex h-14 items-center overflow-hidden rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] focus-within:border-[#FA3F38] focus-within:ring-2 focus-within:ring-[#FA3F38]/10">
                <input
                  aria-label={t("Password")}
                  type={showPassword ? "text" : "password"}
                  required={!!authenticate}
                  minLength={authenticate && mode==='register'?12:undefined}
                  maxLength={128}
                  autoComplete={mode==='signin'?'current-password':'new-password'}
                  value={form.password}
                  onChange={(event) => {
                    update("password", event.target.value)
                    if(error)setError('')
                  }}
                  placeholder={mode === "register" ? t("At least 12 characters") : t(businessExperience?"Your password":"Enter your password")}
                  className="h-full min-w-0 flex-1 rounded-l-2xl border-0 bg-transparent pl-4 pr-1 text-sm font-medium outline-none ring-0"
                />
                <PasswordToggle translate={t} visible={showPassword} toggle={()=>setShowPassword(value=>!value)}/>
              </span>
            </label>

            {mode === "register" && (
              <label className="flex flex-col gap-2">
                <span className="text-xs font-bold text-[#4F4A4B]">{t("Confirm password")}</span>
                <span className="relative flex h-14 items-center overflow-hidden rounded-2xl border border-[#E4E4E4] bg-[#FAFAFA] focus-within:border-[#FA3F38] focus-within:ring-2 focus-within:ring-[#FA3F38]/10">
                <input
                  aria-label={t("Confirm password")} type={showConfirm ? "text" : "password"}
                  required
                  minLength={authenticate ? 12 : undefined}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value)
                    if(error)setError('')
                  }}
                  placeholder={t("Re-enter your password")}
                  className="h-full min-w-0 flex-1 border-0 bg-transparent pl-4 pr-1 text-sm font-medium outline-none"
                />
                <PasswordToggle translate={t} confirmation visible={showConfirm} toggle={()=>setShowConfirm(value=>!value)}/>
                </span>
              </label>
            )}

            {mode === "signin" && (
              <div className={businessExperience?"flex items-center justify-end":"flex items-center justify-between"}>
                {!businessExperience&&<label className="flex items-center gap-2 text-xs font-semibold text-[#6F696A]">
                  <input type="checkbox" checked={rememberMe} onChange={e=>setRememberMe(e.target.checked)} className="h-4 w-4 accent-[#FA3F38]" />
                  {t("Remember me")}
                </label>}
                {onRecovery&&<button type="button" onClick={onRecovery} className="text-xs font-bold text-[#FA3F38]">{t(businessExperience?"Forgotten password?":"Forgot password?")}</button>}
              </div>
            )}

            {mode === "register" && (businessExperience?<BusinessPolicyConsent checked={termsAccepted} onChange={setTermsAccepted} required={!!authenticate} translate={t}/>:
              <label className="flex items-start gap-3 text-xs font-semibold leading-5 text-[#6F696A]">
                <input
                  type="checkbox"
                  required={!!authenticate}
                  checked={termsAccepted}
                  onChange={(event) => setTermsAccepted(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#FA3F38]"
                />
                <span lang="en">I agree to the Fajify Terms &amp; Conditions and Privacy Policy.</span>
              </label>
            )}

            {businessExperience&&mode==="register"&&<BusinessVerificationNotice translate={t}/>}
            <button type="submit" disabled={busy} className="mt-2 h-14 rounded-2xl bg-[#FA3F38] text-sm font-black text-white transition hover:bg-[#E9352F]">
              {busy?t("Please wait…"):mode === "signin" ? businessExperience?t("Log in"):t("Sign in") : t(businessExperience?"Continue":"Create account")}
            </button>
            {error&&<p role="alert" className="text-sm text-red-700">{t(error)}</p>}
          </form>
          {authenticate && <SocialOptions business={businessExperience} translate={t} register={mode === "register"} />}

          <p className="mt-6 text-center text-sm font-medium text-[#777477]">
            {mode === "signin" ? t(businessExperience?"New to Fajify Business?":"New to fajify?") : t("Already have an account?")}
            <button
              type="button" disabled={busy} onClick={() => {
                if(authenticate)window.location.assign((businessExperience?"/business":"")+(mode==="signin"?"/register":"/login"))
                else setMode(mode === "signin" ? "register" : "signin")
              }}
              className="ml-1.5 font-black text-[#FA3F38]"
            >
              {mode === "signin" ? businessExperience?t("Create an account"):t("Create an account") : t(businessExperience?"Log in":"Sign in")}
            </button>
          </p>

        </div>
      </section>
    </main>
  )
}
