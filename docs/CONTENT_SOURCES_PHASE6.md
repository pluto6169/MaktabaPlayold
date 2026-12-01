# سجل المصادر — حالة Phase 6

> مولَّد آليًا من `data/sources.json` (24 مصدرًا). الحقول غير المذكورة غير محسومة في السجل، ولم تُخترع قيمها.

| sourceId | العنوان | الجهة/المؤلف | URL | الوصول | ملاحظة الحقوق |
|---|---|---|---|---|---|
| `odlis` | ODLIS — Online Dictionary for Library and Information Science | Joan M. Reitz | https://products.abc-clio.com/ODLIS/odlis_A.aspx | open | Paraphrased educational definitions with attribution |
| `loc-marc-bib` | MARC 21 Format for Bibliographic Data | Library of Congress | https://www.loc.gov/marc/bibliographic/ | open | Official Library of Congress standard documentation |
| `loc-marc-020` | MARC 21 Bibliographic — Field 020 (ISBN) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd020.html | open | Official Library of Congress standard documentation |
| `loc-marc-022` | MARC 21 Bibliographic — Field 022 (ISSN) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd022.html | open | Official Library of Congress standard documentation |
| `loc-marc-040` | MARC 21 Bibliographic — Field 040 (Cataloging Source) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd040.html | open | Official Library of Congress standard documentation |
| `loc-marc-082` (غير مستخدم) | MARC 21 Bibliographic — Field 082 (Dewey Decimal Classification Number) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd082.html | open | Official Library of Congress standard documentation |
| `loc-marc-100` | MARC 21 Bibliographic — Field 100 (Main Entry-Personal Name) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd100.html | open | Official Library of Congress standard documentation |
| `loc-marc-245` | MARC 21 Bibliographic — Field 245 (Title Statement) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd245.html | open | Official Library of Congress standard documentation |
| `loc-marc-250` (غير مستخدم) | MARC 21 Bibliographic — Field 250 (Edition Statement) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd250.html | open | Official Library of Congress standard documentation |
| `loc-marc-264` | MARC 21 Bibliographic — Field 264 (Production, Publication, Distribution, Manufacture, and Copyright Notice) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd264.html | open | Official Library of Congress standard documentation |
| `loc-marc-300` | MARC 21 Bibliographic — Field 300 (Physical Description) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd300.html | open | Official Library of Congress standard documentation |
| `loc-marc-336` | MARC 21 Bibliographic — Fields 336/337/338 (Content, Media, Carrier Type) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd336.html | open | Official Library of Congress standard documentation |
| `loc-marc-650` | MARC 21 Bibliographic — Field 650 (Subject Added Entry-Topical Term) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd650.html | open | Official Library of Congress standard documentation |
| `loc-marc-655` | MARC 21 Bibliographic — Field 655 (Index Term-Genre/Form) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd655.html | open | Official Library of Congress standard documentation |
| `loc-marc-ldr` | MARC 21 Bibliographic — Leader & Field 008 | Library of Congress | https://www.loc.gov/marc/bibliographic/bdleader.html | open | Official Library of Congress standard documentation |
| `loc-marc-008` | MARC 21 Bibliographic — Field 008 (Fixed-Length Data Elements) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd008.html | open | Official Library of Congress standard documentation |
| `loc-marc-700` (غير مستخدم) | MARC 21 Bibliographic — Field 700 (Added Entry-Personal Name) | Library of Congress | https://www.loc.gov/marc/bibliographic/bd700.html | open | Official Library of Congress standard documentation |
| `loc-lcsh` | Library of Congress Subject Headings (LCSH) | Library of Congress | https://www.loc.gov/aba/publications/FreeLCSH/freeLCSH.html | open | Official Library of Congress documentation |
| `loc-lcc` | Library of Congress Classification (LCC) | Library of Congress | https://www.loc.gov/catdir/cpso/lcc.html | open | Official Library of Congress documentation |
| `oclc-ddc` | Dewey Decimal Classification (DDC 23) | OCLC | https://www.oclc.org/en/dewey.html | subscription | Summary & educational examples attributed to OCLC Dewey Services |
| `rda-toolkit` | RDA Toolkit — Resource Description and Access | RDA Steering Committee | https://www.rdatoolkit.org/ | subscription | Paraphrased educational summary of RDA principles |
| `iso-25964` | ISO 25964 — Thesauri and Interoperability with Other Vocabularies | ISO | https://www.iso.org/standard/53657.html | subscription | Standard relationship definitions (BT/NT/RT/USE/UF) summarized educationally |
| `ifla-isbd` | IFLA — International Standard Bibliographic Description (ISBD) | IFLA | https://www.ifla.org/publications/isbd/ | open | Official IFLA standard reference |
| `ala-reference` | ALA RUSA — Guidelines for Behavioral Performance of Reference and Information Service Providers | ALA / RUSA | https://www.ala.org/rusa/resources/guidelines/guidelinesbehavioral | open | Official ALA RUSA reference interview guidelines |

## فجوات الحقول في السجل

- الحقول الغائبة عن كل المصادر الـ24: `type`, `language`, `publisher`, `edition`, `date`, `citation`, `accessedAt`, `locations` (وفق تقرير Content Studio).
- `access` لا يعني حق إعادة النشر: ثلاثة مصادر باشتراك (`oclc-ddc`, `rda-toolkit`, `iso-25964`) وحقوق محتواها غير محسومة للنشر؛ لذلك لا تُشتق منها حزم تشغيل عامة.
- 3 مصادر غير مستخدمة حاليًا: `loc-marc-082`, `loc-marc-250`, `loc-marc-700` — تبقى مسجلة، ولا تُحذف.
