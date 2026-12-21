// Display labels only. Keep backend statuses as-is for filtering and actions.
const labels: Readonly<Record<string, string>> = {
  placed:'Placed', accepted:'Accepted', preparing:'Preparing', ready:'Ready',
  fulfilled:'Completed', cancelled:'Cancelled', confirmed:'Confirmed',
  held:'Held', expired:'Expired', late:'Late', checked_in:'Checked in',
  missed_order:'Missed Order', completed:'Completed', issued:'Issued',
  redeemed:'Redeemed', revoked:'Revoked', pending:'Pending',
  succeeded:'Paid', failed:'Payment unsuccessful', delivered:'Delivered',
};

export function transactionStatus(status: string) {
  return Object.hasOwn(labels,status) ? labels[status] : status;
}
