export interface VerifiedIdentity {
 subject:string; issuer:string; audience:string[]; expiresAt:number;issuedAt:number;
 roles:readonly string[];
 accountType?:'customer'|'business'|'admin'|null;
 /** Authorized application client context. */
 authorizedParty?:string;
 /** Authenticator assurance details supplied by the validated authentication session. */
 authContext?:string;
 authTime?:number;
 /** Validated session identifier, used for per-session API revocation. */
 sessionId?:string;
}
export interface IdentityVerifier {verifyAccessToken(token:string):Promise<VerifiedIdentity>;verifyHeaders?(headers:Headers):Promise<VerifiedIdentity>;}
export const IDENTITY_VERIFIER=Symbol('IDENTITY_VERIFIER');
export function extractBearerToken(header:string|undefined):string|null {
 if(!header||header.length>8192||!/^Bearer /i.test(header))return null;
 try{const token=decodeURIComponent(header.slice(7));return /^[A-Za-z0-9._~+/-]+=*$/.test(token)?token:null;}catch{return null;}
}
/** Server-side resource scoping; Coarse roles never imply tenant ownership. */
export function requireResourceMembership(
 identity:VerifiedIdentity,
 memberships:ReadonlySet<string>,
 resourceScope:string
):boolean {
 return Boolean(identity.subject)&&memberships.has(resourceScope);
}
