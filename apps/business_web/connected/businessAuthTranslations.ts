const messages: Record<string,readonly [string,string,string,string]> = {
  "Phone verification is disabled; authenticator MFA and recovery codes remain available.": ["You no fit confirm phone, but authenticator MFA and recovery codes still dey work.", "Ìmúdájú fóònù kò ṣiṣẹ́; MFA àti àwọn kóòdù ìmúpadàbọ̀ ṣì wà.", "Nkwenye ekwentị adịghị arụ ọrụ; MFA na koodu mgbake ka dị.", "Ba a kunna tantance waya ba; MFA ta manhaja da lambobin dawowa suna nan."],
  "If the account exists, a recovery email has been sent.": ["If the account dey, dem don send recovery email.", "Bí àkọọ́lẹ̀ náà bá wà, a ti fi ímeèlì ìmúpadàbọ̀ ránṣẹ́.", "Ọ bụrụ na akaụntụ ahụ dị, ezitela ozi-e mgbake.", "Idan asusun yana nan, an aika imel na dawo da kalmar sirri."],
  "Password updated. You can sign in.": ["Password don change. You fit log in.", "A ti yí ọ̀rọ̀ aṣínà padà. O lè wọlé.", "Emelitere okwuntughe. Ị nwere ike ịbanye.", "An sabunta kalmar sirri. Za ka iya shiga."],
  "Recovery code from email": ["Recovery code from email", "Kóòdù ìmúpadàbọ̀ láti ímeèlì", "Koodu mgbake site na ozi-e", "Lambar dawo da kalmar sirri daga imel"],
  "Invalid or expired recovery code.": ["Recovery code no correct or e don expire.", "Kóòdù ìmúpadàbọ̀ kò tọ́ tàbí ó ti kọjá àkókò.", "Koodu mgbake ezighi ezi ma ọ bụ oge ya agwụla.", "Lambar dawo da kalmar sirri ba daidai ba ce ko ta ƙare."],
  "Enter a valid email address.": ["Enter correct email address.", "Tẹ àdírẹ́sì ímeèlì tó tọ́.", "Tinye adreesị ozi-e ziri ezi.", "Shigar da adireshin imel mai inganci."],
  "Password recovery is temporarily unavailable. Please try again.": ["Password recovery no dey available now. Try again.", "Ìmúpadàbọ̀ ọ̀rọ̀ aṣínà kò sí ní báyìí. Gbìyànjú lẹ́ẹ̀kan sí i.", "Mgbake okwuntughe adịghị ugbu a. Nwaa ọzọ.", "Ba a iya dawo da kalmar sirri yanzu. Sake gwadawa."],
  "Enter a new password of at least 12 characters.": ["Enter new password wey get at least 12 characters.", "Tẹ ọ̀rọ̀ aṣínà tuntun tó ní ó kéré tán àmì méjìlá.", "Tinye okwuntughe ọhụrụ nwere opekata mpe mkpụrụedemede iri na abụọ.", "Shigar da sabuwar kalmar sirri mai aƙalla haruffa 12."],
  "Unable to reset password. Check your recovery code or request a new one.": ["Password no fit reset. Check your recovery code or request another one.", "A kò lè tún ọ̀rọ̀ aṣínà ṣe. Ṣàyẹ̀wò kóòdù rẹ tàbí béèrè fún tuntun.", "Enweghị ike ịtọgharị okwuntughe. Lelee koodu mgbake gị ma ọ bụ rịọ ọzọ.", "Ba a iya sake saita kalmar sirri ba. Duba lambar dawo da ita ko nemi sabuwa."],
  "Reset your password": ["Reset your password", "Tún ọ̀rọ̀ aṣínà rẹ ṣètò", "Tọgharịa okwuntughe gị", "Sake saita kalmar sirrinka"],
  "Phone or email": ["Phone or email", "Fóònù tàbí ímeèlì", "Ekwentị ma ọ bụ ozi-e", "Waya ko imel"],
  "Send me a code": ["Send me code", "Fi kóòdù ránṣẹ́ sí mi", "Zitere m koodu", "Turo mini lamba"],
  "Code": ["Code", "Kóòdù", "Koodu", "Lamba"],
  "6-digit code": ["6-digit code", "Kóòdù onínọ́mbà mẹ́fà", "Koodu ọnụọgụ isii", "Lamba mai lambobi shida"],
  "Save new password": ["Save new password", "Fi ọ̀rọ̀ aṣínà tuntun pamọ́", "Chekwaa okwuntughe ọhụrụ", "Ajiye sabuwar kalmar sirri"],
  "Password recovery is unavailable until email or SMS delivery is enabled.": ["You no fit reset password until email or SMS dey work.", "A kò lè tún ọ̀rọ̀ aṣínà ṣe títí fífi ímeèlì tàbí SMS ránṣẹ́ yóò fi ṣiṣẹ́.", "Enweghị ike ịtọgharị okwuntughe ruo mgbe ozi-e ma ọ bụ SMS ga-arụ ọrụ.", "Ba a iya dawo da kalmar sirri sai an kunna imel ko SMS."],
  "I agree to the Fajify Business": ["I agree to Fajify Business", "Mo fara mọ́ ti Fajify Business", "Ekwenyere m na nke Fajify Business", "Na amince da na Fajify Business"],
  "Terms and Conditions": ["Terms and Conditions", "Àwọn òfin àti ìlànà", "Usoro na ọnọdụ", "Sharuɗɗa da ƙa'idoji"],
  "Privacy Policy": ["Privacy Policy", "Ìlànà ìpamọ́", "Amụma nzuzo", "Manufar sirri"],
  "I agree to the Fajify Business Terms and Conditions and Privacy Policy.": ["I agree to Fajify Business Terms and Conditions and Privacy Policy.", "Mo fara mọ́ àwọn òfin àti ìlànà àti ìlànà ìpamọ́ Fajify Business.", "Ekwenyere m na usoro na ọnọdụ na amụma nzuzo Fajify Business.", "Na amince da sharuɗɗa da manufofin sirri na Fajify Business."],
  "and": ["and", "àti", "na", "da"],
  "Enter your email to request a password reset.": ["Put your email to request password reset.", "Tẹ ímeèlì rẹ láti béèrè fún àtúnṣe ọ̀rọ̀ aṣínà.", "Tinye ozi-e gị iji rịọ maka ịtọgharị okwuntughe.", "Shigar da imel dinka don neman sake saita kalmar sirri."],
  "Send reset link": ["Send reset link", "Fi ìjápọ̀ àtúnṣe ránṣẹ́", "Ziga njikọ ịtọgharị", "Tura hanyar sake saiti"],
  "Account": [
    "Akaunt",
    "Àkáǹtì",
    "Akaụntụ",
    "Asusu"
  ],
  "Welcome back": [
    "Welcome back",
    "A kú àbọ̀",
    "Nnọọ ọzọ",
    "Barka da dawowa"
  ],
  "Email address": [
    "Email address",
    "Àdírẹ́sì ímeèlì",
    "Adreesị ozi-e",
    "Adireshin imel"
  ],
  "Phone number": [
    "Phone number",
    "Nọ́mbà fóònù",
    "Nọmba ekwentị",
    "Lambar waya"
  ],
  "Full name": [
    "Full name",
    "Orúkọ kíkún",
    "Aha zuru ezu",
    "Cikakken suna"
  ],
  "Your full name": [
    "Your full name",
    "Orúkọ rẹ ní kíkún",
    "Aha gị zuru ezu",
    "Cikakken sunanka"
  ],
  "Password": [
    "Password",
    "Ọ̀rọ̀ aṣínà",
    "Okwuntughe",
    "Kalmar sirri"
  ],
  "Confirm password": [
    "Confirm your password",
    "Jẹ́rìí ọ̀rọ̀ aṣínà",
    "Kwado okwuntughe",
    "Tabbatar da kalmar sirri"
  ],
  "At least 12 characters": [
    "Use at least 12 characters",
    "Ó kéré tán àmì 12",
    "Jiri opekata mpe mkpụrụedemede 12",
    "Aƙalla haruffa 12"
  ],
  "Enter your password": [
    "Put your password",
    "Tẹ ọ̀rọ̀ aṣínà rẹ",
    "Tinye okwuntughe gị",
    "Shigar da kalmar sirrinka"
  ],
  "Re-enter your password": [
    "Put your password again",
    "Tẹ ọ̀rọ̀ aṣínà rẹ lẹ́ẹ̀kan sí i",
    "Tinye okwuntughe gị ọzọ",
    "Sake shigar da kalmar sirrinka"
  ],
  "Remember me": [
    "Remember me",
    "Rántí mi",
    "Cheta m",
    "Ka tuna da ni"
  ],
  "Forgot password?": [
    "You forget password?",
    "Ṣé o gbàgbé ọ̀rọ̀ aṣínà?",
    "Ị chefuru okwuntughe?",
    "Ka manta da kalmar sirri?"
  ],
  "Forgot password": [
    "You forget password?",
    "Ṣé o gbàgbé ọ̀rọ̀ aṣínà?",
    "Ị chefuru okwuntughe?",
    "Ka manta da kalmar sirri?"
  ],
  "Create account": [
    "Open akaunt",
    "Dá àkáǹtì sílẹ̀",
    "Mepụta akaụntụ",
    "Ƙirƙiri asusu"
  ],
  "Create an account": [
    "Open akaunt",
    "Dá àkáǹtì sílẹ̀",
    "Mepụta akaụntụ",
    "Ƙirƙiri asusu"
  ],
  "New to fajify?": [
    "You new to fajify?",
    "Ṣé o jẹ́ tuntun sí fajify?",
    "Ị bụ onye ọhụrụ na fajify?",
    "Sabon shiga fajify ne?"
  ],
  "Already have an account?": [
    "You get akaunt already?",
    "Ṣé o ti ní àkáǹtì?",
    "Ị nwere akaụntụ ugbua?",
    "Kana da asusu?"
  ],
  "Sign in": [
    "Sign in",
    "Wọlé",
    "Banye",
    "Shiga"
  ],
  "Register": [
    "Register",
    "Forúkọsílẹ̀",
    "Debanye aha",
    "Yi rajista"
  ],
  "Back": [
    "Go back",
    "Padà",
    "Laghachi",
    "Koma baya"
  ],
  "Phone sign-in": [
    "Sign in with phone",
    "Wọlé pẹ̀lú fóònù",
    "Jiri ekwentị banye",
    "Shiga ta waya"
  ],
  "Phone recovery": [
    "Recover with phone",
    "Gba àkáǹtì rẹ padà pẹ̀lú fóònù",
    "Weghachi akaụntụ site n’ekwentị",
    "Dawo da asusu ta waya"
  ],
  "Please wait…": [
    "Abeg wait…",
    "Jọ̀wọ́ dúró…",
    "Biko chere…",
    "Da fatan ka jira…"
  ],
  "Passwords do not match.": [
    "The two passwords no match.",
    "Àwọn ọ̀rọ̀ aṣínà méjèèjì kò bára mu.",
    "Okwuntughe abụọ ahụ adabaghị.",
    "Kalmomin sirrin ba su yi daidai ba."
  ],
  "Sign-in unavailable. Please retry.": [
    "You no fit sign in for now. Abeg try again.",
    "O kò lè wọlé báyìí. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kan sí i.",
    "Ị nweghị ike ịbanye ugbu a. Biko nwaa ọzọ.",
    "Ba a iya shiga yanzu. Da fatan ka sake gwadawa."
  ],
  "Include country code, for example +2348012345678": [
    "Put your country code, like +2348012345678",
    "Fi kóòdù orílẹ̀-èdè kún un, bíi +2348012345678",
    "Tinye koodu obodo, dịka +2348012345678",
    "Haɗa lambar ƙasa, misali +2348012345678"
  ],
  "Show password": [
    "Show password",
    "Fi ọ̀rọ̀ aṣínà hàn",
    "Gosi okwuntughe",
    "Nuna kalmar sirri"
  ],
  "Hide password": [
    "Hide password",
    "Fi ọ̀rọ̀ aṣínà pamọ́",
    "Zoo okwuntughe",
    "Ɓoye kalmar sirri"
  ],
  "Show confirmation password": [
    "Show the second password",
    "Fi ọ̀rọ̀ aṣínà ìjẹ́rìí hàn",
    "Gosi okwuntughe nkwado",
    "Nuna kalmar sirri ta tabbatarwa"
  ],
  "Hide confirmation password": [
    "Hide the second password",
    "Fi ọ̀rọ̀ aṣínà ìjẹ́rìí pamọ́",
    "Zoo okwuntughe nkwado",
    "Ɓoye kalmar sirri ta tabbatarwa"
  ],
  "Verify your second factor": [
    "Confirm your second sign-in step",
    "Jẹ́rìí ìgbésẹ̀ kejì fún wíwọlé",
    "Kwado nzọụkwụ nke abụọ nke nbanye",
    "Tabbatar da mataki na biyu na shiga"
  ],
  "Use your authenticator app or recovery code to continue.": [
    "Use your authenticator app or recovery code to continue.",
    "Lo áàpù ìjẹ́rìí rẹ tàbí kóòdù ìgbàpadà láti tẹ̀síwájú.",
    "Jiri ngwa nkwenye ma ọ bụ koodu mweghachi gaa n’ihu.",
    "Yi amfani da manhajar tabbatarwa ko lambar dawo da asusu don ci gaba."
  ],
  "Your operation, clearly managed.": [
    "See and manage how your business dey run.",
    "Ṣàkóso ìṣòwò rẹ kedere.",
    "Jikwaa ọrụ azụmahịa gị nke ọma.",
    "Sarrafa ayyukan kasuwancinka a sarari."
  ],
  "Manage reservations, orders, availability, performance and payouts from one responsive workspace.": [
    "Manage bookings, orders, free times, performance and payouts for one place.",
    "Ṣàkóso ìfipamọ́, àṣẹ, àyè, ìṣiṣẹ́ àti ìsanwó láti ibi kan.",
    "Jikwaa ndoputa, iwu, oge dị, arụmọrụ na ịkwụ ụgwọ n’otu ebe.",
    "Sarrafa ajiyar wuri, oda, samuwa, aiki da biyan kuɗi a wuri guda."
  ],
  "A busy restaurant prepared for service": [
    "Restaurant wey ready to serve",
    "Ilé oúnjẹ tó ṣetán láti ṣiṣẹ́",
    "Ụlọ nri dị njikere ije ozi",
    "Gidan abinci da ya shirya yin hidima"
  ],
  "Back to website": [
    "Go back to website",
    "Padà sí ojúlé",
    "Laghachi na weebụsaịtị",
    "Koma shafin yanar gizo"
  ],
  "Register your business": [
    "Register your business",
    "Forúkọ ìṣòwò rẹ sílẹ̀",
    "Debanye azụmahịa gị",
    "Yi rajistar kasuwancinka"
  ],
  "Sign in to manage your business account.": [
    "Sign in to manage your business account.",
    "Wọlé láti ṣàkóso àkọọ́lẹ̀ ìṣòwò rẹ.",
    "Banye ka ị jikwaa akaụntụ azụmahịa gị.",
    "Shiga don sarrafa asusun kasuwancinka."
  ],
  "Create your account to start setting up your business.": [
    "Open your account to start set up your business.",
    "Ṣẹ̀dá àkọọ́lẹ̀ rẹ láti ṣètò ìṣòwò rẹ.",
    "Mepụta akaụntụ ka ị malite ịhazi azụmahịa gị.",
    "Ƙirƙiri asusu don fara saita kasuwancinka."
  ],
  "Sign in to Business": [
    "Sign in to Business",
    "Wọlé sí Fajify Business",
    "Banye na Fajify Business",
    "Shiga Fajify Business"
  ],
  "Your business, in good company.": [
    "Your business dey good company.",
    "Ìṣòwò rẹ wà ní àárín àwọn tó dára.",
    "Azụmahịa gị nọ n’etiti ndị ọma.",
    "Kasuwancinka yana tare da nagartattu."
  ],
  "A welcoming restaurant dining space": [
    "Restaurant dining area wey welcome guests",
    "Ààyè jíjẹun tó gba àwọn àlejò",
    "Ebe iri nri na-anabata ndị ọbịa",
    "Wurin cin abinci mai maraba da baƙi"
  ],
  "Manage your business workspace, reservations and operations with confidence.": [
    "Manage your business, bookings and operations with confidence.",
    "Ṣàkóso ààyè ìṣòwò, ìfipamọ́ àti iṣẹ́ rẹ pẹ̀lú ìgboyà.",
    "Jikwaa ebe ọrụ azụmahịa, ndoputa na ọrụ gị na ntụkwasị obi.",
    "Sarrafa wurin aiki, ajiyar wuri da ayyukan kasuwancinka da ƙarfin gwiwa."
  ],
  "Fajify homepage": [
    "Fajify home page",
    "Ojú ìwé ilé Fajify",
    "Peeji mbido Fajify",
    "Shafin farko na Fajify"
  ],
 "MFA is optional for every role. Reauthenticate before changing a verified phone or removing MFA.":["MFA no be by force for any role. Confirm who you be again before you change verified phone or remove MFA.", "MFA jẹ́ àṣàyàn fún gbogbo ipa. Jẹ́rìí ìdánimọ̀ rẹ lẹ́ẹ̀kan sí i kí o tó yí fóònù tí a fọwọ́ sí padà tàbí yọ MFA kúrò.", "MFA bụ nhọrọ maka ọrụ niile. Gosipụta onye ị bụ ọzọ tupu ịgbanwe ekwentị akwadoro ma ọ bụ wepụ MFA.", "MFA zaɓi ne ga kowa. Sake tabbatar da shaidarka kafin canza wayar da aka tabbatar ko cire MFA."],
 "Current password":["Password wey you dey use", "Ọ̀rọ̀ìpamọ́ lọ́wọ́lọ́wọ́", "Okwuntughe nke ugbu a", "Kalmar sirri ta yanzu"],
 "Authenticator or phone code":["Code from authenticator or phone", "Kóòdù ohun èlò ìmúdájú tàbí fóònù", "Koodu ngwa nkwenye ma ọ bụ ekwentị", "Lambar manhajar tantancewa ko ta waya"],
 "MFA recovery code for reauthentication":["MFA recovery code to confirm who you be again", "Kóòdù ìmúpadàbọ̀ MFA láti jẹ́rìí ìdánimọ̀ lẹ́ẹ̀kan sí i", "Koodu mgbake MFA maka nkwenye ọzọ", "Lambar dawo da MFA don sake tantancewa"],
 "Reauthenticate":["Confirm who you be again", "Jẹ́rìí ìdánimọ̀ lẹ́ẹ̀kan sí i", "Gosipụta onye ị bụ ọzọ", "Sake tabbatar da shaida"],
 "Enroll authenticator":["Set up authenticator", "Ṣètò ohun èlò ìmúdájú", "Hazie ngwa nkwenye", "Saita manhajar tantancewa"],
 "Verify enrollment":["Confirm setup", "Jẹ́rìí ìṣètò", "Kwenye nhazi", "Tabbatar da saitin"],
 "Disable MFA":["Turn off MFA", "Pa MFA", "Gbanyụọ MFA", "Kashe MFA"],
 "Replace recovery codes":["Change recovery codes", "Rọ́pò àwọn kóòdù ìmúpadàbọ̀", "Dochie koodu mgbake", "Maye gurbin lambobin dawowa"],
 "Send phone OTP":["Send one-time code to phone", "Fi kóòdù ìgbà kan ránṣẹ́ sí fóònù", "Zipụ koodu otu ugboro na ekwentị", "Aika lambar amfani sau ɗaya zuwa waya"],
 "Verify phone":["Confirm phone number", "Jẹ́rìí nọ́ńbà fóònù", "Kwenye nọmba ekwentị", "Tabbatar da lambar waya"],
 "Revoke phone":["Remove phone number", "Yọ nọ́ńbà fóònù kúrò", "Wepụ nọmba ekwentị", "Cire lambar waya"],
 "Enter this setup key in your authenticator, then verify enrollment:":["Enter this key for your authenticator, then confirm setup:", "Tẹ kọ́kọ́rọ́ yìí sínú ohun èlò ìmúdájú rẹ, lẹ́yìn náà jẹ́rìí ìṣètò:", "Tinye igodo a n’ime ngwa nkwenye gị, mechaa kwado nhazi ya:", "Shigar da wannan maɓalli a manhajar tantancewa, sannan tabbatar da saitin:"],
 "Store these recovery codes offline. Each works once.":["Keep these recovery codes offline. Each one dey work only once.", "Fi àwọn kóòdù ìmúpadàbọ̀ yìí pamọ́ ní àìlórí ayélujára. Ọ̀kọ̀ọ̀kan ṣiṣẹ́ lẹ́ẹ̀kan ṣoṣo.", "Debe koodu mgbake ndị a n’enweghị ịntanetị. Nke ọ bụla na-arụ ọrụ naanị otu ugboro.", "Ajiye waɗannan lambobin dawowa ba tare da intanet ba. Kowacce tana aiki sau ɗaya."],
 "I saved my codes":["I don save my codes", "Mo ti fi àwọn kóòdù mi pamọ́", "Edebewo m koodu m", "Na ajiye lambobina"],
 "Email and SMS delivery are deferred. Phone verification is disabled; authenticator MFA and recovery codes remain available.":["Email and SMS no dey go for now. You no fit confirm phone, but authenticator MFA and recovery codes still dey work.", "Fífi ímeèlì àti SMS ránṣẹ́ ti sún síwájú. Ìmúdájú fóònù kò ṣiṣẹ́; MFA àti àwọn kóòdù ìmúpadàbọ̀ ṣì wà.", "E yigharịrị nnyefe email na SMS. Nkwenye ekwentị adịghị arụ ọrụ; MFA na koodu mgbake ka dị.", "An jinkirta aika imel da SMS. Ba a kunna tantance waya ba; MFA ta manhaja da lambobin dawowa suna nan."],
 "Completed. MFA is optional; verification is required to finish enrollment.":["E don complete. MFA no be by force; confirm am to finish setup.", "Ó parí. MFA jẹ́ àṣàyàn; o gbọ́dọ̀ jẹ́rìí rẹ̀ kí o tó parí ìṣètò.", "Emechara. MFA bụ nhọrọ; a ga-akwadorịrị ya iji mechaa nhazi.", "An kammala. MFA zaɓi ne; sai an tabbatar don kammala saiti."],
 "Request failed":["Request no go through", "Ìbéèrè kò ṣàṣeyọrí", "Arịrịọ agaghị nke ọma", "Buƙatar ba ta yi nasara ba"],
 "Workspace":["Workspace", "Àyè iṣẹ́", "Ebe ọrụ", "Wurin aiki"],
 "Account security":["Account safety", "Ààbò àkọọ́lẹ̀", "Nchekwa akaụntụ", "Tsaron asusu"],
 "← All experiences":["← All experiences", "← Gbogbo ìrírí", "← Ahụmahụ niile", "← Dukkan abubuwan da ake yi"],
 "Business workspace →":["Business workspace →", "Àyè iṣẹ́ ìṣòwò →", "Ebe ọrụ azụmahịa →", "Wurin aikin kasuwanci →"],
 "Restaurant prepared for service":["Restaurant wey ready to serve", "Ilé oúnjẹ tó ṣetán láti ṣiṣẹ́", "Ụlọ nri dị njikere ịrụ ọrụ", "Gidan abinci da aka shirya don hidima"],
 "Email and SMS delivery are not available yet":["Email and SMS no dey available yet", "Fífi ímeèlì àti SMS ránṣẹ́ kò tíì wà", "Nnyefe email na SMS adịbeghị", "Aika imel da SMS bai fara aiki ba tukuna"],
 "Password recovery, phone sign-in and delivery-dependent verification are currently disabled. No code or recovery message has been sent.":["Password recovery, phone sign-in and verification wey need message no dey work now. We never send any code or recovery message.", "Ìmúpadàbọ̀ ọ̀rọ̀ìpamọ́, wíwọlé pẹ̀lú fóònù àti ìmúdájú tó nílò ìfiranṣẹ́ kò ṣiṣẹ́ lọ́wọ́lọ́wọ́. A kò fi kóòdù tàbí ìfiránṣẹ́ ìmúpadàbọ̀ ránṣẹ́.", "Mgbake okwuntughe, nbanye ekwentị na nkwenye chọrọ ozi adịghị arụ ọrụ ugbu a. Ezipụghị koodu ma ọ bụ ozi mgbake.", "Dawo da kalmar sirri, shiga da waya da tantancewar da ke buƙatar saƙo ba sa aiki yanzu. Ba a aika lamba ko saƙon dawowa ba."],
 "Sign in with your password":["Use your password sign in", "Lo ọ̀rọ̀ìpamọ́ rẹ láti wọlé", "Jiri okwuntughe gị banye", "Shiga da kalmar sirrinka"],
 "All experiences":["See everything", "Gbogbo ìrírí", "Ahụmahụ niile", "Dukkan abubuwan da ake yi"],
};
export default messages;
