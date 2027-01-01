// The prototype terms are not a live settlement guarantee. The private,
// disconnected review opts in explicitly; production keeps server-policy copy
// until the restaurant financial contract actually supports the new terms.
export const referenceRestaurantPayoutCopy = "Guests pay ₦5,000 a table. You get ₦3,500. Fajify pays the card fees and VAT out of its share, so your part stays whole. Money is held for 30 minutes in case the guest cancels for free, then it's ready to withdraw.";
export const actualPayoutCopy = "Fulfilled orders, completed visits and events are subject to settlement delays, refunds, fees, disputes and recovery debt.";
export function payoutPolicyCopy(eventFocused:boolean,referenceReview=false):string {
 return !eventFocused&&referenceReview?referenceRestaurantPayoutCopy:actualPayoutCopy;
}
