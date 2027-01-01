import {Pool} from 'pg';

/** Incremental grants for encrypted onboarding payout evidence only. No transfer/ledger,
 * admin grants or schema writes. Submitted evidence cannot be updated by the runtime. */
export async function grantOnboardingPayoutRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime database role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON web_onboarding_payout_accounts TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON web_business_payout_submissions TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantOnboardingPayoutRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Onboarding payout grants failed (connection details withheld).');process.exitCode=1;});
