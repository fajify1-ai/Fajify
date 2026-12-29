import type {ReactElement} from 'react';
// Reused from the recovered Figma merchant dashboard.
export default function NavIcon({
  id,
  active,
  color,
}: {
  id: string
  active: boolean
  color: string
}): ReactElement {
  const s = { stroke: color, fill: "none", strokeWidth: "1.8" }
  const utility:Record<string,string>={
    orders:'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5',
    settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.9 1.9-.1-.1a1.7 1.7 0 0 0-1.9-.3c-.6.3-.9.9-.9 1.6v.9H12v-1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1L7.1 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H5v-3h1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L9 6.1l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V4h3v1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.9 8l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1H22v3h-1a1.7 1.7 0 0 0-1.6 1z',
    branches:'M12 21s7-4.8 7-11a7 7 0 1 0-14 0c0 6.2 7 11 7 11zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    reports:'M4 20h16M7 17v-6M12 17V4M17 17v-9',
    packages:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
    staff:'M16 22v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 5a4 4 0 0 1 0 8M18 16a4 4 0 0 1 3 4v2',
    services:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5'
  };
  if(utility[id])return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...s} strokeLinecap="round" strokeLinejoin="round"><path d={utility[id]}/></svg>;
  if(id==='event'||id==='wallet'||id==='account'||id==='bell') {
    return <svg width="22" height="22" viewBox="0 0 24 24" {...s} strokeLinecap="round" strokeLinejoin="round">
      {id==='event'?<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM12 6v3m0 3v2m0 3v1"/>:
      id==='wallet'?<path d="M4 5h14v3H5a2 2 0 0 1 0-4h13M3 8v12h18v-7h-6v4h6M17 15h1"/>:
      id==='account'?<><circle cx="12" cy="7" r="4"/><path d="M4 22v-2a8 7 0 0 1 16 0v2"/></>:
      <path d="M18 9a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4"/>}
    </svg>;
  }
  if (id === "overview")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" {...s}>
        <rect
          x="3"
          y="3"
          width="7"
          height="7"
          rx="1"
          fill={active ? color : "none"}
        />
        <rect
          x="14"
          y="3"
          width="7"
          height="7"
          rx="1"
          fill={active ? color : "none"}
        />
        <rect
          x="3"
          y="14"
          width="7"
          height="7"
          rx="1"
          fill={active ? color : "none"}
        />
        <rect
          x="14"
          y="14"
          width="7"
          height="7"
          rx="1"
          fill={active ? color : "none"}
        />
      </svg>
    )
  if (id === "tab2")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" {...s}>
        <rect
          x="3"
          y="4"
          width="18"
          height="18"
          rx="2"
          fill={active ? color : "none"} fillOpacity={active ? .12 : 1}
        />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    )
  if (id === "tab3")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" {...s}>
        <path d="M9 11l3 3L22 4" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"
          fill={active ? color : "none"} fillOpacity={active ? .09 : 1}
        />
      </svg>
    )
  if (id === "tab4")
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" {...s}>
        <path
          d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"
          fill={active ? color : "none"} fillOpacity={active ? .09 : 1}
        />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 01-8 0" />
      </svg>
    )
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" {...s}>
      <path
        d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
        fill={active ? color : "none"} fillOpacity={active ? .15 : 1}
        strokeLinejoin="round"
      />
    </svg>
  )
}
