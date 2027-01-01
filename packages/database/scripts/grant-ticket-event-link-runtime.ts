import type {Pool} from 'pg';
export async function grantTicketEventLinkRuntime(pool:Pool,runtimeUrl:string){
 const role=new URL(runtimeUrl).username;
 if(!/^[a-z_][a-z0-9_]*$/.test(role))throw Error('Invalid runtime role');
 const quoted='"'+role+'"';
 await pool.query('GRANT SELECT,INSERT (slug,catalogue_id,is_current) ON ticket_event_slugs TO '+quoted);
 await pool.query('GRANT UPDATE (is_current) ON ticket_event_slugs TO '+quoted);
}
