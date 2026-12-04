"use client"
import dynamic from 'next/dynamic'
import {BusinessPageLoading} from '../connected/BusinessLoading'
const App = dynamic(() => import('./App'), { ssr: false, loading: () => <BusinessPageLoading/> })
export default function Client() { return <App /> }
