import {Pool} from 'pg';
export async function grantTicketCommerceRuntime(pool:Pool,runtimeUrl:string){
 const role=decodeURIComponent(new URL(runtimeUrl).username);
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT,UPDATE ON ticket_classes TO '+quoted);
 await pool.query('GRANT SELECT,INSERT,UPDATE (active) ON ticket_promo_codes TO '+quoted);
 await pool.query('GRANT SELECT,INSERT ON ticket_promo_events TO '+quoted);
 await pool.query('GRANT EXECUTE ON FUNCTION faji_ticket_hold_snapshot_guard() TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration/runtime URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantTicketCommerceRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Ticket commerce grants failed; connection details withheld');process.exitCode=1;});
