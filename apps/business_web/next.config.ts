import type {NextConfig} from 'next';

const config:NextConfig={
 output:'standalone',
 outputFileTracingRoot:require('node:path').join(__dirname,'../..'),
 transpilePackages:['@faji/web-auth','@faji/web-ui'],
 devIndicators:false,
 async headers(){
  // Only the two public Welcome resources that revalidated on every visit.
  return ['/reference/v2/logo-white.svg','/reference/v2/host.webp'].map(source=>({
   source,
   headers:[{key:'Cache-Control',value:'public, max-age=3600'}],
  }));
 },
};
export default config;
