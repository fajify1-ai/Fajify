import 'package:flutter/material.dart';

class BusinessLanguage extends InheritedWidget {
  const BusinessLanguage({super.key, required this.code, required this.choose, required super.child});
  final String code;
  final ValueChanged<String> choose;
  static const names = {'en': 'English', 'pcm': 'Nigerian Pidgin', 'yo': 'Yorùbá', 'ig': 'Igbo', 'ha': 'Hausa'};
  static BusinessLanguage? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<BusinessLanguage>();

  @override
  bool updateShouldNotify(BusinessLanguage oldWidget) => oldWidget.code != code;

  static const labels = {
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
  };

  static String translate(String code, String source) {
    final index = const ['pcm', 'yo', 'ig', 'ha'].indexOf(code);
    return index < 0 ? source : labels[source]?[index] ?? source;
  }
}

extension BusinessCopy on BuildContext {
  String businessText(String source) =>
      BusinessLanguage.translate(BusinessLanguage.of(this)?.code ?? 'en', source);
}
