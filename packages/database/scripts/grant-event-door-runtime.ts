import {Pool} from 'pg';

/** New event grant records can be created and revoked, never deleted or reassigned. */
export async function grantEventDoorRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime database role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT ON event_door_staff TO '+quoted);
 await pool.query('GRANT UPDATE(revoked_at,revoked_by) ON event_door_staff TO '+quoted);
}
async function main(){
 if(!process.env.FAJI_DATABASE_URL||!process.env.FAJI_RUNTIME_DATABASE_URL)throw Error('Explicit migration and runtime database URLs required');
 const pool=new Pool({connectionString:process.env.FAJI_DATABASE_URL});
 try{await grantEventDoorRuntime(pool,process.env.FAJI_RUNTIME_DATABASE_URL);}finally{await pool.end();}
}
if(require.main===module)main().catch(()=>{console.error('Event staff grants failed (connection details withheld).');process.exitCode=1;});
