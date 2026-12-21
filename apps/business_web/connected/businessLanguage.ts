'use client';
import { useSyncExternalStore } from 'react';

export const languages = { en: 'English', pcm: 'Nigerian Pidgin', yo: 'Yorùbá', ig: 'Igbo', ha: 'Hausa' };
type Language = keyof typeof languages;
const index = { pcm: 0, yo: 1, ig: 2, ha: 3 };
const messages: Record<string, [string, string, string, string]> = {
    'Home': ['Home', 'Ilé', 'Ụlọ', 'Gida'],
    'Reservations': ['Bookings', 'Ìfipamọ́', 'Ndebanye', 'Ajiyar wuri'],
    'Orders': ['Orders', 'Àwọn Ọ́dà', 'Ọdà', 'Oda'],
    'Menu': ['Menu', 'Àkójọ', 'Ndepụta', 'Jeri'],
    'Services': ['Services', 'Iṣẹ́', 'Ọrụ', 'Ayyuka'],
    'Dashboard': ['Overview', 'Àkótán', 'Nchịkọta', 'Taƙaitawa'],
    'My account': ['My account', 'Àkọọ́lẹ̀ mi', 'Akaụntụ m', 'Asusuna'],
    'Language': ['Language', 'Èdè', 'Asụsụ', 'Harshe'],
    'Sign out': ['Comot', 'Jáde', 'Pụọ', 'Fita'],
    'PERSONAL SETTINGS': ['MY SETTINGS', 'ÈTÒ MI', 'NTỌALA M', 'SAITUNANA'],
    'Personal profile': ['My details', 'Àlàyé mi', 'Nkọwa m', 'Bayanana'],
    'Identity verification': ['Confirm who I be', 'Ìjẹ́rìí ìdánimọ̀', 'Nkwenye njirimara', 'Tabbatar da shaida'],
    'Account security': ['Account safety', 'Ààbò àkọọ́lẹ̀', 'Nchekwa akaụntụ', 'Tsaron asusu'],
    'Help & Support': ['Get help', 'Ìrànlọ́wọ́', 'Enyemaka', 'Taimako'],
    'Business settings': ['Business settings', 'Ètò ìṣòwò', 'Ntọala azụmahịa', 'Saitunan kasuwanci'],
    'Notifications': ['Alerts', 'Ìfitónilétí', 'Ọkwa', 'Sanarwa'],
    'APPEARANCE': ['HOW APP LOOK', 'ÌRÍSÍ', 'ỌDỊDỊ', 'KAMANNI'],
    'App appearance': ['How app look', 'Ìrísí ohun èlò', 'Ọdịdị ngwa', 'Kamannin manhaja'],
    'Dark mode': ['Dark mode', 'Dúdú', 'Ọchịchịrị', 'Duhu'],
    'Light mode': ['Light mode', 'Ìmọ́lẹ̀', 'Ìhè', 'Haske'],
    'Business verification': ['Verify business', 'Ìjẹ́rìí ìṣòwò', 'Nkwenye azụmahịa', 'Tabbatar da kasuwanci'],
    'Profile, contact & gallery': ['Details, contact & pictures', 'Àlàyé, ìkànsí àti àwòrán', 'Nkọwa, kọntaktị na foto', 'Bayani, tuntuɓa da hotuna'],
    'Branch operations': ['How branch dey run', 'Iṣẹ́ ẹ̀ka', 'Ọrụ alaka', 'Ayyukan reshe'],
    'Delete or restore branches': ['Remove or bring branch back', 'Pa ẹ̀ka rẹ́ tàbí dá a padà', 'Hichapụ ma ọ bụ weghachite alaka', 'Goge ko dawo da rassa'],
    'Staff & permissions': ['Workers and wetin dem fit do', 'Òṣìṣẹ́ àti àṣẹ', 'Ndị ọrụ na ikike', 'Ma’aikata da izini'],
    'Branches': ['Branches', 'Àwọn ẹ̀ka', 'Alaka', 'Rassa'],
    'Earnings': ['Money wey enter', 'Owó tó wọlé', 'Ego e nwetara', 'Kuɗin shiga'],
    'View balance': ['Check balance', 'Wo ìyókù owó', 'Lee ego fọdụrụ', 'Duba kuɗin da ya rage'],
    'Business health': ['How business dey go', 'Ìlera ìṣòwò', 'Ọnọdụ azụmahịa', 'Yanayin kasuwanci'],
    'Customer rating': ['How customers rate you', 'Ìdíwọ̀n oníbàárà', 'Ogo ndị ahịa nyere', 'Kimar abokan ciniki'],
    'Revenue this week': ['Money wey enter this week', 'Owó ọ̀sẹ̀ yìí', 'Ego izu a', 'Kuɗin wannan mako'],
    'TODAY’S REVENUE': ['MONEY WEY ENTER TODAY', 'OWÓ ÒNÍ', 'EGO TAA', 'KUƊIN YAU'],
    'Next tasks': ['Wetin remain', 'Iṣẹ́ tó kàn', 'Ọrụ ndị ọzọ', 'Ayyuka na gaba'],
    'Quick actions': ['Quick actions', 'Iṣẹ́ kánkán', 'Ọrụ ọsọ ọsọ', 'Ayyukan gaggawa'],
    'Upcoming': ['Wey dey come', 'Tó ń bọ̀', 'Na-abịa', 'Masu zuwa'],
    'Calendar': ['Calendar', 'Kàlẹ́ńdà', 'Kalenda', 'Kalanda'],
    'All Reservations': ['All bookings', 'Gbogbo ìfipamọ́', 'Ndebanye niile', 'Duk ajiyar wuri'],
    'Review and manage guest bookings': ['Check and manage bookings', 'Ṣàyẹ̀wò kí o sì ṣàkóso ìfipamọ́', 'Lelee ma jikwaa ndebanye ndị ọbịa', 'Duba ka sarrafa ajiyar baƙi'],
    'Track every order from new to completed': ['Follow every order till e finish', 'Tẹ̀lé ọ́dà láti ìbẹ̀rẹ̀ dé òpin', 'Soro ọdà ọ bụla ruo mgbe ọ gwụrụ', 'Bi kowace oda daga farko zuwa ƙarshe'],
    'Active': ['Ongoing', 'Tó ń lọ', 'Na-aga', 'Ana aiki'],
    'New': ['New', 'Tuntun', 'Ọhụrụ', 'Sabuwa'],
    'Preparing': ['Dey prepare', 'À ń pèsè', 'Na-akwadebe', 'Ana shiryawa'],
    'Ready': ['E don ready', 'Ó ṣetán', 'Ọ dị njikere', 'An shirya'],
    'Accepted': ['Accepted', 'A gbà á', 'Anabatara', 'An karɓa'],
    'Completed': ['E don finish', 'Ó parí', 'Emechara', 'An gama'],
    'Cancelled': ['Cancelled', 'A fagilé', 'Akagbuola', 'An soke'],
    'Confirmed': ['Confirmed', 'A fìdí rẹ̀ múlẹ̀', 'Ekwenyere', 'An tabbatar'],
    'Pending': ['Dey wait', 'Ń dúró', 'Na-eche', 'Ana jira'],
    'Order details': ['Order details', 'Àlàyé ọ́dà', 'Nkọwa ọdà', 'Bayanin oda'],
    'Reservation details': ['Booking details', 'Àlàyé ìfipamọ́', 'Nkọwa ndebanye', 'Bayanin ajiyar wuri'],
    'Scan QR': ['Scan QR', 'Ṣàyẹ̀wò QR', 'Nyocha QR', 'Duba QR'],
    'Add item': ['Add item', 'Fi kún un', 'Tinye ihe', 'Ƙara kaya'],
    'Withdraw': ['Collect money', 'Yọ owó', 'Wepụ ego', 'Cire kuɗi'],
    'View all': ['See all', 'Wo gbogbo rẹ̀', 'Lee ha niile', 'Duba duka'],
    'View details': ['See details', 'Wo àlàyé', 'Lee nkọwa', 'Duba bayani'],
    'Accept': ['Accept', 'Gbà', 'Nabata', 'Karɓa'],
    'Start preparing': ['Start to prepare am', 'Bẹ̀rẹ̀ sí í pèsè', 'Bido nkwadebe', 'Fara shiryawa'],
    'Mark Ready': ['E don ready', 'Ó ṣetán', 'Ọ dị njikere', 'An shirya'],
    'Complete': ['Finish', 'Parí', 'Mechaa', 'Kammala'],
    'Done': ['E don finish', 'Ó parí', 'Emechara', 'An gama'],
    'Choose which fajify tools your business uses': ['Choose Fajify tools for your business', 'Yan irinṣẹ́ Fajify fún ìṣòwò rẹ', 'Họrọ ngwa Fajify maka azụmahịa gị', 'Zaɓi kayan aikin Fajify don kasuwancinka'],
    'All branches': ['All branches', 'Gbogbo ẹ̀ka', 'Alaka niile', 'Duk rassa'],
    'Available balance': ['Money wey dey available', 'Owó tó wà', 'Ego dịnụ', 'Kuɗin da ke akwai'],
    'Available balance · Simulated': ['Money wey dey · Na test', 'Owó tó wà · Ìdánwò', 'Ego dịnụ · Nnwale', 'Kuɗin da ke akwai · Gwaji'],
    'Simulate withdrawal': ['Test withdrawal', 'Dán yíyọ owó wò', 'Nwalee mwepụ ego', 'Gwada cire kuɗi'],
    'Refresh': ['Reload', 'Ṣe àtúnṣe', 'Bugharịa', 'Sabunta'],
    'Current financial policy': ['Money rules wey dey now', 'Òfin owó lọ́wọ́lọ́wọ́', 'Iwu ego ugbu a', 'Dokokin kuɗi na yanzu'],
    'Transaction history': ['Money records', 'Ìtàn ìdúnàádúrà', 'Akụkọ azụmahịa', 'Tarihin hada-hada'],
    'All': ['All', 'Gbogbo', 'Niile', 'Duka'],
    'Payments': ['Payments', 'Ìsanwó', 'Ịkwụ ụgwọ', 'Biya'],
    'Withdrawals': ['Withdrawals', 'Yíyọ owó', 'Mwepụ ego', 'Cire kuɗi'],
    'Search this page': ['Search this page', 'Wá ní ojú yìí', 'Chọọ na ibe a', 'Bincika wannan shafi'],
    'No matching transactions on this page.': ['Nothing match for this page.', 'Kò sí ìdúnàádúrà tó bá a mu.', 'Ọ dịghị ihe dabara na ibe a.', 'Babu abin da ya dace a wannan shafin.'],
    'Today’s revenue': ['Money wey enter today', 'Owó òní', 'Ego taa', 'Kuɗin yau'],
    'Hide details': ['Hide details', 'Fi àlàyé pamọ́', 'Zoo nkọwa', 'Ɓoye bayani'],
    'Updating…': ['E dey update…', 'Ń ṣe àtúnṣe…', 'Na-emelite…', 'Ana sabuntawa…'],
    'Payment pending · Wait for confirmation': ['Payment never confirm · Wait make e confirm', 'Ìsanwó ṣì ń dúró · Dúró de ìmúdájú', 'Ịkwụ ụgwọ ka na-echere · Chere nkwenye', 'Ana jiran biyan kuɗi · Jira tabbaci'],
    'Payment unsuccessful · Retry before pickup': ['Payment no go through · Make customer try again before pickup', 'Ìsanwó kò yọrí sí rere · Gbìyànjú lẹ́ẹ̀kan sí i kí a tó gbà á', 'Ịkwụ ụgwọ agaghị nke ọma · Nwaa ọzọ tupu iwere ya', 'Biyan kuɗi bai yi nasara ba · Sake gwadawa kafin karɓa'],
    'Paid in simulation · No cash due': ['Na test payment · No money to collect', 'Ìsanwó àdánwò · Kò sí owó láti gbà', 'Ịkwụ ụgwọ nnwale · Enweghị ego a ga-anata', 'Biyan kuɗin gwaji · Babu kuɗin karɓa'],
    'Payment confirmed': ['Payment don confirm', 'A ti fìdí ìsanwó múlẹ̀', 'A kwadoro ịkwụ ụgwọ', 'An tabbatar da biyan kuɗi'],
    'Payment pending': ['Payment never confirm', 'Ìsanwó ṣì ń dúró', 'Ịkwụ ụgwọ ka na-echere', 'Ana jiran biyan kuɗi'],
    'Payment unsuccessful': ['Payment no go through', 'Ìsanwó kò yọrí sí rere', 'Ịkwụ ụgwọ agaghị nke ọma', 'Biyan kuɗi bai yi nasara ba'],
    'No payment due': ['No money to collect', 'Kò sí owó láti san', 'Enweghị ego a ga-akwụ', 'Babu kuɗin biya'],
    'No online payment': ['Dem no pay online', 'Kò sí ìsanwó lórí ayélujára', 'Enweghị ịkwụ ụgwọ n’ịntanetị', 'Babu biyan kuɗi ta intanet'],
    'Payment unknown': ['We never know payment status', 'A kò mọ ipò ìsanwó', 'Amaghị ọnọdụ ịkwụ ụgwọ', 'Ba a san matsayin biyan kuɗi ba'],
    'No online payment · Confirm collection before handoff': ['Dem no pay online · Confirm say you collect money before you hand am over', 'Kò sí ìsanwó lórí ayélujára · Jẹ́rìí pé o ti gba owó kí o tó fi ọjà lé wọn lọ́wọ́', 'Enweghị ịkwụ ụgwọ n’ịntanetị · Kwenye na ị natara ego tupu inyefe ya', 'Babu biyan kuɗi ta intanet · Tabbatar an karɓi kuɗi kafin miƙawa'],
    'Payment unknown · Check before handoff': ['We never know payment status · Check before you hand am over', 'A kò mọ ipò ìsanwó · Ṣàyẹ̀wò kí o tó fi ọjà lé wọn lọ́wọ́', 'Amaghị ọnọdụ ịkwụ ụgwọ · Lelee tupu inyefe ya', 'Ba a san matsayin biyan kuɗi ba · Duba kafin miƙawa'],
    'Cancel order': ['Cancel order', 'Fagilé ọ̀dà', 'Kagbuo ọ̀dà', 'Soke oda'],
    'Cancel this order?': ['You wan cancel this order?', 'Ṣé o fẹ́ fagilé ọ̀dà yìí?', 'Ị chọrọ ịkagbu ọ̀dà a?', 'Kana son soke wannan oda?'],
    'Add order manually': ['Add order by hand', 'Fi ọ̀dà kún un lọ́wọ́', 'Tinye ọ̀dà n’aka', 'Ƙara oda da hannu'],
    'Scan QR to Verify Order Recipient': ['Scan QR to confirm who go collect the order', 'Ṣàyẹ̀wò QR láti mọ ẹni tó máa gba ọ̀dà', 'Nyocha QR iji mata onye ga-anata ọ̀dà', 'Duba QR don tabbatar da mai karɓar oda'],
    'Verify pickup': ['Confirm pickup', 'Jẹ́rìí gbígbà', 'Kwenye na e werela ya', 'Tabbatar da karɓa'],
    'Verify delivery': ['Confirm delivery', 'Jẹ́rìí pé a ti fi ránṣẹ́', 'Kwenye na ebugara ya', 'Tabbatar da isarwa'],
    'No pickups ready': ['No order ready for pickup', 'Kò sí ọ̀dà tó ṣetán fún gbígbà', 'Ọ dịghị ọ̀dà dị njikere ka e were ya', 'Babu odar da ta shirya don karɓa'],
    'Mark an order ready first. Then scan the customer’s QR code or enter their pickup code.': ['Mark the order ready first. Then scan the customer QR or enter their pickup code.', 'Kọ́kọ́ samisi ọ̀dà pé ó ti ṣetán. Lẹ́yìn náà, ṣàyẹ̀wò QR oníbàárà tàbí tẹ kóòdù gbígbà wọn.', 'Buru ụzọ gosi na ọ̀dà adịla njikere. Mechaa nyochaa QR onye ahịa ma ọ bụ tinye koodu nnata ha.', 'Da farko nuna cewa oda ta shirya. Sannan duba QR na abokin ciniki ko shigar da lambar karɓarsa.'],
    'Close pickup verification': ['Close pickup check', 'Pa ìmúdájú gbígbà dé', 'Mechie nkwenye nnata', 'Rufe tabbatar da karɓa'],
    'Close': ['Close', 'Pa á dé', 'Mechie', 'Rufe'],
    'Stop camera': ['Stop camera', 'Dá kámẹ́rà dúró', 'Kwụsị igwefoto', 'Tsayar da kyamara'],
    'Scan customer QR': ['Scan customer QR', 'Ṣàyẹ̀wò QR oníbàárà', 'Nyochaa QR onye ahịa', 'Duba QR na abokin ciniki'],
    'Ready order': ['Order wey ready', 'Ọ̀dà tó ṣetán', 'Ọ̀dà dị njikere', 'Odar da ta shirya'],
    'Select an order': ['Choose an order', 'Yan ọ̀dà kan', 'Họrọ otu ọ̀dà', 'Zaɓi oda'],
    'Delivery code': ['Delivery code', 'Kóòdù ìfijiṣẹ́', 'Koodu nnyefe', 'Lambar isarwa'],
    'Customer pickup code': ['Customer pickup code', 'Kóòdù gbígbà oníbàárà', 'Koodu nnata onye ahịa', 'Lambar karɓar abokin ciniki'],
    '16 characters': ['16 characters', 'Àmì mẹ́rìndínlógún', 'Mkpụrụedemede iri na isii', 'Haruffa 16'],
    'Confirming handoff completes the order.': ['Once you confirm handoff, the order don finish.', 'Ìmúdájú pé a ti fi ọjà lé wọn lọ́wọ́ yóò parí ọ̀dà náà.', 'Ịkwado inyefe ya na-emecha ọ̀dà.', 'Tabbatar da miƙawa yana kammala oda.'],
    'Verifying…': ['E dey verify…', 'Ń jẹ́rìí…', 'Na-akwado…', 'Ana tabbatarwa…'],
    'Verify and complete': ['Confirm and finish', 'Jẹ́rìí kí o sì parí', 'Kwenye ma mechaa', 'Tabbatar sannan a kammala'],
    'Manage menu items and pricing': ['Manage items and prices', 'Ṣàkóso ọjà àti iye owó', 'Jikwaa ihe na ọnụahịa', 'Sarrafa kaya da farashi'],
};
const key = 'fajify.business.language';
const changed = 'fajify:business-language';
let session: Language | undefined;

function valid(value: string | null): value is Language {
  return value !== null && Object.prototype.hasOwnProperty.call(languages, value);
}

function current(): Language {
  if (session) return session;
  try {
    const code = window.localStorage.getItem(key);
    if (valid(code)) return code;
  } catch { /* Storage may be disabled. */ }
  return 'en';
}

function choose(code: string) {
  if (!valid(code)) return;
  try {
    window.localStorage.setItem(key, code);
    session = undefined;
  } catch { session = code; }
  window.dispatchEvent(new Event(changed));
}

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', update);
  };
}

export function useBusinessLanguage() {
  const code = useSyncExternalStore(subscribe, current, (): Language => 'en');
  function tr(label: string) {
    return code === 'en' ? label : messages[label]?.[index[code]] ?? label;
  }
  return { code, choose, tr };
}
