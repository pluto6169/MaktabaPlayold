/* ============================================================
   MaktabaPlay — Reference Interview Practice (وضع المقابلة المرجعية)
   سيناريوهات مركّبة وقت التشغيل فوق احتياجات الموجّه الأربعة.
   التقييم بأبعاد منفصلة (جودة الاستيضاح، ملاءمة المصدر) وليس بدرجة واحدة.
   ليست أداة قياس سيكومتري: التقييم rubric تعليمي داخلي معلن.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.0.0';

  /* كل سيناريو: طلب مبهم + معلومة تُكشف بعد سؤال جيد + أسئلة استيضاح
     بجودة متفاوتة + مصادر بعضها ملائم. لا بيانات شخصية ولا نصوص حرة. */
  const NEEDS = {
    book: {
      concept: 'circulation',
      zone: 'reading',
      service: 'قاعة الاطلاع / الإعارة',
      request: 'أنا بدور على حاجة أقراها … مش عارف بالظبط',
      reveal: 'المستفيد يريد رواية عربية حديثة يستعيرها للقراءة المنزلية.',
      questions: [
        { id: 'q-loan', text: 'هل تبحث عن مادة للاستعارة خارج المكتبة أم للقراءة داخل القاعة؟', quality: 3,
          why: 'سؤال يحدد نوع الخدمة (إعارة أم اطلاع داخلي) قبل اقتراح مادة.' },
        { id: 'q-topic', text: 'هل تفضّل موضوعًا أو نوعًا أدبيًا معينًا؟', quality: 2,
          why: 'يفيد في تضييق المجموعة، لكنه لا يحدد الخدمة بعد.' },
        { id: 'q-known', text: 'هل تعرف رقم الكتاب الذي تريده؟', quality: 1,
          why: 'سؤال يقطع المقابلة مبكرًا ويفترض معرفة لا يملكها المستفيد غالبًا.' }
      ],
      sources: [
        { id: 'opac', label: 'فهرس المكتبة (OPAC)', fit: true,
          why: 'الفهرس هو أداة تحديد موقع المادة واستعارة نسخة منها.' },
        { id: 'reference-db', label: 'قاعدة بيانات مرجعية', fit: false,
          why: 'مناسبة للتعريفات والإحصاءات، لا لاستعارة رواية.' },
        { id: 'serial-desk', label: 'قسم الدوريات', fit: false,
          why: 'الدوريات تُقرأ عادة داخل المكتبة ولا تُعير كالكتب.' },
        { id: 'ill', label: 'خدمة الإعارة بين المكتبات', fit: false,
          why: 'تُستخدم عند غياب المادة من المجموعة المحلية، لا كخطوة أولى.' }
      ],
      note: 'قاعدة الخدمة: الحاجة تحدّد الخدمة، وصياغة الطلب ليست هي الحاجة.'
    },
    search: {
      concept: 'reference-interview',
      zone: 'reference',
      service: 'قسم المراجع',
      request: 'محتاج أعرف حاجة عن موضوع … مش متأكد',
      reveal: 'المستفيد يريد تعريفًا موجزًا لمصطلح في علم المكتبات.',
      questions: [
        { id: 'q-depth', text: 'هل تريد تعريفًا موجزًا أم بحثًا موسّعًا في الموضوع؟', quality: 3,
          why: 'يحدد عمق الحاجة ونوع المصدر المرجعي المناسب.' },
        { id: 'q-context', text: 'في أي سياق تحتاج المعلومة (دراسة، عمل، فضول معرفي)؟', quality: 2,
          why: 'يساعد في توجيه المصدر، لكنه أقل مباشرة من تحديد العمق.' },
        { id: 'q-search', text: 'هل جرّبت أن تبحث في الإنترنت؟', quality: 1,
          why: 'سؤال استنكاري لا يجمع معلومة عن الحاجة، ويُشعر المستفيد بالرفض.' }
      ],
      sources: [
        { id: 'special-dict', label: 'معجم متخصص في علم المكتبات', fit: true,
          why: 'التعريف المصطلحي الموجز هو ما يقدمه المعجم المتخصص أولًا.' },
        { id: 'encyclopedia', label: 'موسوعة عامة', fit: true,
          why: 'مقبولة لتعريف أولي، لكنها أقل دقة في المصطلح التخصصي.' },
        { id: 'newspaper-archive', label: 'أرشيف الصحف', fit: false,
          why: 'مناسب للأحداث والتاريخ، لا لتعريف مصطلح.' },
        { id: 'stat-yearbook', label: 'الكتاب الإحصائي السنوي', fit: false,
          why: 'يخدم الحاجات الإحصائية لا التعريفية.' }
      ],
      note: 'قاعدة المقابلة المرجعية: الاستيضاح أولًا، ثم اختيار المصدر، لا العكس.'
    },
    internet: {
      concept: 'e-resource',
      zone: 'digital',
      service: 'المعمل الرقمي',
      request: 'أقدر أطبع حاجة من هنا؟',
      reveal: 'المستفيد يحتاج طباعة مقالة من قاعدة بيانات مشتركة تحتاج تسجيل دخول.',
      questions: [
        { id: 'q-print', text: 'هل المطلوب طباعة الملف أم تنزيله على جهازك؟', quality: 3,
          why: 'يفصل بين خدمتين رقميتين مختلفتين ويحدد الأدوات المطلوبة.' },
        { id: 'q-account', text: 'هل لديك حساب مكتبة يمكّنك من الوصول للقواعد المشتركة؟', quality: 2,
          why: 'مهم للوصول، لكنه يأتي بعد تحديد الخدمة المطلوبة.' },
        { id: 'q-dbname', text: 'ما اسم القاعدة التي تريد الطباعة منها؟', quality: 1,
          why: 'يفترض معرفة تقنية قد لا تتوفر، ويؤخر تحديد الحاجة الفعلية.' }
      ],
      sources: [
        { id: 'licensed-db', label: 'قاعدة بيانات مشتركة عبر حساب المكتبة', fit: true,
          why: 'الوصول المرخّص هو المسار الصحيح للمقالات المشتركة.' },
        { id: 'public-pc', label: 'حاسب عام بلا تسجيل دخول', fit: false,
          why: 'لا يمنح وصولًا للمحتوى المرخّص، وقد يوهم المستفيد بإمكانية غير متاحة.' },
        { id: 'opac2', label: 'فهرس المكتبة', fit: false,
          why: 'الفهرس يحدد موقع المادة، لا يطبع مقالة من قاعدة.' },
        { id: 'print-desk', label: 'خدمة الطباعة والنسخ', fit: true,
          why: 'مكمّلة للخدمة بعد الوصول للملف، وليست بديلًا عن الوصول.' }
      ],
      note: 'قاعدة المصادر الرقمية: الوصول يخضع للتراخيص، لا لكل رابط مفتوح.'
    },
    return: {
      concept: 'circulation',
      zone: 'lending',
      service: 'إدارة الإعارة',
      request: 'جيت أخلّص … الكتاب معايا',
      reveal: 'المستفيد يريد تجديد إعارة كتاب تأخر موعد إرجاعه.',
      questions: [
        { id: 'q-renew', text: 'هل تريد إرجاع الكتاب الآن أم تجديد مدة الإعارة؟', quality: 3,
          why: 'يفصل بين عمليتين مختلفتين في خدمات الإعارة.' },
        { id: 'q-late', text: 'هل تأخر موعد الإرجاع، وهل تعرف سياسة الغرامات؟', quality: 2,
          why: 'مهم لحساب الأثر، لكنه ثانوي بعد تحديد العملية.' },
        { id: 'q-pay', text: 'هل أنت مستعد لدفع غرامة الآن؟', quality: 1,
          why: 'سؤال افتراضي يسبق معرفة الحالة، وقد يدفع المستفيد لقرار خاطئ.' }
      ],
      sources: [
        { id: 'loan-record', label: 'سجل الإعارة وسياسة التجديد', fit: true,
          why: 'الحالة الفعلية للاستعارة والسياسة هما أساس التجديد أو الغرامة.' },
        { id: 'ref-desk', label: 'مكتب المراجع', fit: false,
          why: 'المراجع للاستفسارات المعلوماتية، لا لعمليات الإعارة.' },
        { id: 'catalog', label: 'فهرس المكتبة', fit: false,
          why: 'لا يحمل حالة الإعارة للمستفيد.' },
        { id: 'holds', label: 'خدمة الحجز على النسخ', fit: true,
          why: 'خيار مشروع إذا كانت النسخة مطلوبة من مستفيد آخر.' }
      ],
      note: 'قاعدة الإعارة: العملية (إرجاع/تجديد/حجز) تُحدد قبل أي حديث عن الغرامة.'
    }
  };

  function get(need) {
    const entry = NEEDS[need];
    if (!entry) throw new Error('NO_SUCH_NEED');
    return entry;
  }

  /* يقيّم قرارين فقط: سؤال الاستيضاح واختيار المصدر.
     صحة القسم تُقاس في اللعبة نفسها عند التوجيه، فلا تُحتسب مرتين. */
  function evaluate(answers) {
    const a = answers || {};
    const entry = get(a.need);
    const question = entry.questions.find(q => q.id === a.questionId) || null;
    const source = entry.sources.find(s => s.id === a.sourceId) || null;
    if (!question || !source) return { error: 'INVALID_INTERVIEW_ANSWER' };

    const clarification = question.quality === 3 ? 'best' : question.quality === 2 ? 'acceptable' : 'weak';
    const sourceFit = !!source.fit;
    const accepted = question.quality >= 2 && sourceFit;

    return {
      accepted,
      dimensions: {
        clarification,
        sourceFit
      },
      reveal: entry.reveal,
      service: entry.service,
      zone: entry.zone,
      concept: entry.concept,
      feedback: {
        clarification: question.why,
        source: source.why,
        note: entry.note
      }
    };
  }

  window.MPInterview = window.MPInterview || {};
  window.MPInterview.VERSION = VERSION;
  window.MPInterview.NEEDS = NEEDS;
  window.MPInterview.get = get;
  window.MPInterview.evaluate = evaluate;
})();
