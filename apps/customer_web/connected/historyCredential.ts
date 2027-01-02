type HistoryRecord = {id:string;type:string;status:string;qrToken?:string};

/** A detail view must re-resolve from the current account's loaded history.
 * Never replay the previously selected record if it was removed, refreshed,
 * or the account's requests failed. IDs alone can collide across record types.
 */
export function currentHistoryRecord<T extends HistoryRecord>(
 records:readonly T[], selected:{id:string;type:string}, ready:boolean,
):T|undefined{
 if(!ready)return undefined;
 return records.find(row=>row.id===selected.id&&row.type===selected.type);
}

/** Only an issued admission ticket can display the exact server-issued token.
 * This shape mirrors the current server signature envelope, not verification:
 * the merchant's authorized redemption endpoint verifies the HMAC and state.
 */
export function admissionQr(row:HistoryRecord|undefined):string|undefined{
 if(row?.type!=='ticket'||row.status!=='issued'||typeof row.qrToken!=='string')return;
 const match=/^([a-f0-9-]{36})\.[a-f0-9]{48}\.[A-Za-z0-9_-]{1,80}\.[a-f0-9]{64}$/.exec(row.qrToken);
 if(match?.[1]===row.id)return row.qrToken;
}
