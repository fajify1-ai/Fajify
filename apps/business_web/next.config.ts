import type {NextConfig} from 'next';

const config:NextConfig={
 output:'standalone',
 outputFileTracingRoot:require('node:path').join(__dirname,'../..'),
 transpilePackages:['@faji/web-auth','@faji/web-ui'],
 devIndicators:false,
 async headers(){
  // Cache only explicitly public presentation assets; never cache auth or workspace data.
  return ['/reference/v2/logo-white.svg','/reference/v2/host.webp','/reference/v2/busy.webp','/reference/v2/stage.webp','/reference/v2/bottles.webp'].map(source=>({
   source,
   headers:[{key:'Cache-Control',value:'public, max-age=3600'}],
  }));
 },
};
export default config;
