import {Pool} from 'pg';

/** Append-only fee schedules. No update/delete/truncate or schema grants. */
export async function grantPlatformFeeRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime database role');
 await pool.query('GRANT SELECT,INSERT ON platform_fee_defaults TO "'+role+'"');
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantPlatformFeeRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Platform fee grants failed (connection details withheld).');process.exitCode=1;});
