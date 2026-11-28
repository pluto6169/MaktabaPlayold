/* ============================================================
   MaktabaPlay — بنك المصطلحات المكتبية الموحّد
   المصدر الأساسي للمصطلحات والتعريفات:
   ODLIS — Online Dictionary for Library and Information Science
   (Joan M. Reitz)  https://products.abc-clio.com/ODLIS/odlis_A.aspx
   وتُستكمل المصادر المعيارية عند الحاجة:
   - MARC 21 Bibliographic (Library of Congress) https://www.loc.gov/marc/
   - RDA Toolkit https://www.rdatoolkit.org/
   - DDC 23 (OCLC) https://www.oclc.org/en/dewey.html
   - LCSH (Library of Congress) https://www.loc.gov/aba/publications/FreeLCSH/freeLCSH.html
   الجمهور المستهدف: طلاب المكتبات والمعلومات والمكتبيون بمختلف أنواع المكتبات.
   ============================================================ */
(function () {
  const ODLIS = 'ODLIS — Online Dictionary for Library and Information Science';
  const ODLIS_URL = 'https://products.abc-clio.com/ODLIS/odlis_A.aspx';

  // الحقول العلمية المستخدمة في كل الألعاب
  const FIELDS = {
    cataloging: 'الفهرسة والوصف الببليوغرافي',
    classification: 'التصنيف وترتيب الرفوف',
    indexing: 'التكشيف والاستخلاص',
    reference: 'الخدمات المرجعية وخدمة المستفيدين',
    management: 'إدارة المكتبات',
    sources: 'مصادر المعلومات ومجموعاتها',
    preservation: 'الحفظ والصون والرقمنة'
  };

  // level: 1 مبتدئ / 2 متوسط / 3 متقدم
  const TERMS = [
    /* ───────── الفهرسة والوصف الببليوغرافي ───────── */
    {
      id: 'cataloging', ar: 'الفهرسة', en: 'Cataloging', field: 'cataloging', level: 1,
      def: 'عملية إعداد التسجيلات الببليوغرافية للمواد المكتبية وترتيبها في فهرس، وتشمل الفهرسة الوصفية (البيانات المادية والببليوغرافية) والفهرسة الموضوعية (التحليل الموضوعي وإسناد رؤوس الموضوعات).',
      ex: 'توصيف كتاب بعنوانه ومؤلفه وناشره وسنته ثم إسناد رقم تصنيف ورؤوس موضوعات له.',
      src: ODLIS
    },
    {
      id: 'bibliographic-record', ar: 'التسجيلة الببليوغرافية', en: 'Bibliographic Record', field: 'cataloging', level: 1,
      def: 'تمثيل منظم لعنصر معلوماتي في الفهرس، يتضمن بيانات الوصف (العنوان، المسؤولية، النشر، الوصف المادي) ونقاط الإتاحة ورقم التصنيف ورؤوس الموضوعات.',
      ex: 'تسجيلة MARC21 لكتاب تحتوي على الحقول 245 و264 و300 و650 و082 معًا.',
      src: ODLIS
    },
    {
      id: 'marc21', ar: 'مارك 21', en: 'MARC 21', field: 'cataloging', level: 1,
      def: 'معيار دولي لتمثيل البيانات الببليوغرافية في صيغة مقروءة آليًا، يعتمد على وسمات (Tags) ثلاثية الأرقام ومؤشرات (Indicators) وحقول فرعية (Subfields)، وتُصدره مكتبة الكونجرس.',
      ex: 'الحقل 245 $a العنوان الرئيسي / $c بيان المسؤولية.',
      src: 'MARC 21 Bibliographic — Library of Congress'
    },
    {
      id: 'field-tag', ar: 'الوسمة (رقم الحقل)', en: 'Field Tag', field: 'cataloging', level: 1,
      def: 'الرمز المكوّن من ثلاثة أرقام الذي يحدد وظيفة الحقل في تسجيلة مارك، مثل 100 للمؤلف الرئيسي و245 للعنوان و650 للموضوع.',
      ex: 'الحقل 264 مخصص لبيانات النشر والتوزيع والطباعة.',
      src: 'MARC 21 Bibliographic'
    },
    {
      id: 'indicator', ar: 'المؤشرات', en: 'Indicators', field: 'cataloging', level: 2,
      def: 'خانتان بعد رقم الحقل تحددان طريقة تفسير البيانات، وتُرمز الخانة الفارغة بالعلامة #. معاني المؤشرات تختلف من حقل لآخر.',
      ex: 'في الحقل 245 المؤشر الأول 1 يعني وجود مدخل إضافي، والثاني 4 يعني تجاهل أربعة أحرف في الترتيب.',
      src: 'MARC 21 Bibliographic'
    },
    {
      id: 'subfield', ar: 'الحقل الفرعي', en: 'Subfield', field: 'cataloging', level: 2,
      def: 'جزء من الحقل يبدأ برمز دولار وحرف أو رقم ($a، $b، $c) ويحمل نوعًا محددًا من البيانات داخل الحقل.',
      ex: 'في 300: $a عدد الصفحات، $b التفاصيل الأخرى، $c الأبعاد.',
      src: 'MARC 21 Bibliographic'
    },
    {
      id: 'leader', ar: 'رأس التسجيلة', en: 'Leader', field: 'cataloging', level: 3,
      def: 'الحقل الأول في تسجيلة مارك ويتكوّن من 24 خانة تحمل بيانات إدارة التسجيلة: طول التسجيلة، حالة التسجيلة، نوع السجل، المستوى الببليوغرافي، وشكل الوصف.',
      ex: 'الخانة 06 = a تعني مادة لغوية، والخانة 07 = m تعني مستوى monograph.',
      src: 'MARC 21 Bibliographic'
    },
    {
      id: 'fixed-field-008', ar: 'الحقل الثابت 008', en: 'Fixed-Length Data Elements (008)', field: 'cataloging', level: 3,
      def: 'حقل ثابت الطول (40 خانة) يحمل عناصر بيانات مرمّزة: تاريخ الإدخال، نوع التاريخ، سنتَي النشر، مكان النشر، اللغة، وطبيعة المحتوى.',
      ex: 'الخانات 07–10 تحمل سنة النشر الأولى، ويجب أن تتفق مع $c في 264.',
      src: 'MARC 21 Bibliographic'
    },
    {
      id: 'authority-control', ar: 'الضبط الاستنادي', en: 'Authority Control', field: 'cataloging', level: 3,
      def: 'عملية توحيد صيغة الأسماء والموضوعات والعناوين في الفهرس بربطها بسجلات استنادية، لضمان اتساق نقاط الإتاحة وتمييز المتشابهات.',
      ex: 'تثبيت صيغة واحدة لاسم مؤلف له عدة صيغ إملائية، مع الإحالات من الصيغ الأخرى.',
      src: ODLIS
    },
    {
      id: 'rda', ar: 'قواعد RDA', en: 'Resource Description and Access', field: 'cataloging', level: 3,
      def: 'معيار وصف وإتاحة المصادر الذي خلف AACR2، ويقوم على نموذج FRBR/FRAD ويركز على المستفيد ومهامه، ويُرصد في مارك عبر الحقل 040 $e rda.',
      ex: 'تسجيلة RDA تُظهر 040 $e rda وغالبًا 336/337/338 بدلًا من الترميز المختصر في 245 $h.',
      src: 'RDA Toolkit'
    },
    {
      id: 'isbd', ar: 'ISBD', en: 'International Standard Bibliographic Description', field: 'cataloging', level: 3,
      def: 'مجموعة قواعد دولية للوصف الببليوغرافي الموحّد تحدد ترتيب عناصر الوصف وعلامات الترقيم الفاصلة بينها.',
      ex: 'العنوان الرئيسي : بيان آخر للعنوان / بيان المسؤولية. — بيان الطبعة. — مكان النشر : الناشر، السنة.',
      src: ODLIS
    },
    {
      id: 'opac', ar: 'فهرس الاتصال المباشر للجمهور', en: 'OPAC', field: 'cataloging', level: 2,
      def: 'الفهرس الآلي الذي يتيح للمستفيد البحث في مقتنيات المكتبة عبر واجهة إلكترونية، ويحل محل الفهرس البطاقي.',
      ex: 'بحث المستفيد بالمؤلف أو العنوان أو الموضوع من داخل المكتبة أو خارجها.',
      src: ODLIS
    },
    {
      id: 'copy-cataloging', ar: 'الفهرسة المنقولة', en: 'Copy Cataloging', field: 'cataloging', level: 2,
      def: 'استخدام تسجيلة ببليوغرافية جاهزة أعدّتها مكتبة أخرى أو مركز فهرسة، بعد التحقق من مطابقتها للنسخة المقتناة وتعديلها عند الحاجة.',
      ex: 'تنزيل تسجيلة من OCLC أو مركز الفهرسة العربية وإضافة رقم الطلب المحلي.',
      src: ODLIS
    },
    {
      id: 'access-point', ar: 'نقطة الإتاحة', en: 'Access Point', field: 'cataloging', level: 2,
      def: 'اسم أو عنوان أو مصطلح موضوعي يُنظَّم تحته مدخل في الفهرس ليتيح الوصول إلى التسجيلة.',
      ex: 'المؤلف في الحقل 100 والعنوان في 245 والموضوع في 650.',
      src: ODLIS
    },

    /* ───────── التصنيف ───────── */
    {
      id: 'classification', ar: 'التصنيف', en: 'Classification', field: 'classification', level: 1,
      def: 'ترتيب أوعية المعلومات في مجموعات وفق موضوعاتها باستخدام نظام تصنيف، لإتاحة التجاور الموضوعي والاسترجاع على الرف.',
      ex: 'وضع كتب الفيزياء جميعها في نطاق 530 بدلًا من ترتيبها أبجديًا بالعنوان.',
      src: ODLIS
    },
    {
      id: 'ddc', ar: 'تصنيف ديوي العشري', en: 'Dewey Decimal Classification (DDC)', field: 'classification', level: 1,
      def: 'نظام تصنيف أقرب إلى الشامل ابتكره ميلفيل ديوي سنة 1876، يقسم المعرفة إلى عشر فئات رئيسية (000–900) وينقسم كل منها عشريًا إلى أقسام وتفريعات.',
      ex: '020 علم المكتبات والمعلومات، و025.431 تصنيف ديوي نفسه.',
      src: 'DDC 23 — OCLC'
    },
    {
      id: 'lcc', ar: 'تصنيف مكتبة الكونجرس', en: 'Library of Congress Classification (LCC)', field: 'classification', level: 2,
      def: 'نظام تصنيف يستخدم حروفًا لاتينية وأرقامًا (مثل Z لعلوم المكتبات)، طُوّر لمكتبة الكونجرس ويشيع في المكتبات الجامعية والبحثية.',
      ex: 'Z 665 هو نطاق علوم المكتبات والمعلومات في LCC.',
      src: 'Library of Congress'
    },
    {
      id: 'udc', ar: 'التصنيف العشري العالمي', en: 'Universal Decimal Classification (UDC)', field: 'classification', level: 3,
      def: 'نظام مشتق من ديوي، يتيح التركيب بين الأرقام برموز (مثل النقطتين للعلاقة وعلامة الجمع للجمع) لوصف موضوعات مركبة.',
      ex: 'رقم يدمج موضوعين مثل 37:004 للتربية وتقنية المعلومات.',
      src: ODLIS
    },
    {
      id: 'call-number', ar: 'رقم الاستدعاء', en: 'Call Number', field: 'classification', level: 2,
      def: 'الرمز الكامل المطبوع على الكتاب والذي يحدد موضعه على الرف، ويتكوّن عادةً من رقم التصنيف ثم رقم المؤلف (Cutter) ثم سنة النشر.',
      ex: '823.912 T649 1937 — رقم تصنيف + رقم كاتر + سنة.',
      src: ODLIS
    },
    {
      id: 'class-number', ar: 'رقم التصنيف', en: 'Class Number', field: 'classification', level: 2,
      def: 'الجزء من رقم الاستدعاء الذي يمثل موضوع المادة في نظام التصنيف، دون رقم المؤلف أو السنة.',
      ex: 'في 025.431 Dewey، الجزء 025.431 هو رقم التصنيف.',
      src: ODLIS
    },
    {
      id: 'cutter-number', ar: 'رقم كاتر', en: 'Cutter Number', field: 'classification', level: 3,
      def: 'رمز مؤلف من حرف أول للمؤلف متبوعًا بأرقام من جدول كاتر، يُستخدم لترتيب الكتب التي تتشابه أرقام تصنيفها داخل الرف.',
      ex: 'Tolkien ← T649، فيصبح رقم الاستدعاء 823.912 T649.',
      src: ODLIS
    },
    {
      id: 'shelf-list', ar: 'قائمة الرف', en: 'Shelf List', field: 'classification', level: 3,
      def: 'فهرس داخلي مرتب بترتيب الكتب على الرفوف نفسها (برقم الاستدعاء)، يُستخدم في الجرد والاستبعاد ومراجعة المجموعة.',
      ex: 'مقارنة قائمة الرف بالمقتنيات الفعلية لاكتشاف المفقود.',
      src: ODLIS
    },
    {
      id: 'notation', ar: 'الترميز', en: 'Notation', field: 'classification', level: 3,
      def: 'مجموعة الرموز المستخدمة في نظام التصنيف للتعبير عن الموضوعات، ويُفضّل أن تكون بسيطة وقابلة للتوسع والترتيب.',
      ex: 'اعتماد ديوي على الأرقام العربية العشرية بوصفها ترميزًا.',
      src: ODLIS
    },

    /* ───────── التكشيف والاستخلاص ───────── */
    {
      id: 'indexing', ar: 'التكشيف', en: 'Indexing', field: 'indexing', level: 1,
      def: 'تحليل محتوى الوثيقة واستخراج المصطلحات الدالة عليه وتمثيلها في مداخل منظمة تتيح استرجاعها لاحقًا.',
      ex: 'إسناد مصطلحات «تصنيف ديوي» و«مكتبات» لمقال ثم إدراجه في كشاف الموضوعات.',
      src: ODLIS
    },
    {
      id: 'descriptor', ar: 'الواصف (المصطلح الدال)', en: 'Descriptor', field: 'indexing', level: 2,
      def: 'مصطلح معتمد في لغة تكشيف مضبوطة يُستخدم لتمثيل مفهوم موضوعي في قاعدة بيانات أو كشاف.',
      ex: 'استخدام «Information literacy» بدلًا من كل الصيغ المرادفة في قاعدة بيانات.',
      src: ODLIS
    },
    {
      id: 'thesaurus', ar: 'المكنز (الثيسوروس)', en: 'Thesaurus', field: 'indexing', level: 2,
      def: 'أداة ضبط مصطلحات تعرض المفردات المعتمدة وعلاقاتها: التكافؤ (USE/UF)، والتراتب (BT/NT)، والترابط (RT).',
      ex: 'ERIC Thesaurus في مجال التربية، وUNESCO Thesaurus في العلوم الاجتماعية.',
      src: ODLIS
    },
    {
      id: 'bt-nt-rt', ar: 'علاقات المكنز', en: 'BT / NT / RT', field: 'indexing', level: 3,
      def: 'BT المصطلح الأوسع، NT المصطلح الأضيق، RT المصطلح المرتبط. تُستخدم لبناء هيكل هرمي وشبكي للمصطلحات.',
      ex: 'المكتبات BT: مؤسسات المعلومات، NT: المكتبات الجامعية، RT: خدمات المعلومات.',
      src: ODLIS
    },
    {
      id: 'use-uf', ar: 'USE / UF', en: 'Use / Used For', field: 'indexing', level: 3,
      def: 'USE يشير من المصطلح غير المعتمد إلى المصطلح المعتمد، وUF يسجل المصطلحات غير المعتمدة التي يُستخدم المعتمد بدلًا منها.',
      ex: '«الحاسوب USE Computers» و«Computers UF الحاسوب».',
      src: ODLIS
    },
    {
      id: 'abstract', ar: 'الاستخلاص (الملخص)', en: 'Abstract', field: 'indexing', level: 2,
      def: 'تمثيل موجز لمحتوى وثيقة، ويكون إعلاميًا يعرض النتائج والبيانات، أو إرشاديًا يصف المحتوى دون النتائج، أو نقديًا يتضمن تقييمًا.',
      ex: 'ملخص إعلامي لبحث يعرض العينة والنتائج والأرقام الأساسية.',
      src: ODLIS
    },
    {
      id: 'kwic', ar: 'كشاف الكلمات المفتاحية في السياق', en: 'KWIC Index', field: 'indexing', level: 3,
      def: 'كشاف آلي يُدرج كل كلمة دالة من العنوان في مدخل مستقل محاطة بسياقها، ويُستخدم في الكشوف السريعة للدوريات.',
      ex: 'عنوان «Digital preservation of manuscripts» ينتج ثلاثة مداخل KWIC.',
      src: ODLIS
    },

    /* ───────── الخدمات المرجعية ───────── */
    {
      id: 'reference-interview', ar: 'المقابلة المرجعية', en: 'Reference Interview', field: 'reference', level: 1,
      def: 'حوار بين المكتبي المرجعي والمستفيد لتحديد حاجته المعلوماتية الحقيقية وتحويلها إلى استعلام بحث قابل للتنفيذ.',
      ex: 'سؤال المستفيد عن «كتب عن الحرب» يُستوضح ليتبين أنه يريد مذكرات جنود لا تاريخًا عسكريًا.',
      src: ODLIS
    },
    {
      id: 'ready-reference', ar: 'المرجع السريع', en: 'Ready Reference', field: 'reference', level: 2,
      def: 'خدمة الإجابة عن أسئلة واقعية قصيرة (رقم، تاريخ، تعريف) من مصادر مرجعية سريعة كالمعاجم والموسوعات والأدلة.',
      ex: 'الإجابة عن عدد سكان دولة أو تاريخ صدور قانون من مصدر مرجعي.',
      src: ODLIS
    },
    {
      id: 'bibliography', ar: 'الببليوغرافيا', en: 'Bibliography', field: 'reference', level: 1,
      def: 'قائمة منظمة بمواد معلوماتية تُوصف وصفًا ببليوغرافيًا، وقد تكون شاملة أو وطنية أو موضوعية أو انتقائية.',
      ex: 'ببليوغرافيا موضوعية عن مصادر المعلومات في علوم المكتبات.',
      src: ODLIS
    },
    {
      id: 'pathfinder', ar: 'دليل المصادر الموضوعي', en: 'Pathfinder', field: 'reference', level: 3,
      def: 'دليل إرشادي موجز يقود المستفيد إلى أهم المصادر المطبوعة والإلكترونية في موضوع محدد مع خطوات البحث.',
      ex: 'دليل «مقدمة في علم المكتبات» يعرض المراجع والقاموس المتخصص وقواعد البيانات.',
      src: ODLIS
    },
    {
      id: 'sdi', ar: 'الإحاطة الجارية الانتقائية', en: 'Selective Dissemination of Information (SDI)', field: 'reference', level: 3,
      def: 'خدمة إحاطة جارية تُرسل للمستفيد إشعارات بما يُنشر حديثًا في مجال اهتمامه وفق ملف اهتمامات معدّ مسبقًا.',
      ex: 'إرسال تنبيه أسبوعي بعضو هيئة تدريس بما نُشر في تخصصه.',
      src: ODLIS
    },
    {
      id: 'ill', ar: 'الإعارة بين المكتبات', en: 'Interlibrary Loan (ILL)', field: 'reference', level: 2,
      def: 'خدمة تعاونية تُتيح لمكتبة استعارة مادة من مكتبة أخرى لصالح مستفيدها، أو إرسال نسخة منها.',
      ex: 'طلب رسالة جامعية غير متوفرة محليًا من المكتبة الوطنية.',
      src: ODLIS, sourceUrl: ODLIS_URL
    },
    {
      id: 'circulation', ar: 'الإعارة', en: 'Circulation', field: 'reference', level: 1,
      def: 'خدمة إتاحة أوعية المكتبة للمستفيدين مؤقتًا وفق سياسة الإعارة، وتشمل التسجيل والإرجاع والتجديد والحجز ومتابعة المتأخرات.',
      ex: 'إعارة كتاب لمدة أسبوعين وتجديده إلكترونيًا عبر حساب المستفيد في نظام المكتبة.',
      src: ODLIS, sourceUrl: ODLIS_URL
    },
    {
      id: 'accessibility-services', ar: 'خدمات الإتاحة لذوي الإعاقة', en: 'Accessibility Services', field: 'reference', level: 2,
      def: 'خدمات ومصادر وتجهيزات تضمن وصول ذوي الإعاقة البصرية أو السمعية أو الحركية إلى أوعية المعلومات والفضاء المكتبي بيسر واستقلالية.',
      ex: 'توفير كتب ناطقة وبرامج قراءة شاشة ومواد بطريقة برايل ومسارات ميسّرة.',
      src: 'ALA RUSA — Guidelines for Reference Services', sourceUrl: 'https://www.ala.org/rusa/resources/guidelines/guidelinesbehavioral'
    },
    {
      id: 'information-need', ar: 'الحاجة المعلوماتية', en: 'Information Need', field: 'reference', level: 3,
      def: 'فجوة بين ما يعرفه المستفيد وما يحتاج معرفته لحل مشكلة أو اتخاذ قرار، وقد يعجز عن صياغتها استعلامًا.',
      ex: 'باحث يحتاج بيانات إحصائية لكنه يسأل عن «كتب عن الاقتصاد».',
      src: ODLIS
    },

    /* ───────── إدارة المكتبات ───────── */
    {
      id: 'collection-development', ar: 'تنمية المجموعات', en: 'Collection Development', field: 'management', level: 2,
      def: 'عملية منظمة لبناء المجموعة تشمل تحليل احتياجات المستفيدين وسياسة الاقتناء والاختيار والتقييم والاستبعاد.',
      ex: 'إعداد سياسة اقتناء سنوية توازن بين المراجع والكتب والدوريات والمصادر الرقمية.',
      src: ODLIS
    },
    {
      id: 'weeding', ar: 'الاستبعاد', en: 'Weeding (Deselection)', field: 'management', level: 2,
      def: 'إخراج مواد من المجموعة وفق معايير كالتقادم الموضوعي وتلف المادة وانخفاض الاستخدام وتوفر بدائل أفضل.',
      ex: 'استبعاد مراجع طبية قديمة واستبدالها بأحدث الطبعات.',
      src: ODLIS
    },
    {
      id: 'acquisitions', ar: 'الاقتناء', en: 'Acquisitions', field: 'management', level: 1,
      def: 'وحدة العمل المسؤولة عن الحصول على المواد (شراء، إهداء، تبادل، إيداع) وتسجيلها مالياً وببليوغرافياً قبل فهرستها.',
      ex: 'تسجيل فاتورة شراء ثم إنشاء سجل طلب لكل كتاب قبل وصوله.',
      src: ODLIS
    },
    {
      id: 'serial', ar: 'الدورية', en: 'Serial', field: 'sources', level: 1,
      def: 'مادة تُنشر على أجزاء متتابعة بلا نهاية محددة سلفًا (صحيفة، مجلة، حولية) وتُفهرس بوصفها وعاءً مستمرًا.',
      ex: 'مجلة علمية شهرية تُسجل لها تسجيلة دورية مع بيانات الترقيم والاشتراك.',
      src: ODLIS
    },
    {
      id: 'monograph', ar: 'الكتاب (المونوغراف)', en: 'Monograph', field: 'sources', level: 1,
      def: 'مؤلف أو وعاء مكتمل في جزء أو عدد محدود من الأجزاء، ويُقابل الدورية في تصنيف أوعية المعلومات.',
      ex: 'كتاب في 300 صفحة يُفهرس بوصفه monograph في Leader/07 = m.',
      src: ODLIS
    },
    {
      id: 'grey-literature', ar: 'الأدب الرمادي', en: 'Grey Literature', field: 'sources', level: 2,
      def: 'مواد غير تجارية يصعب الوصول إليها عبر قنوات النشر العادية: تقارير، رسائل جامعية، أوراق مؤتمرات، وثائق حكومية.',
      ex: 'تقرير فني لمؤسسة بحثية غير منشور تجاريًا.',
      src: ODLIS
    },
    {
      id: 'e-resource', ar: 'المصادر الإلكترونية', en: 'Electronic Resource', field: 'sources', level: 2,
      def: 'مصدر معلوماتي يُتاح رقميًا ويحتاج جهازًا للوصول إليه، وتُدار حقوق الوصول إليه عبر التراخيص والاشتراكات.',
      ex: 'قاعدة بيانات دوريات إلكترونية مشتركة سنويًا مع تحديد عدد المستخدمين المتزامنين.',
      src: ODLIS
    },

    /* ───────── الحفظ والصون ───────── */
    {
      id: 'preservation', ar: 'الحفظ', en: 'Preservation', field: 'preservation', level: 1,
      def: 'كل الإجراءات الإدارية والتقنية لحماية المواد من التلف وضمان بقائها واستخدامها على المدى الطويل.',
      ex: 'ضبط الحرارة والرطوبة في المخازن وتغليف المخطوطات بمواد خالية من الحموضة.',
      src: ODLIS
    },
    {
      id: 'conservation', ar: 'الصون (الترميم)', en: 'Conservation', field: 'preservation', level: 2,
      def: 'المعالجة المادية للمواد التالفة لإعادة استقرارها بأقل تدخل ممكن وبمواد قابلة للعكس، بما يحفظ أصالتها.',
      ex: 'ترميم ورقة مخطوطة ممزقة بورق ياباني ومواد لاصقة قابلة للفك.',
      src: ODLIS
    },
    {
      id: 'digitization', ar: 'الرقمنة', en: 'Digitization', field: 'preservation', level: 1,
      def: 'تحويل المواد المادية إلى صيغة رقمية (تصوير، معالجة، OCR، وصف) لإتاحة الوصول والحفظ، مع عدم اعتبارها بديلًا عن حفظ الأصل.',
      ex: 'مسح مخطوط بدقة عالية وإنشاء ملف PDF مع بيانات وصفية.',
      src: ODLIS
    },
    {
      id: 'ocr', ar: 'التعرف الضوئي على الحروف', en: 'OCR', field: 'preservation', level: 2,
      def: 'تقنية تحوّل صورة النص إلى نص قابل للبحث والتحرير، وتحتاج مراجعة بشرية ودقة تصوير مناسبة خاصة مع الخطوط العربية.',
      ex: 'استخراج نص من صور صحف قديمة لبناء أرشيف قابل للبحث.',
      src: ODLIS
    },
    {
      id: 'metadata', ar: 'البيانات الوصفية', en: 'Metadata', field: 'preservation', level: 2,
      def: 'بيانات تصف موردًا معلوماتيًا وتساعد على اكتشافه وإدارته وحفظه، وتُقسم إلى وصفية وإدارية وهيكلية.',
      ex: 'تسجيل العنوان والمؤلف والحقوق وصيغة الملف لصورة رقمية.',
      src: ODLIS
    },
    {
      id: 'digital-preservation', ar: 'الحفظ الرقمي', en: 'Digital Preservation', field: 'preservation', level: 3,
      def: 'إجراءات ضمان بقاء الملفات الرقمية قابلة للقراءة عبر الزمن: ترحيل الصيغ، والتحقق الدوري من السلامة، والنسخ الاحتياطي الموزع.',
      ex: 'ترحيل ملفات قديمة إلى صيغة قياسية مع فحص البصمات الرقمية كل ستة أشهر.',
      src: ODLIS
    },
    {
      id: 'std-isbn', ar: 'الرقم الدولي المعياري للكتاب', en: 'ISBN', field: 'sources', level: 1,
      def: 'معرّف فريد عالمي يُمنح لكل كتاب أو طبعة، يتكون من 13 رقمًا (أو 10 في النظام الأقدم) تشمل بادئة المجموعة ورمز الناشر ورمز العنوان ورقم تحقق.',
      ex: '978-0-8389-1234-5: بادئة 978، مجموعة 0، ناشر 8389، عنوان 1234، تحقق 5.',
      src: ODLIS
    },
    {
      id: 'lcsh-heading', ar: 'رأس الموضوع', en: 'Subject Heading', field: 'cataloging', level: 2,
      def: 'مصطلح أو تركيب معياري من قائمة رؤوس موضوعات مضبوطة (مثل LCSH) يُمثل موضوع المادة ويُسند في الحقل 650، مع إمكانية إضافة تقسيمات فرعية.',
      ex: 'Library science — Handbooks, manuals, etc.',
      src: 'LCSH — Library of Congress', sourceUrl: 'https://www.loc.gov/aba/publications/FreeLCSH/freeLCSH.html'
    },
    {
      id: 'lcgft', ar: 'مصطلحات الشكل والنوع (655)', en: 'Genre/Form Terms (LCGFT)', field: 'cataloging', level: 2,
      def: 'مصطلحات تصف ما يكونه العمل من حيث النوع أو الشكل (رواية، قاموس، خريطة) لا عمّا يتحدث عنه، وتُسند في الحقل 655 مع المؤشر الثاني 7 و$2 lcgft عند استخدام قائمة LCGFT.',
      ex: '655 #7 $a Detective and mystery fiction. $2 lcgft',
      src: 'MARC 21 Field 655 — Library of Congress', sourceUrl: 'https://www.loc.gov/marc/bibliographic/bd655.html'
    },
    {
      id: 'std-issn', ar: 'الرقم الدولي المعياري للدوريات', en: 'ISSN', field: 'sources', level: 1,
      def: 'معرّف دولي مكوّن من 8 خانات يُخصّص لتمييز الدوريات والمصادر المستمرة، ويُسجّل في الحقل 022 من تسجيلة MARC 21.',
      ex: '022 ## $a 0363-0277 (لإحدى الدوريات المتخصصة).',
      src: 'MARC 21 Field 022 — Library of Congress', sourceUrl: 'https://www.loc.gov/marc/bibliographic/bd022.html'
    },
    {
      id: 'codicology', ar: 'الكوديكولوجيا', en: 'Codicology', field: 'preservation', level: 3,
      def: 'علم دراسة المخطوط بوصفه وعاءً ماديًا: نوع الورق والرق، الحبر، المسطرة، التجليد، الزخرفة، وتقنيات الإنتاج للمساعدة في التأريخ والصون.',
      ex: 'تحليل العلامات المائية في الورق لتقدير زمن نسخ المخطوط.',
      src: ODLIS, sourceUrl: ODLIS_URL
    },
    {
      id: 'bibliographer', ar: 'الببليوغرافي', en: 'Bibliographer', field: 'reference', level: 2,
      def: 'متخصص في إعداد الببليوغرافيات وفحص المصادر وتوثيقها وصياغة قوائمها المعيارية وفق قواعد الوصف.',
      ex: 'إعداد ببليوغرافيا وطنية أو موضوعية محققة في أحد حقول المعرفة.',
      src: ODLIS, sourceUrl: ODLIS_URL
    },
    {
      id: 'ddc-schedules', ar: 'جداول تصنيف ديوي وإرشاداته', en: 'DDC Schedules and Tables', field: 'classification', level: 3,
      def: 'الجداول الرئيسية والمساعدة في تصنيف ديوي العشري وإرشادات التفضيل التي تحكم بناء الرقم عند تداخل الموضوعات أو تعدد الجوانب.',
      ex: 'الرجوع إلى الجدول 1 (التقسيمات الموحدة) أو الجدول 2 (المناطق الجغرافية) قبل اعتماد رقم مركب.',
      src: 'DDC 23 — OCLC', sourceUrl: 'https://www.oclc.org/en/dewey.html'
    },
    {
      id: 'manuscript', ar: 'المخطوط', en: 'Manuscript', field: 'preservation', level: 1,
      def: 'مادة مكتوبة باليد قبل انتشار الطباعة، وتكون فريدة أو قليلة النسخ، وتُدرس ماديًا ونصيًا وتُفهرس بوصفها مادة خاصة.',
      ex: 'نسخة مخطوطة من القرن التاسع الهجري مُلحقة بمجموعة المخطوطات.',
      src: ODLIS
    },
    {
      id: 'manuscript-editing', ar: 'تحقيق المخطوطات', en: 'Textual Scholarship / Editing', field: 'preservation', level: 2,
      def: 'منهج علمي يجمع نسخ المخطوط ويقارنها ويوثّق الفروق ويقدّم النص الأقرب إلى ما كتبه المؤلف، مع دراسة الأسناد والمصادر.',
      ex: 'مقارنة ثلاث نسخ من ديوان شاعر وإثبات الفروق في الحاشية.',
      src: ODLIS
    },
    {
      id: 'colophon', ar: 'الكولوفون', en: 'Colophon', field: 'preservation', level: 2,
      def: 'ما يدوّنه الناسخ في نهاية المخطوط من اسمه وتاريخ فراغه ومكان النسخ وأحيانًا مصدر النسخة، وهو مصدر أساسي للتأريخ.',
      ex: '«فرغت منه يوم الجمعة… على يد العبد الفقير…» — يُستفاد منه في تأريخ النسخة.',
      src: 'ODLIS'
    },
    {
      id: 'wiraqa', ar: 'الوراقة', en: 'Wiraqa (manuscript copying trade)', field: 'preservation', level: 3,
      def: 'حرفة عربية إسلامية تجمع نسخ الكتب وتصحيحها وتجليدها والاتجار فيها، وكان الورّاق يقوم بدور الناشر والمصحح في الوقت نفسه.',
      ex: 'ورش الوراقين في بغداد والقاهرة التي أنتجت نسخًا متقنة من كتب التراث.',
      src: 'ODLIS'
    },
    {
      id: 'retrieval', ar: 'الاسترجاع', en: 'Information Retrieval', field: 'indexing', level: 2,
      def: 'عملية الحصول على المعلومات من مصادرها أو من نظام معلوماتي استجابةً لاستعلام، وتُقاس بفعاليتها عبر الدقة والشمول.',
      ex: 'البحث في قاعدة بيانات بمصطلح مضبوط يعطي نتائج أدق من البحث بكلمة حرة.',
      src: 'ODLIS'
    }
  ];

  // فهرس سريع بالمعرّف
  const BY_ID = {};
  TERMS.forEach(t => { BY_ID[t.id] = t; });

  window.LIBRARY_FIELDS = FIELDS;
  window.LIBRARY_TERMS = TERMS;
  window.LIBRARY_TERM_BY_ID = BY_ID;
  window.LIBRARY_SOURCES = {
    odlis: { label: ODLIS, url: ODLIS_URL },
    marc: { label: 'MARC 21 Bibliographic — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/' },
    rda: { label: 'RDA Toolkit', url: 'https://www.rdatoolkit.org/' },
    ddc: { label: 'DDC 23 — OCLC', url: 'https://www.oclc.org/en/dewey.html' },
    lcsh: { label: 'LCSH — Library of Congress', url: 'https://www.loc.gov/aba/publications/FreeLCSH/freeLCSH.html' }
  };
})();
