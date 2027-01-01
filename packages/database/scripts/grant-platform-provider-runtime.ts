import {Pool} from 'pg';

/** Grant only the two encrypted provider-settings tables. No administrative
 * membership, customer, payment, ledger, or schema privileges are changed. */
export async function grantPlatformProviderRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime database role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT,UPDATE ON platform_sms_settings TO '+quoted);
 await pool.query('GRANT SELECT,UPDATE (revision,draft_config,active_config,tested_at,last_test_at) ON platform_email_settings TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantPlatformProviderRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}
 finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Provider-settings grants failed (connection details withheld).');process.exitCode=1;});
