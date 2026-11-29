(function initEEI18N() {
  const CURRENCIES = {
    USD: { code: 'USD', symbol: '$', rate: 1, decimals: 0, label: 'USD · $', nameAr: 'دولار أمريكي', nameEn: 'US Dollar', nameFr: 'Dollar US' },
    SAR: { code: 'SAR', symbol: 'SAR ', rate: 3.75, decimals: 0, label: 'SAR · ر.س', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal', nameFr: 'Riyal saoudien' },
    AED: { code: 'AED', symbol: 'AED ', rate: 3.67, decimals: 0, label: 'AED · د.إ', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham', nameFr: 'Dirham EAU' },
    EGP: { code: 'EGP', symbol: 'EGP ', rate: 49.5, decimals: 0, label: 'EGP · ج.م', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound', nameFr: 'Livre égyptienne' },
    KWD: { code: 'KWD', symbol: 'KWD ', rate: 0.31, decimals: 1, label: 'KWD · د.ك', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar', nameFr: 'Dinar koweïtien' },
    EUR: { code: 'EUR', symbol: '€', rate: 0.92, decimals: 0, label: 'EUR · €', nameAr: 'يورو', nameEn: 'Euro', nameFr: 'Euro' },
    GBP: { code: 'GBP', symbol: '£', rate: 0.79, decimals: 0, label: 'GBP · £', nameAr: 'جنيه إسترليني', nameEn: 'British Pound', nameFr: 'Livre sterling' }
  };

  const LANGS = {
    ar: { code: 'ar', label: 'AR', name: 'العربية', dir: 'rtl' },
    en: { code: 'en', label: 'EN', name: 'English', dir: 'ltr' }
  };

  const STORAGE_LANG = 'ee_lang';
  const STORAGE_CURRENCY = 'ee_currency';

  function getSavedLang() {
    try {
      const v = localStorage.getItem(STORAGE_LANG);
      if (!v) return 'ar';
      if (Object.hasOwn(LANGS, v)) return v;
      localStorage.setItem(STORAGE_LANG, 'en');
      return 'en';
    } catch {
      return 'ar';
    }
  }

  function getSavedCurrency() {
    try {
      const v = localStorage.getItem(STORAGE_CURRENCY);
      return v && Object.hasOwn(CURRENCIES, v) ? v : 'USD';
    } catch {
      return 'USD';
    }
  }

  let currentLang = getSavedLang();
  let currentCurrency = getSavedCurrency();
  document.documentElement.lang = (LANGS[currentLang] || LANGS.ar).code;
  document.documentElement.dir = (LANGS[currentLang] || LANGS.ar).dir;

  const textNodeOriginals = new WeakMap();
  const attrOriginals = new WeakMap();
  const htmlBlockOriginals = new WeakMap();

  const DICT = {
    en: {
      'الدولة': 'Country',
      'الوصول جواً': 'By air',
      'الوصول براً': 'Overland',
      'النتائج مرجعية. تحقق من المواعيد والتوفر لدى شركة الطيران.': 'Results are for reference. Check schedules and availability with the airline.',
      "طلب حجز سيارتك أو خدمة المطار": "Request a car or airport service",
      "اختر الخدمة والسيارة والتواريخ المناسبة لك، ثم راجع الملخص وأرسل طلبك.": "Choose your service, car and dates, then review and send your request.",
      "تابع عبر واتساب": "Continue on WhatsApp",
      "أرسل الطلب من واتساب، وسيؤكد الفريق توفر الخدمة والسعر بعد المراجعة.": "Send your request on WhatsApp. The team will review it and confirm availability and price.",
      "أرسل الطلب من الموقع": "Submit request online",
      "احفظ الخطة": "Save plan",
      "شارك الخطة": "Share plan",
      "ابدأ خطة جديدة": "Start a new plan",
      "عندي رحلة بالفعل": "I already have a flight",
      "عرض المحطات": "Show stops",
      "سيارات فاخرة بسائق واستقبال مطار في القاهرة": "Luxury chauffeur cars and airport meet-and-greet in Cairo",
      "اكتب عدد الركاب والحقائب وموعد وصولك لنقترح سيارة وخدمة مطار تناسب رحلتك.": "Tell us your party size, luggage and arrival time for a car and airport service recommendation.",
      "باقات الرحلة": "Trip packages",
      "المطار إلى الفندق": "Airport to hotel",
      "كمفورت وسيارة عائلية": "Comfort and family car",
      "سيارة بسائق ليوم كامل": "Full-day chauffeur",
      "اختر الباقة": "Choose package",
      "سيارة بسائق من مطار القاهرة إلى عنوان واحد. يعتمد العرض على السيارة والوجهة.": "A chauffeur transfer from Cairo Airport to one address. The quote depends on the vehicle and destination.",
      "استقبال سريع وسيارة حسب عدد الركاب والحقائب. تظهر رسوم الفيزا والتوصيل في تقدير الخدمة عند اختيارها أو في عرض الفريق.": "Fast-track arrival and a vehicle sized for your group and luggage. Visa and transfer fees appear in the estimate or team quote.",
      "تنقّل بين محطاتك. يحدد الفريق ساعات الخدمة والسعر وأي رسوم إضافية حسب المسار.": "Travel between your stops. The team quotes service hours, price and any additional fees based on your route.",
      "مسح الفلاتر": "Clear filters",
      "لا توجد سيارات مطابقة للبحث الحالي.": "No cars match your search.",
      // Navbar & Shared
      'الرئيسية': 'Home',
      'الأسطول': 'Fleet',
      'كمفورت المطار': 'Airport Comfort',
      'الوصول للقاهرة': 'Travel to Cairo',
      'خريطة القاهرة': 'Cairo Map',
      'المستشار الذكي': 'Smart Advisor',
      'احجز الآن': 'Book Now',
      'فتح القائمة': 'Open Menu',
      'إغلاق': 'Close',
      'اللغة': 'Language',
      'العملة': 'Currency',
      'لا توجد نتائج مطابقة': 'No matching results',
      'EIGHTY EIGHT — تأجير سيارات فاخرة وخدمات كبار الشخصيات في القاهرة': 'EIGHTY EIGHT — Luxury Chauffeur & VIP Services in Cairo',
      'EIGHTY EIGHT — تأجير سيارات فاخرة وخدمات كبار الشخصيات': 'EIGHTY EIGHT — Luxury Chauffeur & VIP Services',

      // Home (index.html)
      'حيث يبدأ حضورك الفاخر قبل أن تطأ قدماك أرض القاهرة': 'Where your luxury arrival begins before stepping onto Cairo soil',
      'احجز رحلتك الآن': 'Book Your Trip Now',
      'اسأل المستشار الذكي': 'Ask Smart Advisor',
      'سيارة فاخرة بالسائق': 'Chauffeur Luxury Vehicles',
      'مرسيدس مايباخ وفانات كبار الشخصيات': 'Mercedes-Maybach & VIP Executive Vans',
      'دولة مغطاة للوصول': 'Countries Covered to Cairo',
      'رحلات جوية ومسارات برية إلى القاهرة': 'Air flights & overland routes to Cairo',
      'استقبال وتوديع كمفورت': 'Airport Comfort Meet & Assist',
      'متابعة فورية وتنسيق كامل بالمطار': 'Instant coordination across all terminals',
      'تقييم عملاء Google': 'Google Customer Rating',
      'معايير ضيافة والتزام معتمدة': 'Certified hospitality & punctuality standards',
      'كل خدمة في مساحتها الخاصة — تنقّل بوضوح وفخامة': 'Every Service in Its Dedicated Space — Move With Clarity & Luxury',
      'صمّمنا الموقع ليكون مبسطاً ومنظماً: الصفحة الرئيسية للمعلومات الأساسية، ولكل خدمة صفحتها المتخصصة بكامل تفاصيلها.': 'Designed to be clean and structured: essential overview on Home, with a dedicated full-detail page for every service.',
      'الأسطول الفاخر (18 سيارة)': 'Luxury Fleet (18 Vehicles)',
      'استعرض سيارات VIP، الفان العائلي، الدفع الرباعي، والسيدان بالسائق مع المقارنة السريعة والفلترة الذكية.': 'Explore VIP sedans, executive vans, SUVs, and practical chauffeur cars with quick compare & smart filtering.',
      'استعرض الأسطول': 'Explore Fleet',
      'كمفورت مطار القاهرة': 'Cairo Airport Comfort',
      'استقبال وتوديع المسار السريع في جميع صالات المطار، تجهيز الفيزا، وتجربة لوحة الترحيب باسمك مع الحاسبة الفورية.': 'VIP Fast-Track arrival & departure across all terminals, visa setup, welcome-board preview & instant calculator.',
      'احسب واحجز كمفورت': 'Calculate & Book Comfort',
      'الوصول إلى القاهرة (جواً وبراً)': 'Travel to Cairo (Air & Overland)',
      'كشف تلقائي لموقعك، دليل 195+ دولة ومدنها للرحلات المباشرة والترانزيت، مع خرائط مسارات السفر البري والدول العابرة.': 'Auto-location detection, 195+ countries & cities air guide plus overland transit routes to Cairo.',
      'تخطيط الوصول للقاهرة': 'Plan Cairo Arrival',
      'خريطة القاهرة التفاعلية': 'Interactive Cairo Map',
      'حدّد أكثر من محطة في رحلتك داخل القاهرة، ورتّب المسار للأقصر مسافة بالذكاء الهندسي قبل تأكيد سيارتك.': 'Plot multi-stop Cairo itineraries and auto-optimize the shortest route before confirming your vehicle.',
      'افتح الخريطة الذكية': 'Open Smart Map',
      'صف لنا عدد مرافقينك وبرنامجك وميزانيتك، وسيقترح عليك مستشارنا الذكي السيارة الأنسب وخطة الوصول فوراً.': 'Describe your group size, luggage, and schedule to get instant vehicle & route recommendations.',
      'تحدّث مع المستشار الآن': 'Chat With Advisor Now',
      'تذكرة الحجز الذكية باختيار السيارة أو خدمة كمفورت والتواريخ العربية المباشرة والإرسال الفوري عبر واتساب.': 'Smart booking ticket to select your vehicle or Airport Comfort, travel dates, and send directly on WhatsApp.',
      'ابدأ الحجز المباشر': 'Start Direct Booking',
      'سيارات فاخرة': 'Luxury Vehicles',
      'تشكيلة مختارة بعناية تليق بذوقك وتناسب مناسباتك ورحلات الأعمال والعائلات.': 'A curated fleet tailored to your taste for VIP occasions, corporate trips, and families.',
      'تجربة حجز واضحة': 'Seamless Booking Flow',
      'كل خطوة منظمة — من تخطيط الوصول للمطار وحتى استلام السيارة دون أي تعقيد.': 'Every step organized — from airport planning and fast-track arrival to private chauffeur pickup.',
      'تواصل مباشر 24/7': '24/7 Direct Concierge',
      'ردّ فوري على استفسارك عبر الاتصال أو الواتساب وتنسيق مستمر مع فريق العمليات.': 'Immediate response via phone or WhatsApp with round-the-clock operations coordination.',
      'مقرنا الرئيسي وخريطة التغطية في القاهرة': 'Our Headquarters & Cairo Coverage Map',
      'شارع فريد شوقي، الحويطية، العجوزة — استعرض مناطق التغطية وخطط مسار رحلتك من صالات المطار إلى قلب القاهرة.': 'Farid Shawky St, Agouza, Cairo — explore coverage zones and plan your route from the airport.',
      'استكشف خريطة القاهرة التفاعلية': 'Explore Interactive Cairo Map',
      'فتح الموقع في خرائط Google': 'Open in Google Maps',
      'تواصل معنا مباشرة': 'Contact Us Directly',
      'فريق الإدارة واستقبال كمفورت في خدمتك على مدار الساعة.': 'Our management and airport Comfort concierge team are at your service 24/7.',
      'م. محمد حسن': 'Eng. Mohamed Hassan',
      'م. مصطفى ربيع': 'Eng. Mostafa Rabie',
      'اتصال': 'Call',
      'واتساب': 'WhatsApp',
      'سناب شات': 'Snapchat',
      'تيك توك': 'TikTok',
      'حجز كمفورت المباشر': 'Direct Comfort Booking',
      'واتساب كمفورت': 'Comfort WhatsApp',
      'الأسئلة الشائعة': 'Frequently Asked Questions',
      'هل جميع السيارات متاحة بسائق خاص؟': 'Are all vehicles provided with a private chauffeur?',
      'نعم، جميع سيارات الأسطول (18 سيارة) متوفرة بخدمة السائق المحترف على مدار 24 ساعة في القاهرة ومناطقها.': 'Yes, all 18 fleet vehicles include a professional chauffeur 24/7 across Greater Cairo.',
      'ما هو شرط حجز خدمة الاستقبال والتوديع كمفورت بالمطار؟': 'What is required to book Airport Comfort Meet & Assist?',
      'يجب إرسال صورة تيكت الطيران وصور الجوازات عبر الواتساب قبل موعد الرحلة بـ 24 ساعة على الأقل لتجهيز التصاريح والفيزا مسبقاً.': 'Flight ticket and passport copies must be sent via WhatsApp at least 24 hours before arrival for permits and visa preparation.',
      'كيف يساعدني المستشار الذكي في اختيار السيارة؟': 'How does the Smart Advisor help choose a vehicle?',
      'عبر صفحة المستشار الذكي تكتب عدد الأفراد وطابع رحلتك ليرشح لك أنسب السيارات والباقات وينقلك مباشرة لصفحة الحجز.': 'Share your group size, luggage, and travel style in the Smart Advisor to get instant vehicle matches and booking links.',
      'هل يوجد توصيل خارج القاهرة أو رحلات يومية؟': 'Do you cover trips outside Cairo or full-day rentals?',
      'بالتأكيد، نوفر الإيجار اليومي والأسبوعي ورحلات رجال الأعمال والعائلات داخل القاهرة وخارجها حسب التنسيق المسبق.': 'Certainly, we provide daily, weekly, corporate, and family chauffeur charters inside and outside Cairo.',

      // Fleet (fleet.html)
      'أسطولنا الفاخر (18 سيارة) — EIGHTY EIGHT': 'Luxury Fleet (18 Vehicles) — EIGHTY EIGHT',
      'أسطولنا الفاخر في القاهرة — 18 سيارة مختارة بالسائق': 'Our Cairo Luxury Fleet — 18 Chauffeur-Driven Vehicles',
      'أسطولنا الفاخر في القاهرة': 'Our Cairo Luxury Fleet',
      'فخامة الحضور ودقة المواعيد: اختر الفئة المناسبة لرحلتك، قارن بين المواصفات، وانتقل للحجز الفوري بضغطة واحدة.': 'Presence and punctuality: choose your ideal category, compare specifications, and book in one click.',
      'فلتر الاختيار السريع': 'Quick Selection Filter',
      'تصفية سريعة للسيارة المناسبة': 'Filter Quickly for Your Ideal Car',
      'عدد الركاب': 'Passengers',
      '1 إلى 4 ركاب': '1 to 4 Passengers',
      '5 ركاب': '5 Passengers',
      '6 إلى 7 ركاب (عائلي)': '6 to 7 Passengers (Family)',
      'نوع المشوار': 'Trip Type',
      'الكل': 'All',
      'فخامة VIP': 'VIP Luxury',
      'فان عائلي': 'Family Van',
      'دفع رباعي': '4x4 SUV',
      'سيدان': 'Sedan',
      'عرض المقارنة': 'Compare Selected',
      'مسح': 'Clear',
      'مقارنة السيارات السريعة': 'Quick Vehicle Comparison',
      'ابحث عن سيارة...': 'Search for a vehicle...',

      // Comfort (comfort.html)
      'خدمة كمفورت مطار القاهرة — EIGHTY EIGHT': 'Cairo Airport Comfort Service — EIGHTY EIGHT',
      'خدمة المسار السريع — كمفورت (جميع صالات مطار القاهرة)': 'VIP Fast-Track Service — Comfort (All Cairo Terminals)',
      'خدمة المسار السريع': 'VIP Fast-Track Service',
      'عبورٌ ملكي بدون طوابير: يستقبلك مندوبنا الخاص بلوحة اسمك عند البوابة ويُنهي إجراءات الفيزا والجوازات خلال دقائق.': 'Zero-queue VIP passage: our representative greets you at the gate with your name board and completes visa & passport clearance in minutes.',
      'خدمة الاستقبال كمفورت': 'Airport Comfort Arrival Meet & Assist',
      'يقوم المندوب باستخراج وتجهيز الفيزا قبل وصولك وينتظرك بلوحة مكتوب عليها اسمك عند الصالة، ومن ثم إنهاء الإجراءات وختم الجواز دون الوقوف بالطابور ويصطحبك حتى باب الخروج.': 'Our representative prepares your visa prior to arrival, meets you inside the terminal with your personal name board, fast-tracks passport control, and escorts you to the exit.',
      'جرّب اسمك على لوحة الاستقبال بالمطار': 'Preview your name on the Airport Welcome Board',
      'اكتب اسمك ليظهر على لوحة المندوب...': 'Type your name to preview on the welcome board...',
      'أهلاً وسهلاً بك في القاهرة': 'Welcome to Cairo',
      'اسمك الكريم هنا': 'Your Name Here',
      'خدمة التوديع كمفورت': 'Airport Comfort Departure Assist',
      'يقوم المندوب بانتظارك عند بوابة المغادرة بعد التنسيق المسبق هاتفياً بالموعد المناسب، ويصطحبك بالمسار السريع لتسجيل الأمتعة وإصدار البوردينق وختم الجواز وصولاً لبوابة صعود الطائرة.': 'Our representative meets you at departure curbside, escorts you through fast-track baggage drop, boarding pass, and passport clearance up to your boarding gate.',
      'شرط الحجز: إرسال تيكت الطيران وصور الجوازات واتساب قبل الرحلة بـ 24 ساعة على الأقل.': 'Booking requirement: Send flight ticket and passport photos on WhatsApp at least 24 hours prior to travel.',
      'حاسبة خدمة كمفورت الفورية': 'Instant Comfort Fee Calculator',
      'نوع الخدمة': 'Service Type',
      'استقبال كمفورت': 'Arrival Comfort',
      'توديع كمفورت': 'Departure Comfort',
      'استقبال + توديع': 'Arrival + Departure',
      'عدد الأفراد': 'Travelers',
      'إضافة استخراج وتجهيز الفيزا (': 'Add Entry Visa Preparation (',
      'للفرد)': 'per person)',
      'تُجهز مسبقاً قبل وصول الطائرة لتوفير وقت الانتظار بالكامل': 'Prepared before landing to eliminate all terminal queue wait time',
      'التكلفة التقديرية (فرد': 'Estimated Cost (1 pax',
      '· فردين': '· 2 pax',
      '· مجموعات': '· Groups',
      '/فرد)': '/pax)',
      'احجز خدمة كمفورت الآن': 'Book Comfort Service Now',
      'تفاصيل التكلفة ومشمولات الخدمة': 'Pricing Breakdown & Inclusions',
      'تكلفة خدمة المسار السريع': 'Fast-Track Service Fee',
      'رسوم الفيزا الاختيارية': 'Optional Visa Fee',
      'غير مضافة': 'Not Added',
      'استقبال بلوحة اسمك الخاصة': 'Meet & greet with custom name board',
      'إنهاء الجوازات دون طابور': 'Fast-track passport control',
      'مرافقة حتى الأمتعة والسيارة': 'Escort through baggage claim to car',
      'دعم جميع صالات المطار 1 و 2 و 3': 'Available across Terminals 1, 2 & 3',

      // Travel to Cairo (travel-to-cairo.html)
      'الوصول إلى القاهرة جواً وبراً (195+ دولة) — EIGHTY EIGHT': 'Travel to Cairo by Air & Overland (195+ Countries) — EIGHTY EIGHT',
      'دليل الوصول العالمي (195+ دولة)': 'Global Arrival Guide (195+ Countries)',
      'الوصول إلى القاهرة جواً وبراً — من أي دولة في العالم': 'Travel to Cairo by Air & Overland — From Anywhere in the World',
      'نكشف موقعك تلقائياً ونعرض رحلات الطيران المباشرة والترانزيت من جميع دول العالم، بالإضافة لمسارات السفر البري والدول العابرة وصولاً إلى القاهرة.': 'Auto-detects your country and displays direct flights, logical transit hubs, and overland regional routes to Cairo.',
      'الوصول جواً (رحلات الطيران)': 'By Air (Flight Routes)',
      'الوصول براً (المسارات البرية والدول العابرة)': 'Overland Routes (Border Crossings)',
      'تحديد موقعي بالـ GPS': 'Detect My Location (GPS)',
      'حدد دولتك وتواريخ السفر': 'Select Your Country & Travel Dates',
      'اختر دولتك لعرض المسار البري': 'Choose Country for Overland Route',
      'ابحث برمز الرحلة': 'Lookup Flight Code',
      'رقم الحجز (PNR)': 'Booking PNR',
      'أدخل رمز الرحلة لتحديدها تلقائياً على الخريطة، أو أرفق رقم الحجز PNR لتسريع تجهيز استقبال كمفورت.': 'Enter a flight code to locate it on the map, or attach your PNR for expedited Comfort terminal setup.',
      'الدولة (ابحث في 195+ دولة)': 'Country (Search 195+ Countries)',
      'مدينة المغادرة (IATA)': 'Departure City (IATA)',
      'تاريخ الوصول': 'Arrival Date',
      'تاريخ المغادرة': 'Departure Date',
      'مدة الإقامة بالقاهرة:': 'Cairo Stay Duration:',
      'الرحلات المتوفرة بالمسار:': 'Available Route Options:',
      'حالة المسار البري:': 'Overland Route Status:',
      'احجز الاستقبال + السيارة عبر واتساب': 'Book Pickup + Car via WhatsApp',
      'نقل البيانات إلى صفحة الحجز الذكي': 'Transfer Details to Smart Booking',
      'خريطة الوصول إلى القاهرة (جواً وبراً)': 'Cairo Air & Overland Route Map',
      'الرحلات المتوفرة': 'Available Flights',
      'مباشر فقط': 'Direct Only',
      'ترانزيت فقط': 'Transit Only',
      'الترتيب: الأسرع': 'Sort: Fastest',
      'الترتيب: المباشر أولاً': 'Sort: Direct First',
      'الترتيب: الناقل': 'Sort: Airline',
      'دليل دول العالم للوصول إلى القاهرة': 'Global Country Directory to Cairo',
      'تعرض القائمة الافتراضية أشهر الدول والمحطات طلباً — استخدم خانة البحث لاستعراض أي دولة من دول العالم الـ 195+.': 'Popular destinations shown by default — search to explore all 195+ world countries.',
      'الطرق والمحاور المؤدية إلى مطار القاهرة الدولي': 'Key Corridors Serving Cairo International Airport',
      'مساراتنا المعتمدة بالسائق للوصول من وإلى جميع صالات المطار في أسرع وقت ممكن.': 'Our approved chauffeur corridors for fast transfers to and from every terminal.',
      'موازنة الرحلتين': 'Compare 2 Flights',
      'موازنة ومقارنة الرحلات': 'Flight Comparison',
      'مثال: SV 305 أو EK 927': 'e.g. SV 305 or EK 927',
      'مثال: X8K92P (اختياري)': 'e.g. X8K92P (optional)',
      'اختر الوصول': 'Select arrival',
      'اختر المغادرة': 'Select departure',
      'ابحث عن أي دولة أو مدينة عالمية...': 'Search any country, city or IATA code...',

      // Cairo Map (cairo-map.html)
      'EIGHTY EIGHT — مخطط رحلات القاهرة الذكي (متعدد المحطات)': 'EIGHTY EIGHT — Multi-Stop Cairo Route Planner',
      'مخطط القاهرة الذكي': 'Smart Cairo Route Planner',
      'خطّط مشوارك خطوة بخطوة وأضف أكثر من محطة بسهولة.': 'Plan your journey step by step and optimize multiple stops easily.',
      'رتّب الأقصر': 'Optimize Route',
      'إضافة محطة أو معلم': 'Add Stop or Landmark',
      '+ إضافة': '+ Add',
      'جولات سريعة جاهزة': 'Quick Preset Tours',
      '2. ملخص المسار والسيارة': '2. Route Summary & Vehicle',
      'المحطات': 'Stops',
      'المسافة': 'Distance',
      'الوقت': 'Est. Time',
      'اضغط على أي معلم في الخريطة لإضافته لمسارك.': 'Click any marker on the map to add it to your route.',
      'اختر السيارة للمشوار': 'Select Vehicle for Trip',
      'اختر السيارة (اختياري)...': 'Choose vehicle (optional)...',
      '3. تأكيد وحجز المشوار': '3. Confirm & Book Trip',
      'احجز هذا المسار عبر واتساب': 'Book This Route on WhatsApp',
      'نقل المسار إلى نموذج الحجز الذكي': 'Send Route to Smart Booking',
      'الكل (24)': 'All (24)',
      'المعالم السياحية': 'Landmarks',
      'صالات المطار': 'Airport Terminals',
      'أحياء القاهرة': 'Cairo Districts',
      'مقر EIGHTY EIGHT': 'EIGHTY EIGHT HQ',
      'معالم سياحية': 'Landmarks',

      // Advisor (advisor.html)
      'المستشار الذكي — EIGHTY EIGHT': 'Smart Travel Concierge — EIGHTY EIGHT',
      'مستشار EIGHTY EIGHT الذكي — متاح 24/7': 'EIGHTY EIGHT Smart Concierge — Live 24/7',
      'المستشار الذكي لاختيار سيارتك ومسار رحلتك': 'Smart Concierge for Your Cairo Vehicle & Itinerary',
      'استشارة وحوار تفاعلي مباشر': 'Interactive Live Trip Consultation',
      'محادثة متصلة لتخطيط السيارة، المطار، والبرنامج اليومي': 'Connected chat to plan your car, airport Fast-Track & daily Cairo itinerary',
      'محادثة جديدة': 'New Chat',
      'عائلة 6 أفراد مع شنط': 'Family of 6 with luggage',
      'استقبال VIP + مرسيدس S500': 'VIP Reception + Mercedes S500',
      'برنامج سياحي 3 أيام': '3-Day Cairo Itinerary',
      'السفر من السعودية جواً أو براً': 'Traveling from Saudi (Air/Overland)',
      'إرسال': 'Send',
      'ملخص رحلتك المباشر': 'Live Trip Summary',
      'يتحدّث تلقائياً': 'Auto-Updating',
      'تُجمع تفاصيل رحلتك هنا تلقائياً أثناء المحادثة (الركاب، الوجهة، السيارة المقترحة، وتقدير كمفورت المطار) لتنفيذ الحجز بضغطة واحدة.': 'Your trip details sync here automatically as we chat (travelers, origin, car match & Comfort estimate) for one-click booking.',
      'الحالة:': 'Status:',
      'بانتظار تفاصيل رحلتك': 'Awaiting your trip details',
      'الانتقال للحجز المباشر': 'Proceed to Direct Booking',
      'كيف نساعدك في التخطيط؟': 'How We Help Plan Your Trip',
      'ترشيح السيارة بالسائق حسب الركاب والحقائب': 'Match chauffeur vehicles by travelers & bags',
      'حساب وتنسيق خدمة كمفورت واستخراج الفيزا بالمطار': 'Calculate Airport Comfort & Visa Fast-Track',
      'بناء برنامج سياحي يومي ومقارنة مسارات الوصول': 'Design daily Cairo plans & compare arrival routes',
      'استعراض جميع السيارات (18 سيارة)': 'Browse Full Fleet (18 Vehicles)',
      'حاسبة خدمة كمفورت بالمطار': 'Airport Comfort Fee Calculator',
      'دليل الوصول إلى القاهرة جواً وبراً': 'Air & Overland Guide to Cairo',
      'مخطط خريطة القاهرة التفاعلي': 'Interactive Cairo Route Map',
      'اكتب رسالتك هنا وتناقش معنا... (Enter للإرسال · Shift+Enter لسطر جديد)': 'Ask or plan your trip here... (Enter to send · Shift+Enter for new line)',

      // Booking (booking.html)
      'نموذج الحجز الذكي — EIGHTY EIGHT': 'Smart Booking — EIGHTY EIGHT',
      'نموذج الحجز الذكي — تأكيد مباشر خلال ثوانٍ': 'Smart Booking — Instant Confirmation in Seconds',
      'اختر الخدمة، السيارة المفضلة، وتواريخ الوصول والمغادرة بالعربي، وعاين تذكرة الحجز المباشرة قبل إرسالها لفريقنا عبر واتساب.': 'Choose your service, preferred car and dates, preview your live reservation ticket, and send directly via WhatsApp.',
      '1. اختر نوع الخدمة': '1. Select Service Type',
      'سيارة بالسائق': 'Chauffeur Car',
      'باقة كاملة': 'Full Package',
      'الاسم الكامل': 'Full Name',
      'يرجى إدخال الاسم الكريم لإتمام الطلب': 'Please enter your full name to continue',
      'رقم الجوال (اختياري)': 'Phone / WhatsApp (Optional)',
      'السيارة المطلوبة (قابلة للبحث)': 'Preferred Vehicle (Searchable)',
      'اختر السيارة من الأسطول (أو تُحدد لاحقاً)': 'Select a vehicle (or decide later)',
      'تاريخ الاستلام / الوصول': 'Pickup / Arrival Date',
      'تاريخ التسليم / المغادرة': 'Return / Departure Date',
      'تاريخ التسليم يجب أن يكون بعد الاستلام': 'Return date must be after pickup date',
      'مسؤول التواصل المفضّل': 'Preferred Coordinator',
      'ملاحظات إضافية (رقم الرحلة، الصالة، أو الوجهة)': 'Additional Notes (Flight No., Terminal, Destination)',
      'ملخص الحجز المباشر': 'Live Reservation Summary',
      'الخدمة': 'Service',
      'تأجير سيارة بالسائق': 'Chauffeur Car Rental',
      'السيارة': 'Vehicle',
      'تُحدد لاحقاً': 'To be confirmed',
      'المسار': 'Route',
      'الفترة': 'Dates',
      'تُحدد عند التواصل': 'To be scheduled',
      'المدة التقديرية': 'Est. Duration',
      'التواصل مع': 'Coordinator',
      'إرسال الطلب عبر واتساب الآن': 'Send Booking via WhatsApp Now',
      'نسخ تفاصيل الطلب': 'Copy Booking Summary',
      'خطّط مسارك على خريطة القاهرة': 'Plan Your Route on Cairo Map',
      'اكتب اسمك الكريم': 'Enter your full name',
      'اختر تاريخ الوصول': 'Select arrival date',
      'اختر تاريخ المغادرة': 'Select departure date',
      'مثال: وصول صالة 3 الساعة 8 مساءً، التوجه إلى الزمالك...': 'Example: Arriving Terminal 3 at 8 PM, transfer to Zamalek...'
    },
  };

  // Mixed-span HTML templates keyed by normalized textContent
  const MIXED_HTML = {
    '« في EIGHTY EIGHT لا ننقلك بين وجهات القاهرة فحسب — نحن نرتّب لحظة وصولك من صالة المطار وحتى آخر مشوار بهيبةٍ، انضباطٍ، ورفاهية تليق بمقامك. »': {
      en: '“At <span>EIGHTY EIGHT</span>, we don’t merely drive you around Cairo — we orchestrate your journey from the terminal gate to your final stop with prestige, precision, and effortless luxury.”',
    },
    'لماذا EIGHTY EIGHT؟': {
      en: 'Why <span style="white-space:nowrap"><span class="en">EIGHTY EIGHT</span>?</span>',
    },
    'أخبرنا بعدد الركاب، الحقائب، وطبيعة زيارتك للقاهرة، وسيرشّح لك مستشار EIGHTY EIGHT السيارة المثالية وخطة الاستقبال المناسبة فوراً.': {
      en: 'Tell us your group size, luggage, and Cairo travel plans — our <span class="en">EIGHTY EIGHT</span> concierge will recommend the ideal car and arrival plan immediately.',
    },
    'أهلاً بك في EIGHTY EIGHT بالقاهرة. اكتب لي تفاصيل رحلتك أو اطلب مني التخطيط معك (عدد الأفراد، الحقائب، مدينة القدوم، مدة الإقامة، أو إذا كنت تحتاج خدمة كمفورت بالمطار) وسنتناقش خطوة بخطوة حتى تجهيز الحجز المثالي لك.': {
      en: 'Welcome to <strong style="color:var(--ice);">EIGHTY EIGHT</strong> in Cairo. Tell me your trip details or ask me to plan with you (travelers, luggage, departure city, stay length, or Airport Comfort) and we will refine everything step by step.',
    }
  };
  MIXED_HTML['تناقش معنا حول تفاصيل رحلتك القادمة إلى القاهرة — عدد الركاب، الحقائب، الوصول جواً أو براً، وبرنامج الزيارة — وسيقوم مستشار EIGHTY EIGHT ببناء الخطة وترشيح السيارة وحجز كمفورت المطار معك خطوة بخطوة.'] = {
    en: 'Discuss your upcoming Cairo trip — travelers, luggage, air or overland arrival, and itinerary — and our <span class="en">EIGHTY EIGHT</span> concierge will plan your car and Airport Comfort step by step.',
  };

  Object.assign(DICT.en, {
    'اكتب سؤالك عن رحلتك إلى القاهرة…': 'Ask about your Cairo trip…',
    'الوصول إلى القاهرة جواً وبراً': 'Travel to Cairo by air or overland',
    'استعرض رحلات الطيران المباشرة والترانزيت والمسارات البرية إلى القاهرة.': 'Explore direct flights, connections and overland routes to Cairo.'
  });
  const regionalDefaults = {
    SA: ['ar','SAR'], AE: ['ar','AED'], EG: ['ar','EGP'], KW: ['ar','KWD'],
    QA: ['ar','QAR'], BH: ['ar','BHD'], OM: ['ar','OMR'], JO: ['ar','JOD'], IQ: ['ar'], LB: ['ar'], LY: ['ar'],
    MA: ['ar'], DZ: ['ar'], TN: ['ar'], SD: ['ar'], PS: ['ar'], YE: ['ar'], SY: ['ar'],
    GB: ['en','GBP'], US: ['en','USD'], AU: ['en','AUD'], CA: ['en','CAD'],
    FR: ['en','EUR'], BE: ['en','EUR'], CH: ['en'], DE: ['en','EUR'], AT: ['en','EUR'],
    ES: ['en','EUR'], IT: ['en','EUR'], PT: ['en','EUR'], NL: ['en','EUR'],
    IE: ['en','EUR'], PL: ['en','PLN'], RU: ['en','RUB'], BY: ['en'], KZ: ['en'],
    TR: ['en','TRY'], CN: ['en','CNY'], SG: ['en'], HK: ['en'], TW: ['en'],
    IN: ['en','INR'], PK: ['en','PKR'], ID: ['en','IDR'], JP: ['en','JPY'], KR: ['en','KRW'], BR: ['en','BRL'],
    MX: ['en','MXN'], AR: ['en'], CO: ['en'], CL: ['en'], PE: ['en']
  };

  function manuallySelected(key) {
    try { return Boolean(localStorage.getItem(key)); }
    catch { return false; }
  }

  async function detectLocation() {
    try {
      const cached = JSON.parse(sessionStorage.getItem('ee_geo_defaults'));
      if (cached?.countryCode) return cached;
    } catch {}
    const query = new URLSearchParams();
    try {
      const publicAddress = await fetch('https://api.ipify.org/?format=json', { signal: AbortSignal.timeout(3500) });
      if (publicAddress.ok) {
        const { ip } = await publicAddress.json();
        if (typeof ip === 'string') query.set('ip', ip);
      }
    } catch {}
    try {
      const response = await fetch('/api/geo?' + query, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return null;
      const { detected, countryCode, currencyCode, city, lat, lng } = await response.json();
      if (!detected || !/^[A-Z]{2}$/.test(countryCode)) return null;
      const region = {
        countryCode,
        currencyCode,
        city: typeof city === 'string' ? city : '',
        lat: Number.isFinite(Number(lat)) ? Number(lat) : null,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : null
      };
      try { sessionStorage.setItem('ee_geo_defaults', JSON.stringify(region)); } catch {}
      return region;
    } catch { return null; }
  }

  const extraCurrencyCodes = ['QAR','BHD','OMR','JOD','CAD','AUD','PLN','RUB','TRY','CNY','INR','PKR','IDR','JPY','KRW','BRL','MXN'];

  async function ensureCurrency(code) {
    if (Object.hasOwn(CURRENCIES, code)) return true;
    if (!extraCurrencyCodes.includes(code)) return false;
    let rates;
    try { rates = JSON.parse(sessionStorage.getItem('ee_local_rates')); } catch {}
    if (!rates?.expires || rates.expires < Date.now()) {
      try {
        const response = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(3500) });
        if (!response.ok) return false;
        const data = await response.json();
        if (data.result !== 'success') return false;
        rates = { expires: data.time_next_update_unix * 1000, values: data.rates };
        try { sessionStorage.setItem('ee_local_rates', JSON.stringify(rates)); } catch {}
      } catch { return false; }
    }
    for (const key of extraCurrencyCodes) {
      const rate = rates.values?.[key];
      if (!Number.isFinite(rate) || rate <= 0) continue;
      CURRENCIES[key] = { code: key, label: key, symbol: key + ' ', rate, decimals: ['BHD','OMR','JOD'].includes(key) ? 2 : 0 };
    }
    return Object.hasOwn(CURRENCIES, code);
  }

  async function applyDetectedDefaults() {
    const region = await detectLocation();
    const browserLanguages = (navigator.languages || [navigator.language]).map(tag => tag?.split('-')[0]);
    const [countryLanguage, countryCurrency] = regionalDefaults[region?.countryCode] || [];
    const code = countryLanguage || browserLanguages.find(lang => Object.hasOwn(LANGS, lang)) || 'en';
    let saved;
    try { saved = localStorage.getItem(STORAGE_CURRENCY); } catch {}
    const currency = saved || [region?.currencyCode, countryCurrency].find(key => Object.hasOwn(CURRENCIES, key) || extraCurrencyCodes.includes(key));
    if (!manuallySelected(STORAGE_LANG) && code && code !== currentLang) setLang(code, false);
    if (currency && await ensureCurrency(currency)) {
      let selection;
      try { selection = localStorage.getItem(STORAGE_CURRENCY); } catch {}
      if ((!selection || selection === currency) && currency !== currentCurrency) setCurrency(currency, false);
    }
    return region;
  }

  Object.assign(DICT.en, {
    "الكل": "All",
    "حسابي": "My Account",
    "المسار السريع": "Fast Track",
    "سياسة الاسترجاع": "Refund Policy",
    "تفاصيل الرحلة والإقامة": "Trip & Stay Details",
    "عدد الأشخاص": "Passengers",
    "عدد الشنط": "Luggage",
    "عنوان موقع السكن": "Accommodation Address",
    "تذكرة الطيران / رقم الرحلة": "Flight Ticket / Number",
    "عدد الأشخاص / الشنط": "Passengers / Luggage",
    "عنوان السكن": "Accommodation",
    "تذكرة الطيران": "Flight Ticket",
    "فخامة VIP": "VIP Luxury",
    "فان عائلي VIP": "VIP Family Van",
    "دفع رباعي SUV": "SUV",
    "سيدان عملية": "Sedan",
    "بالسائق": "With driver",
    "مقارنة": "Compare",
    "بالمقارنة": "Selected",
    "المطار": "Airport",
    "المقر الرئيسي": "Headquarters",
    "وسط القاهرة": "Central Cairo",
    "شرق القاهرة": "East Cairo",
    "غرب القاهرة": "West Cairo",
    "جنوب القاهرة": "South Cairo",
    "الجيزة": "Giza",
    "معالم سياحية": "Attractions",
    "تسوق وترفيه": "Shopping & entertainment",
    "جولة سياحية (3 معالم)": "Sightseeing tour",
    "تقدير تقريبي": "Approximate estimate",
    "خط السير": "Route",
    "تعذر تحميل بيانات المواقع.": "Could not load map locations.",
    "تُحدد لاحقاً / غير مطلوب": "Not specified / not required",
    "تُحدد لاحقاً": "To be decided",
    "تُحدد عند التواصل": "To be confirmed with the team",
    "م. محمد حسن": "Mohamed Hassan",
    "م. مصطفى ربيع": "Mostafa Rabie",
    "مستشار EIGHTY EIGHT الذكي — متاح 24/7": "EIGHTY EIGHT travel advisor · Available 24/7",
    "محور العروبة — صلاح سالم (وسط البلد والزمالك والعجوزة)": "Orouba Corridor and Salah Salem Road via Downtown, Zamalek and Agouza",
    "المسار الرئيسي المباشر من وسط القاهرة عبر نفق العروبة وصلاح سالم، مثالي للوصول السريع لفنادق النيل ومقر العجوزة.": "A direct route from central Cairo through Orouba Tunnel and Salah Salem Road, convenient for Nile hotels and Agouza.",
    "طريق السويس — محور المشير طنطاوي (القاهرة الجديدة)": "Suez Road and El Moshir Tantawy Corridor via New Cairo",
    "أسرع طريق مفتوح يربط التجمع الخامس وشرق القاهرة بمدخل المطار الجديد بدون إشارات مرورية.": "A signal-free route connecting the Fifth Settlement and East Cairo to the new airport entrance.",
    "الطريق الدائري — محور روض الفرج / 26 يوليو (غرب القاهرة)": "Ring Road and Rod El Farag / 26th of July corridors via West Cairo",
    "الطريق السريع المخصص لرحلات غرب القاهرة ومنطقة الأهرامات مباشرة إلى بوابات المطار.": "An express route from West Cairo and the Pyramids district to the airport.",
    "طريق الأوتوستراد — محور الشهيد (جنوب القاهرة)": "Autostrad and El Shaheed Corridor via South Cairo",
    "مسار مباشر يربط جنوب القاهرة وكورنيش المعادي بالمطار عبر محور الشهيد.": "A direct route connecting South Cairo and Maadi Corniche to the airport via El Shaheed Corridor.",
    "الزمالك / وسط البلد / العجوزة / المهندسين": "Zamalek / Downtown / Agouza / Mohandessin",
    "التجمع الخامس / مدينتي / الرحاب / العاصمة الإدارية": "Fifth Settlement / Madinaty / Al Rehab / New Administrative Capital",
    "الشيخ زايد / 6 أكتوبر / الأهرامات والمتحف الكبير": "Sheikh Zayed / 6th of October / Pyramids and GEM",
    "المعادي / الفسطاط / متحف الحضارة": "Maadi / Fustat / National Museum of Egyptian Civilization",
    "مرسيدس S500": "Mercedes-Benz S500",
    "الأكثر طلباً لـ VIP": "VIP favorite",
    "قمة الفخامة الألمانية لرجال الأعمال والوفود الرسمية والمناسبات الخاصة.": "Flagship German luxury for executives, official delegations and special events.",
    "مرسيدس G-Class": "Mercedes-Benz G-Class",
    "أيقونة الفخامة": "Luxury icon",
    "حضور استثنائي وأداء قوي يناسب المناسبات الكبرى والتنقلات الفاخرة.": "Distinctive styling and strong performance for events and premium transfers.",
    "رينج روفر": "Range Rover",
    "فخامة ملكية": "First-class comfort",
    "راحة فائقة ومقصورة رحبة للرحلات الخاصة والتنقل داخل القاهرة وخارجها.": "Spacious cabin for private journeys in and around Cairo.",
    "تويوتا لاندكروزر": "Toyota Land Cruiser",
    "VIP عائلي": "Family VIP",
    "قوة واعتمادية مع رحابة ممتازة للوفود والعائلات الكبيرة.": "Capable and spacious for large families and delegations.",
    "مرسيدس E200 2020": "Mercedes-Benz E200 2020",
    "مرسيدس E200": "Mercedes-Benz E200",
    "موديل 2020": "2020 model",
    "موديل 2023 و 2020": "2023 and 2020 models",
    "أنيقة وعملية لاجتماعات العمل واستقبال المطار والمناسبات.": "Elegant and practical for meetings, airport transfers and events.",
    "مرسيدس فيانو": "Mercedes-Benz Viano",
    "فان VIP": "VIP van",
    "صالون عائلي فاخر بمقاعد مريحة ومساحة واسعة للشنط واستقبال المطار.": "Premium family van with comfortable seating and generous luggage space.",
    "هيونداي ستاريا": "Hyundai Staria",
    "تصميم مستقبلي": "Futuristic design",
    "فان عائلي حديث برؤية بانورامية وراحة عالية للعائلات.": "Modern family van with panoramic visibility and a comfortable cabin.",
    "كيا كرنفال": "Kia Carnival",
    "الأمثل للعائلات": "Family favorite",
    "توازن مثالي بين الفخامة والرحابة للرحلات العائلية اليومية.": "A blend of comfort and space for everyday family travel.",
    "إم جي G50": "MG G50",
    "عملي للعائلات": "Family value",
    "خيار اقتصادي ومريح للمجموعات الصغيرة والعائلات داخل القاهرة.": "Comfortable, economical transport for small groups and families.",
    "تويوتا فورشنر 2025": "Toyota Fortuner 2025",
    "تويوتا فورتشنر 2025": "Toyota Fortuner 2025",
    "ساوايست SO9 2025": "Soueast SO9 2025",
    "سيارة SUV فاخرة بـ 7 مقاعد وتقنيات حديثة للرحلات العائلية والتنقلات الراقية.": "Luxury 7-seat SUV with modern tech for family trips and executive transfers.",
    "ساوايست SO7 2027": "Soueast SO7 2027",
    "أحدث إصدار SUV بتصميم رياضي عصري ومقصورة واسعة مريحة للعائلات.": "Latest sporty SUV edition with a spacious, comfortable cabin for families.",
    "جيتور X70 2027": "Jetour X70 2027",
    "سيارة عائلية رحبة بـ 7 مقاعد ومزايا أمان وراحة متقدمة في القاهرة.": "Spacious 7-seat family SUV with advanced safety and comfort features in Cairo.",
    "موديل 2025": "2025 model",
    "موديل 2027": "2027 model",
    "أحدث موديل SUV بقوة وثبات عالٍ للرحلات داخل وخارج القاهرة.": "A capable SUV for trips in and outside Cairo.",
    "جيتور T2": "Jetour T2",
    "الأحدث": "Latest model",
    "تصميم عصري جريء وتجهيزات ذكية لرحلات مميزة.": "Bold styling and smart features for longer trips.",
    "جيتور T1": "Jetour T1",
    "موديل حديث": "Recent model",
    "سيارة SUV أنيقة ومريحة للمشاوير اليومية والسفريات.": "Comfortable SUV for daily transfers and longer journeys.",
    "شيري تيجو 8 برو ماكس": "Chery Tiggo 8 Pro Max",
    "7 ركاب": "7 passengers",
    "مواصفات فاخرة ومقصورة هادئة بـ 7 مقاعد للعائلة.": "Premium features and a quiet seven-seat cabin.",
    "شيري تيجو 8 برو": "Chery Tiggo 8 Pro",
    "أداء متوازن وتجهيزات مريحة للتنقل اليومي في القاهرة.": "Balanced performance and comfortable equipment for daily travel.",
    "شيري تيجو 8": "Chery Tiggo 8",
    "عائلية": "Family SUV",
    "خيار عملي ومريح بمساحة عائلية ممتازة.": "Practical SUV with ample room for the family.",
    "إيجل 580": "Eagle 580",
    "اقتصادية 7 ركاب": "Budget seven-seater",
    "سيارة 7 ركاب عملية ومناسبة للمشاوير العائلية.": "Practical seven-seat vehicle for family trips.",
    "هيونداي إلنترا CN7": "Hyundai Elantra CN7",
    "سيدان حديثة": "Modern sedan",
    "تصميم عصري وأنيق للمشاوير السريعة وتوصيل المطار.": "Stylish sedan for city trips and airport transfers.",
    "هيونداي إلنترا HD": "Hyundai Elantra HD",
    "عملية واقتصادية": "Practical and economical",
    "سيدان موثوقة ومريحة للتنقل اليومي داخل القاهرة.": "Reliable, comfortable sedan for everyday travel in Cairo.",
    "مطار القاهرة الدولي — صالة 3": "Cairo International Airport — Terminal 3",
    "مطار القاهرة الدولي — صالة 2": "Cairo International Airport — Terminal 2",
    "مطار القاهرة الدولي — صالة 1": "Cairo International Airport — Terminal 1",
    "مقر EIGHTY EIGHT — العجوزة": "EIGHTY EIGHT Headquarters — Agouza",
    "الزمالك وفنادق النيل": "Zamalek and Nile hotels",
    "المهندسين والدقي": "Mohandessin and Dokki",
    "وسط البلد وميدان التحرير": "Downtown Cairo and Tahrir Square",
    "مصر الجديدة ومدينة نصر": "Heliopolis and Nasr City",
    "التجمع الخامس — القاهرة الجديدة": "Fifth Settlement — New Cairo",
    "مدينتي والرحاب": "Madinaty and Al Rehab",
    "العاصمة الإدارية الجديدة": "New Administrative Capital",
    "الشيخ زايد و 6 أكتوبر": "Sheikh Zayed and 6th of October City",
    "المعادي وكورنيش المعادي": "Maadi and Maadi Corniche",
    "أهرامات الجيزة وأبو الهول": "Giza Pyramids and the Great Sphinx",
    "المتحف المصري الكبير (GEM)": "Grand Egyptian Museum (GEM)",
    "المتحف المصري بالتحرير": "Egyptian Museum, Tahrir",
    "المتحف القومي للحضارة المصرية": "National Museum of Egyptian Civilization",
    "قلعة صلاح الدين الأيوبي": "Citadel of Saladin",
    "خان الخليلي وشارع المعز": "Khan El Khalili and Al-Muizz Street",
    "برج القاهرة — الجزيرة": "Cairo Tower — Gezira",
    "ممشى أهل مصر — كورنيش النيل": "Ahl Misr Walkway — Nile Corniche",
    "منطقة آثار سقارة والهرم المدرج": "Saqqara and the Step Pyramid",
    "كايرو فيستيفال سيتي (CFC)": "Cairo Festival City (CFC)",
    "مول مصر ومدينة الإنتاج": "Mall of Egypt and Media Production City",
    "المطار (صالة 3) إلى الزمالك": "Terminal 3 to Zamalek",
    "المطار (صالة 2) إلى التجمع الخامس": "Terminal 2 to New Cairo",
    "الزمالك إلى المتحف الكبير والأهرامات": "Zamalek to GEM and the Pyramids",
    "وسط البلد إلى القلعة وخان الخليلي": "Downtown to the Citadel and Khan El Khalili",
    "المطار (صالة 3) إلى الشيخ زايد": "Terminal 3 to Sheikh Zayed"
  });

  Object.assign(DICT.en, {
    "تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول": "The departure date must be on or after the arrival date.",
    "تم نسخ تفاصيل الحجز بنجاح": "Booking details copied.",
    "تعذر النسخ التلقائي": "Could not copy automatically.",
    "تمت إضافة المحطة إلى المسار": "Stop added to the route.",
    "هذه المحطة مضافة بالفعل في نهاية المسار": "This stop is already last on the route.",
    "أضف 3 محطات على الأقل لاستخدام الترتيب الذكي": "Add at least three stops to optimize the route.",
    "تم ترتيب المحطات لأقصر مسار ذكي": "Stops reordered to shorten the route.",
    "اختر رحلتين على الأقل للموازنة": "Select two flights to compare.",
    "الترشيح الأفضل لك:": "Suggested vehicles:",
    "لا توجد مطابقة تامة — جرّب اختيار فئة مختلفة.": "No exact match. Try a different category.",
    "تعذر تحميل قائمة السيارات حالياً.": "Could not load the fleet.",
    "ابحث عن معلم أو منطقة...": "Search for a landmark or district…",
    "اختر سيارة...": "Choose a car…",
    "ابحث عن سيارة من الأسطول...": "Search the fleet…",
    "تحريك لأعلى": "Move up",
    "تحريك لأسفل": "Move down",
    "حذف": "Remove",
    "اختر التاريخ": "Choose date",
    "مسح": "Clear"
  });

  Object.assign(DICT.en, {
    "طلبات الحجز — EIGHTY EIGHT": "Booking requests — EIGHTY EIGHT",
    "طلبات الحجز": "Booking requests",
    "رمز دخول الفريق": "Staff access token",
    "عرض الطلبات": "View requests",
    "تعذر تنفيذ العملية. تحقق من رمز الدخول أو أعد المحاولة.": "Could not complete the operation. Check the access token or try again.",
    "لا توجد طلبات بعد.": "No booking requests yet.",
    "مؤكد": "Confirmed",
    "بانتظار المراجعة": "Awaiting review",
    "تأكيد الطلب": "Confirm request",
    "جارٍ تحميل الطلبات…": "Loading booking requests…"
  });

  const ENGLISH = { ...window.EERouteEnglish, ...window.EEPageTranslations?.en, ...DICT.en };

  function norm(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function t(keyOrArText, lang = currentLang) {
    const clean = norm(keyOrArText);
    if (!clean || lang === 'ar') return keyOrArText;
    return ENGLISH[clean] || keyOrArText;
  }

  function getLang() {
    return currentLang;
  }

  function getCurrency() {
    return currentCurrency;
  }

  function getCurrencyMeta(code = currentCurrency) {
    return CURRENCIES[code] || CURRENCIES.USD;
  }

  function formatMoney(usdAmount, code = currentCurrency) {
    const meta = getCurrencyMeta(code);
    const val = Number(usdAmount || 0) * meta.rate;
    const formatted = meta.decimals > 0
      ? Number(val.toFixed(meta.decimals)).toString()
      : String(Math.round(val));
    return `${meta.symbol}${formatted}`;
  }

  function translateDOM(root = document.body, lang = currentLang) {
    if (!root) return;
    const map = ENGLISH;

    // Title
    if (!attrOriginals.has(document.documentElement)) {
      attrOriginals.set(document.documentElement, { title: document.title });
    }
    const origDocTitle = attrOriginals.get(document.documentElement).title;
    document.title = lang === 'ar' ? origDocTitle : (map[norm(origDocTitle)] || origDocTitle);

    // Mixed HTML blocks with brand <span>
    root.querySelectorAll('.luxury-quote-banner, .sec-title, .page-hero-band p, .advisor-messages .msg-bubble').forEach((el) => {
      if (!htmlBlockOriginals.has(el)) {
        const keyCheck = norm(el.textContent);
        if (MIXED_HTML[keyCheck]) {
          htmlBlockOriginals.set(el, { key: keyCheck, html: el.innerHTML });
        }
      }
      const saved = htmlBlockOriginals.get(el);
      if (saved) {
        el.innerHTML = lang === 'ar' ? saved.html : (MIXED_HTML[saved.key]?.[lang] || saved.html);
      }
    });

    root.querySelectorAll('[aria-label], [alt]').forEach(element => {
      if (element.closest('[data-no-i18n], #advisorMessages')) return;
      for (const attribute of ['aria-label', 'alt']) {
        if (!element.hasAttribute(attribute)) continue;
        let record = attrOriginals.get(element);
        if (!record) attrOriginals.set(element, record = {});
        record[attribute] ??= element.getAttribute(attribute);
        const original = record[attribute];
        element.setAttribute(attribute, lang === 'ar' ? original : (map[norm(original)] || original));
      }
    });

    // Placeholders
    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      let rec = attrOriginals.get(el);
      if (!rec) {
        rec = { placeholder: el.getAttribute('placeholder') || '' };
        attrOriginals.set(el, rec);
      }
      rec.placeholder ??= el.getAttribute('placeholder') || '';
      const orig = rec.placeholder;
      if (orig) {
        el.setAttribute('placeholder', lang === 'ar' ? orig : (map[norm(orig)] || orig));
      }
    });

    // Walk Text nodes cleanly
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA') {
          return NodeFilter.FILTER_REJECT;
        }
        if (p.closest('[data-no-i18n], #advisorMessages, .ee-date-cal')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    for (const node of nodes) {
      if (!textNodeOriginals.has(node)) {
        textNodeOriginals.set(node, node.nodeValue);
      }
      const origRaw = textNodeOriginals.get(node);
      const trimmed = norm(origRaw);
      if (!trimmed) continue;

      if (lang === 'ar') {
        node.nodeValue = origRaw;
      } else {
        const translated = map[trimmed];
        if (translated) {
          const leadSpace = /^\s/.test(origRaw) ? ' ' : '';
          const trailSpace = /\s$/.test(origRaw) ? ' ' : '';
          node.nodeValue = `${leadSpace}${translated}${trailSpace}`;
        } else {
          node.nodeValue = origRaw;
        }
      }
    }
  }

  function applyPageLanguage(lang = currentLang) {
    const meta = LANGS[lang] || LANGS.ar;
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    translateDOM(document.body, meta.code);
  }

  function applyPageCurrency(code = currentCurrency) {
    document.querySelectorAll('[data-usd]').forEach((el) => {
      const usd = Number(el.dataset.usd);
      if (!Number.isNaN(usd)) {
        el.textContent = formatMoney(usd, code);
      }
    });
  }

  function setLang(lang, persist = true) {
    if (!Object.hasOwn(LANGS, lang)) return;
    currentLang = lang;
    if (persist) { try { localStorage.setItem(STORAGE_LANG, lang); } catch {} }
    applyPageLanguage(lang);
    document.dispatchEvent(new CustomEvent('ee:lang-change', { detail: { lang, dir: LANGS[lang].dir } }));
  }

  function setCurrency(code, persist = true) {
    if (!CURRENCIES[code]) return;
    currentCurrency = code;
    if (persist) { try { localStorage.setItem(STORAGE_CURRENCY, code); } catch {} }
    applyPageCurrency(code);
    document.dispatchEvent(new CustomEvent('ee:currency-change', { detail: { currency: code, meta: CURRENCIES[code] } }));
  }

  window.EEI18N = {
    CURRENCIES,
    LANGS,
    getLang,
    setLang,
    getCurrency,
    setCurrency,
    getCurrencyMeta,
    formatMoney,
    t,
    ensureCurrency,
    applyPageLanguage,
    applyPageCurrency,
    locationDefaults: applyDetectedDefaults()
  };

  function boot() {
    applyPageLanguage(currentLang);
    applyPageCurrency(currentCurrency);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
