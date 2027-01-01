import {Pool} from 'pg';
export async function grantMerchantCustomRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime database role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT ON merchant_custom_roles,merchant_custom_grants TO '+quoted);
 await pool.query('GRANT UPDATE(name,permissions,version,archived_at) ON merchant_custom_roles TO '+quoted);
 await pool.query('GRANT UPDATE(revoked_at,revoked_by) ON merchant_custom_grants TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantMerchantCustomRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Custom role grants failed (connection details withheld).');process.exitCode=1;});
