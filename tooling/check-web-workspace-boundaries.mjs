import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const roots=['business_web','customer_web','ticket_web','admin_web','ride_dispatch_web'];
const packages=Object.fromEntries(roots.map(root=>[root,JSON.parse(readFileSync('apps/'+root+'/package.json','utf8')).name]));
const violations=[];
const ignore=new Set(['node_modules','.next','dist','coverage','.turbo','.git']);
function scan(base,root) {
  for(const entry of readdirSync(base,{withFileTypes:true})) {
    if(ignore.has(entry.name))continue;
    const file=join(base,entry.name);
    if(entry.isDirectory())scan(file,root);
    else if(/\.(?:tsx?|jsx?|mjs|cjs)$/.test(file)&&!file.includes('/test/')) {
      const content=readFileSync(file,'utf8');
      for(const [other,name] of Object.entries(packages)) {
        if(other===root)continue;
        // Only module import/require declarations, not hyperlinks, compatibility URLs or documentation.
        if(new RegExp('[\\x27\\x22]'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:/|[\\x27\\x22])').test(content)||
          new RegExp('[\\x27\\x22]\\.\\./[^\\x27\\x22]*?'+other+'(?:/|[\\x27\\x22])').test(content))
          violations.push(file+' imports '+other);
      }
    }
  }
}
for(const root of roots){
  const manifest=JSON.parse(readFileSync('apps/'+root+'/package.json','utf8'));
  const deps={...manifest.dependencies,...manifest.devDependencies,...manifest.peerDependencies};
  for(const [other,name] of Object.entries(packages))if(other!==root&&name in deps)violations.push(root+' depends on '+other);
  scan('apps/'+root,root);
}
if(violations.length){console.error(violations.join('\n'));process.exit(1);}
console.log('PASS: five independent web workspaces have no cross-app source imports or package dependencies.');
