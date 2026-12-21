import { useState } from 'react'
import { IconMapPin } from './Icons'

/** Only show published photos. Missing or broken media gets a branded,
 * decorative cover, rather than a stock photo that could mislead a customer. */
export default function CustomerCover({ name, src, alt = '', className = '' }: { name: string; src?: string; alt?: string; className?: string }) {
  const [failedSource, setFailedSource] = useState<string>()
  const key = Array.from(name.toLowerCase()).reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 0)
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || 'F'
  return (
    <div className={`customer-cover ${className}`.trim()} data-tone={key % 4}>
      <div className="customer-cover-mark" aria-hidden="true">
        <IconMapPin size={19} color="currentColor" />
        <strong>{initials}</strong>
      </div>
      {src && src !== failedSource ? <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedSource(src)} /> : null}
    </div>
  )
}
