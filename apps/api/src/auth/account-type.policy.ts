import {SetMetadata} from '@nestjs/common';
export type AccountType='customer'|'business'|'admin';
export const ACCOUNT_TYPE_POLICY='faji:account-type';
export const RequireAccountType=(type:AccountType)=>SetMetadata(ACCOUNT_TYPE_POLICY,type);
