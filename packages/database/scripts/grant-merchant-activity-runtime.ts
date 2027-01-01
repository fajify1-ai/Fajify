import {Pool} from 'pg';

/** Runtime can append curated activity but cannot modify or delete existing entries. */
export async function grantMerchantActivityRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT (business_id,branch_id,branch_name,actor_subject,actor_name,action) ON merchant_activity TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const owner=new URL(process.env.FAJI_DATABASE_URL),runtime=new URL(process.env.FAJI_RUNTIME_DATABASE_URL);
 if(owner.host!==runtime.host||owner.pathname!==runtime.pathname||owner.username===runtime.username)throw Error('Distinct runtime role on same database required');
 const pool=new Pool({connectionString:owner.toString()});
 try{await grantMerchantActivityRuntime(pool,runtime.toString());}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Merchant activity grants failed (connection details withheld).');process.exitCode=1;});
