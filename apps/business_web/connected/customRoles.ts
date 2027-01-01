import type {MerchantAssignment} from '@faji/web-ui/types';
export const customRoleOptions=[
 ['bookings.read','View reservations'],
 ['bookings.manage','Check in and complete reservations'],
 ['orders.read','View orders and food pre-orders'],
 ['orders.manage','Prepare and complete orders'],
 ['catalogue.read','View catalogue'],
 ['catalogue.manage','Rename unpublished drafts'],
 ['events.read','View events'],
 ['activity.read','View branch activity'],
] as const;
export type CustomPermission=typeof customRoleOptions[number][0];
export function hasCustomPermission(keys:readonly string[],permission:string){
 const implied:Record<string,string>={'bookings.read':'bookings.manage','orders.read':'orders.manage','catalogue.read':'catalogue.manage'};
 return keys.includes(permission)||!!implied[permission]&&keys.includes(implied[permission]);
}
export function validAssignment(value:MerchantAssignment){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 return value&&[value.grantId,value.businessId,value.branchId].every(x=>typeof x==='string'&&uuid.test(x))&&[value.businessName,value.branchName,value.roleName].every(x=>typeof x==='string')&&Array.isArray(value.permissions)&&value.permissions.length>0&&value.permissions.every(x=>customRoleOptions.some(([key])=>key===x))&&(value.expiresAt===null||typeof value.expiresAt==='string'&&Number.isFinite(Date.parse(value.expiresAt)));
}
