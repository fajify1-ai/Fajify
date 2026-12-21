import 'package:flutter/material.dart';

import '../shared/business_language.dart';

// Reuse the Business web wording for branch capability status and actions.
const _serviceCopy = <String, List<String>>{
  "Table & Seat Reservations": ["Table and seat bookings", "Ìfipamọ́ tábìlì àti àga", "Ndoputa tebụl na oche", "Ajiyar tebur da kujera"],
  "Let guests book in advance": ["Let guests book before dem come", "Jẹ́ kí àlejò ṣe ìfipamọ́ ṣáájú", "Kwe ka ndị ọbịa debe tupu ha abịa", "Bar baƙi su yi ajiya tun da wuri"],
  "Bookings · 30 days": ["Bookings · 30 days", "Ìfipamọ́ · ọjọ́ 30", "Ndoputa · ụbọchị 30", "Ajiyar wuri · kwanaki 30"],
  "In-Venue Ordering": ["Order at the venue", "Pípa ọ̀dà ní ibi ìṣòwò", "Inye ọ̀dà n’ebe azụmahịa", "Yin oda a wurin kasuwanci"],
  "Accept customer orders for pickup": ["Accept order wey customer go collect", "Gba ọ̀dà oníbàárà tí wọ́n máa wá gbà", "Nabata ọ̀dà ndị ahịa ga-abịa were", "Karɓi odar abokin ciniki da zai zo ya karɓa"],
  "Orders · 7 days": ["Orders · 7 days", "Ọ̀dà · ọjọ́ 7", "Ọ̀dà · ụbọchị 7", "Oda · kwanaki 7"],
  "Event Tickets": ["Event Tickets", "Tikẹ́ẹ̀tì ìṣẹ̀lẹ̀", "Tiketi mmemme", "Tikitin taro"],
  "Sell tickets for scheduled events": ["Sell tickets for planned events", "Ta tíkẹ́ẹ̀tì fún ìṣẹ̀lẹ̀ tí a ṣètò", "Ree tiketi maka mmemme a haziri", "Sayar da tikitin tarurrukan da aka tsara"],
  "Tickets issued": ["Tickets wey don issue", "Tíkẹ́ẹ̀tì tí a ti fúnni", "Tiketi e nyere", "Tikitin da aka bayar"],
  "Deliver with your own team": ["Use your own team deliver", "Jẹ́ kí ẹgbẹ́ rẹ ṣe ìfijiṣẹ́", "Jiri ndị otu gị nyefee", "Yi isarwa da tawagarka"],
  "Offer delivery at no extra charge. Your team handles delivery and verifies the recipient code.": ["Offer delivery without extra charge. Your team go deliver and confirm recipient code.", "Pèsè ìfijiṣẹ́ láìgba owó àfikún. Ẹgbẹ́ rẹ ni yóò fi ránṣẹ́, tí yóò sì jẹ́rìí kóòdù olùgbà.", "Nye nnyefe n’efu. Ndị otu gị ga-ebuga ma kwado koodu onye nnata.", "Bayar da isarwa ba tare da ƙarin kuɗi ba. Tawagarka za ta kai kaya ta tabbatar da lambar mai karɓa."],
  "All orders this week": ["All orders this week", "Gbogbo ọ̀dà ọ̀sẹ̀ yìí", "Ọ̀dà niile n’izu a", "Duk oda na wannan makon"],
  "Platform courier access": ["Access Fajify dispatch", "Àṣẹ láti lo olùfijiṣẹ́ Fajify", "Ohere onye nnyefe Fajify", "Damar amfani da ɗan aiken Fajify"],
  "Request delivery access. Pickup uses In-Venue Ordering.": ["Request delivery access. Use In-Venue Ordering for pickup.", "Béèrè àṣẹ ìfijiṣẹ́. Lo Pípa ọ̀dà ní ibi ìṣòwò fún gbígbà.", "Rịọ ohere nnyefe. Jiri Inye ọ̀dà n’ebe azụmahịa maka nnata.", "Nemi damar isarwa. Don karɓa, yi amfani da Yin oda a wurin kasuwanci."],
  "Loyalty & Rewards": ["Loyalty & Rewards", "Ìṣòtítọ́ àti ẹ̀bùn", "Iguzosi ike n’ihe na ụgwọ ọrụ", "Aminci da lada"],
  "Register interest in rewards for returning guests": ["Show say you want rewards for regular guests", "Fi ìfẹ́ hàn sí ẹ̀bùn fún àlejò tó ń padà wá", "Gosi mmasị na ụgwọ ọrụ maka ndị ọbịa na-alọta", "Nuna sha’awar lada ga baƙi masu dawowa"],
  "Curated Date Packages": ["Special date packages", "Àkójọpọ̀ pàtàkì fún ìpàdé", "Ngwugwu pụrụ iche maka mkpakọrịta", "Kunshin haɗuwa da aka tsara"],
  "Offer bookable experiences with available components": ["Offer experience wey customers fit book with available items", "Pèsè ìrírí tí a lè fi pamọ́ pẹ̀lú àwọn ohun tó wà", "Nye ahụmịhe a ga-edobe site n’ihe ndị dị", "Bayar da abubuwan da za a iya ajiyewa da kayan da suke akwai"],
  "Package bookings": ["Package bookings", "Ìfipamọ́ àkójọpọ̀", "Ndoputa ngwugwu", "Ajiyar fakiti"],
  "Package Add-ons": ["Extras for packages", "Àfikún àkójọpọ̀", "Ihe mgbakwunye ngwugwu", "Ƙarin fakiti"],
  "Include optional extras in customer package quotes": ["Add optional extras to customer package price", "Fi àwọn àfikún àṣàyàn kún iye owó àkójọpọ̀ oníbàárà", "Tinye mgbakwunye nhọrọ na ọnụahịa ngwugwu onye ahịa", "Saka ƙarin zaɓuɓɓuka cikin farashin fakitin abokin ciniki"],
  "Configured extras": ["Extras wey don set", "Àfikún tí a ti ṣètò", "Mgbakwunye ahaziri", "Ƙari da aka saita"],
  "{name} requested for admin review.": ["Dem don request {name} make admin review am.", "A béèrè {name} fún àyẹ̀wò alákóso.", "Arịọrọ {name} maka nyocha onye nchịkwa.", "An nemi {name} don duba ta mai gudanarwa."],
  "{name} request withdrawn.": ["Dem don withdraw {name} request.", "A fa ìbéèrè {name} padà.", "Ewepụla arịrịọ {name}.", "An janye buƙatar {name}."],
  "{name} enabled.": ["{name} don turn on.", "{name} ti ń ṣiṣẹ́.", "A gbanyela {name}.", "An kunna {name}."],
  "{name} paused.": ["{name} don pause.", "A dá {name} dúró.", "Akwụsịtụrụ {name}.", "An dakatar da {name}."],
  "No experiences yet": ["No experiences yet", "Kò tíì sí ìrírí", "O nwebeghị ahụmịhe", "Babu ƙwarewa tukuna"],
  "Add an event or package to your menu first.": ["Add event or package to your menu first.", "Kọ́kọ́ fi ìṣẹ̀lẹ̀ tàbí àkójọpọ̀ kún àkójọ rẹ.", "Buru ụzọ tinye mmemme ma ọ bụ ngwugwu na ndepụta gị.", "Da farko ƙara taro ko fakiti a jerinka."],
  "Close": ["Close", "Pa á dé", "Mechie", "Rufe"],
  "Open menu": ["Open menu", "Ṣí àkójọ", "Mepee ndepụta", "Buɗe jeri"],
  "Configure {name}": ["Set up {name}", "Ṣètò {name}", "Hazie {name}", "Saita {name}"],
  "Services": ["Services", "Iṣẹ́", "Ọrụ", "Ayyuka"],
  "Try again": ["Try again", "Gbìyànjú lẹ́ẹ̀kan sí i", "Nwaa ọzọ", "Sake gwadawa"],
  "Prepare drafts while your business is under review. Customer availability starts after approval.": ["Prepare drafts while dem dey review business. Customers go see am after approval.", "Pèsè àkọ́kọ́ nígbà àyẹ̀wò ìṣòwò. Oníbàárà lè rí i lẹ́yìn ìfọwọ́sí.", "Kwadebe odide mgbe a na-enyocha azụmahịa. Ndị ahịa ga-ahụ ya mgbe a kwadoro.", "Shirya daftari yayin da ake duba kasuwanci. Abokan ciniki za su samu bayan amincewa."],
  "Pausing affects new customer activity. Existing orders and bookings remain available.": ["Pause go affect new customer activity. Orders and bookings wey dey already no change.", "Dídá dúró kan ìṣe oníbàárà tuntun. Ọ̀dà àti ìfipamọ́ tó ti wà kò yí padà.", "Ịkwụsịtụ na-emetụta ọrụ ndị ahịa ọhụrụ. Ọ̀dà na ndoputa dị adị ka dị.", "Dakatarwa tana shafar sabbin ayyukan abokan ciniki. Oda da ajiyar da ake da su za su ci gaba da kasancewa."],
  "Only owners and managers of approved businesses can change services.": ["Na only owners and managers of approved businesses fit change services.", "Olówó àti alákóso ìṣòwò tí a fọwọ́ sí nìkan ló lè yí iṣẹ́ padà.", "Naanị ndị nwe na ndị njikwa azụmahịa akwadoro nwere ike ịgbanwe ọrụ.", "Masu kasuwanci da manajojin kasuwancin da aka amince da su kawai za su iya canja ayyuka."],
  "FAJIFY BUSINESS SUITE": ["FAJIFY BUSINESS TOOLS", "ÀWỌN IRINṢẸ́ ÌṢÒWÒ FAJIFY", "NGWA AZỤMAHỊA FAJIFY", "KAYAN AIKIN KASUWANCIN FAJIFY"],
  "Prepare services": ["Prepare services", "Pèsè iṣẹ́", "Kwadebe ọrụ", "Shirya ayyuka"],
  "{count} of {total} enabled": ["{count} out of {total} dey on", "{count} nínú {total} ń ṣiṣẹ́", "{count} n’ime {total} na-arụ ọrụ", "{count} daga {total} suna aiki"],
  "After approval": ["After dem approve am", "Lẹ́yìn ìfọwọ́sí", "Mgbe a kwadoro", "Bayan amincewa"],
  "Draft available": ["Draft dey available", "Àkọ́kọ́ wà", "Odide dị", "Daftari na akwai"],
  "Requested": ["Dem don request am", "A ti béèrè rẹ̀", "Arịọla", "An nema"],
  "By request": ["You need request am", "Nípa ìbéèrè", "Site n’arịrịọ", "Sai an nema"],
  "Enabled": ["Enabled", "Ń ṣiṣẹ́", "Na-arụ ọrụ", "Yana aiki"],
  "Disabled": ["Disabled", "A ti pa á", "Agbanyụrụ", "An kashe"],
  "Paused": ["Paused", "A dá dúró", "Akwụsịtụrụ", "An dakatar"],
  "Manage {name}": ["Manage {name}", "Ṣàkóso {name}", "Jikwaa {name}", "Sarrafa {name}"],
  "Reservations": ["Bookings", "Ìfipamọ́", "Ndebanye", "Ajiyar wuri"],
  "Orders": ["Orders", "Àwọn Ọ́dà", "Ọdà", "Oda"],
  "Saving…": ["E dey save…", "Ń fi pamọ́…", "Na-echekwa…", "Ana adanawa…"],
  "Published items": ["Items wey dey public", "Ọjà tí a tẹ̀ jáde", "Ihe ebipụtara", "Kayan da aka wallafa"],
  "Withdraw request": ["Remove request", "Fa ìbéèrè padà", "Wepụ arịrịọ", "Janye buƙata"],
  "Request access": ["Request access", "Béèrè àṣẹ ìwọlé", "Rịọ ohere", "Nemi damar shiga"],
  "Enable {name}": ["Turn on {name}", "Mú {name} ṣiṣẹ́", "Gbanye {name}", "Kunna {name}"],
  "Contact a business manager": ["Contact business manager", "Kàn sí alákóso ìṣòwò", "Kpọtụrụ onye njikwa azụmahịa", "Tuntuɓi manajan kasuwanci"],
  "Create draft": ["Create draft", "Ṣẹ̀dá àkọ́kọ́", "Mepụta odide", "Ƙirƙiri daftari"],
  "Redeem ticket": ["Use ticket", "Lo tíkẹ́ẹ̀tì", "Jiri tiketi", "Yi amfani da tikiti"],
  "Select a branch to view services.": ["Choose branch to see services.", "Yan ẹ̀ka kan láti wo iṣẹ́.", "Họrọ alaka ka ị hụ ọrụ.", "Zaɓi reshe don ganin ayyuka."],
  "Loading services…": ["E dey load services…", "Ń kó àwọn iṣẹ́ wọlé…", "Na-ebunye ọrụ…", "Ana loda ayyuka…"],
  "Individual service listings": ["Individual service listings", "Àtòkọ iṣẹ́ kọ̀ọ̀kan", "Ndepụta ọrụ n’otu n’otu", "Jerin kowane aiki"],
  "Manage publication for individual services without pausing branch tools.": ["Manage which service customers fit see without pausing branch tools.", "Ṣàkóso iṣẹ́ kọ̀ọ̀kan tí oníbàárà lè rí láìdá irinṣẹ́ ẹ̀ka dúró.", "Jikwaa ọrụ ndị ahịa nwere ike ịhụ na-enweghị ịkwụsị ngwa alaka.", "Sarrafa ayyukan da abokan ciniki za su gani ba tare da dakatar da kayan aikin reshe ba."],
  "Branch services could not be verified. Refresh to retry.": ["We no fit confirm branch services. Reload and try again.", "A kò lè jẹ́rìí iṣẹ́ ẹ̀ka. Tún ṣí i kí o sì gbìyànjú lẹ́ẹ̀kan sí i.", "Enweghị ike ikwenye ọrụ alaka. Bugharịa ma nwaa ọzọ.", "An kasa tabbatar da ayyukan reshe. Sake loda ka gwada."],
};

extension BusinessBranchServiceCopy on BuildContext {
  String branchServiceText(String copy) {
    final locale = BusinessLanguage.of(this)?.code;
    final index = const {'pcm': 0, 'yo': 1, 'ig': 2, 'ha': 3}[locale];
    final translations = _serviceCopy[copy];
    return index == null || translations == null
        ? businessText(copy)
        : translations[index];
  }
}
