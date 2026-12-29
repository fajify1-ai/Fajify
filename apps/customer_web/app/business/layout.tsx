import type {ReactNode} from 'react';
import '@faji/business-web/connected/business-v2.css';
/** CSS boundary only: keep the original merchant component geometry intact. */
export default function Layout({children}:{children:ReactNode}){return <div data-business-experience style={{display:'contents'}}>{children}</div>}
