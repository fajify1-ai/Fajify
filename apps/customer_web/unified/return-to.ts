export type CustomerReturnTo='/ride'|'/customer#home'|`/customer#inviteFriends/${string}`;
/** Only the ride page and invitation fragments may survive Customer sign-in; never accept arbitrary redirects. */
export function customerReturnTo(value:unknown):CustomerReturnTo{
 if(value==='/ride')return '/ride';
 return typeof value==='string'&&/^\/customer#inviteFriends\/[a-f0-9]{64}$/.test(value)?value as CustomerReturnTo:'/customer#home';
}
