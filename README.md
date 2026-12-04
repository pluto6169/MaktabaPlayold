<div align="center">

# 📚 MaktabaPlay 🎮

**An Interactive Learning Platform for Library and Information Science**  
**منصة تعليمية تفاعلية لعلوم المكتبات والمعلومات**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-2ea44f?style=for-the-badge&logo=githubpages&logoColor=white)](https://pluto6169.github.io/MaktabaPlayold/index.html)
[![Repository](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/pluto6169/MaktabaPlayold)
[![Portfolio](https://img.shields.io/badge/Developer-Portfolio-0077B5?style=for-the-badge&logo=aboutdotme&logoColor=white)](https://pluto6169.github.io/Mohammed_Tarek_Portfolio/)
[![Status](https://img.shields.io/badge/Status-Active_Development-eab308?style=for-the-badge)](#development-status)

<p>
  <a href="#english"><strong>🇬🇧 English</strong></a> &nbsp;|&nbsp;
  <a href="#العربية"><strong>🇪🇬 العربية</strong></a>
</p>

</div>

---

<a name="english"></a>
## 🇬🇧 English

### 📖 About the Project

**MaktabaPlay** is an independent educational web platform that transforms core **Library and Information Science (LIS)** concepts into interactive games and hands-on learning experiences.

Initiated in **2025** as a solo personal project, MaktabaPlay is an evolving platform continuously refined through iterative development stages, structural refactoring, UI/UX enhancements, and curriculum-aligned content updates. Its core mission is to make library science concepts more engaging, accessible, and enjoyable through **game-based learning**.

MaktabaPlay keeps two approaches distinct: **Game-Based Learning** (the game itself is the learning method — problems, decisions, mistakes and explanatory feedback) and **Gamification** (XP, levels, badges and progress tracking, whose role is to keep learners practising, not to prove mastery).

---

### 🌐 Quick Links

* **🚀 Live Platform:** [MaktabaPlay Web App](https://pluto6169.github.io/MaktabaPlayold/index.html)
* **📂 Source Code:** [GitHub Repository](https://github.com/pluto6169/MaktabaPlayold)
* **👤 Developer Portfolio:** [Mohammed Tarek – Portfolio](https://pluto6169.github.io/Mohammed_Tarek_Portfolio/)

---

### 🎮 Educational Games & Modules

The platform currently features **nine** interactive learning games covering cataloging, classification, library management, reference services, and manuscript terminology:

| # | Game / Module | Focus Area & Description |
| :-: | :--- | :--- |
| **1** | **Book Detective** | Explore bibliographic records and solve cataloging-related challenges. |
| **2** | **Library Tycoon** | Experience library administration and resource management through an interactive simulation. |
| **3** | **Classification Ladder** | Progress through classification challenges with escalating difficulty levels. |
| **4** | **Shelf Sorter** | Practice organizing, shelving, and arranging library materials accurately. |
| **5** | **Index Tree — Classification Hierarchy** | Build classification hierarchy chains by ordering Dewey class numbers from broader to narrower — a hierarchy drill, not an indexing drill. |
| **6** | **Classification Race** | Test your speed and accuracy in classifying subjects under time pressure. |
| **7** | **Quick Training** | Reinforce library science concepts through bite-sized interactive drills. |
| **8** | **Traffic Controller** | Route patrons to the right service or source for a stated information need. |
| **9** | **Manuscript Hangman** | Master specialized library and manuscript terminology via a word-guessing game. |

> *Note: Game mechanics, question banks, and modules are subject to continuous expansion and refinement.*

**Companion experience (not one of the nine):** *Match Concepts* (`match-concepts.html`) is a short matching drill that supports the same skill set; it is recorded separately and is not counted as a core game. There is no standalone “User Guide” game: onboarding is handled by the in-page help panel of each game.

---

### 🎯 Project Objectives

* **Simplify LIS Concepts:** Break down complex cataloging, indexing, and classification standards into intuitive formats.
* **Encourage Active Learning:** Shift from passive reading to hands-on, gamified problem-solving.
* **Build Practical Familiarity:** Strengthen students' command of bibliographic records and shelf organization.
* **Reinforce Terminology:** Introduce domain-specific library and manuscript vocabulary in an engaging context.
* **Open Educational Access:** Provide a free, browser-based learning tool for LIS students and enthusiasts.

---

### 🛠️ Tech Stack & Architecture

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Git](https://img.shields.io/badge/Git-F05032?style=flat-square&logo=git&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?style=flat-square&logo=githubpages&logoColor=white)

* **Frontend:** Semantic HTML5, modern CSS3, and Vanilla JavaScript (ES6+).
* **Architecture:** Modular JavaScript structure for maintainable game logic and state management; a single game catalog (`data/games.js`) feeds progress, learner state, and the sync layer.
* **Optional backend:** Cloudflare **Workers + D1** with **Wrangler 4** (`worker/`), providing an admin panel at `/admin/`, a content studio, anonymous consent-based learning sync, and game feedback. The static site keeps working with no backend configured.
* **Quality gates:** GitHub Actions runs catalog, content, provenance, analytics, integration, accessibility-oriented game tests, feedback-widget reload tests, and a data-lifecycle gate (`tools/test-data-lifecycle.js`) proving that clearing local progress cannot erase delete secrets, visitor identity, consent or the unsent sync queue (`docs/DATA_LIFECYCLE.md`), plus Worker API/D1 tests and a Wrangler deploy dry-run.
* **Version Control & Hosting:** Managed with Git/GitHub and deployed via GitHub Pages (for the site) and Cloudflare Workers (for the API, when enabled).

---

### 🚀 Getting Started (Local Setup)

To run MaktabaPlay locally on your machine:

```bash
# 1. Clone the repository
git clone https://github.com/pluto6169/MaktabaPlayold.git

# 2. Navigate into the project directory
cd MaktabaPlayold

# 3. Open index.html in your browser (or use a local server like VS Code Live Server)
```

---

### 🚧 Development Status & Roadmap

MaktabaPlay is **actively under development** and represents an ongoing iterative journey rather than a final static release.

**Current & Ongoing Work:**
* Expanding gameplay mechanics and adding new educational mini-games.
* Auditing and enriching LIS educational content and terminology.
* Refactoring file structures for better modularity and maintainability.
* Improving cross-browser compatibility and resolving UI bugs.

**Future Direction:**
* [ ] Expand question banks and specialized cataloging/classification datasets.
* [ ] Enhance responsive design and accessibility (WCAG) across mobile and desktop devices.
* [ ] Implement granular educational feedback and learner progress tracking.
* [ ] Introduce additional interactive LIS simulations.

---

### 📌 Project Philosophy

> *"Learning should be interactive, practical, and enjoyable."*

MaktabaPlay is built as a continuous learning and engineering journey—bridging domain expertise in Library and Information Science with interactive web development.

---

### 👨‍💻 Developer

Independently designed, developed, and maintained by:

**Mohammed Tarek**  
* Senior (Fourth-Year) Undergraduate Student — *Library and Information Science*  
* Faculty of Arts, Cairo University  
* 🌐 **Portfolio:** [pluto6169.github.io/Mohammed_Tarek_Portfolio](https://pluto6169.github.io/Mohammed_Tarek_Portfolio/)  
* 🐙 **GitHub:** [@pluto6169](https://github.com/pluto6169)

---
---

<a name="العربية"></a>
<div dir="rtl">

## 🇪🇬 العربية

### 📖 نبذة عن المشروع

**MaktabaPlay** هو مشروع تعليمي مستقل يهدف إلى تحويل مفاهيم **علوم المكتبات والمعلومات** إلى ألعاب وتجارب تعليمية تفاعلية عبر الويب.

انطلق المشروع في عام **2025** كمبادرة فردية، ويعمل على تطويره مطور واحد فقط. يمر المشروع بمراحل مستمرة من التطوير، وإعادة هيكلة الكود، وتحسين واجهة وتجربة المستخدم، وإضافة محتوى تعليمي جديد. يسعى **MaktabaPlay** إلى جعل تعلّم مفاهيم المكتبات والمعلومات أكثر سهولة ومتعة وفاعلية من خلال **التعلّم القائم على الألعاب**، مع طبقة **تلعيب** تحفيزية.

اللعبة هي وسيلة التعلّم، والتلعيب هو وسيلة التحفيز.

---

### 🌐 روابط المشروع

* **🚀 الموقع المباشر:** [منصة MaktabaPlay](https://pluto6169.github.io/MaktabaPlayold/index.html)
* **📂 المستودع البرمجي:** [MaktabaPlay على GitHub](https://github.com/pluto6169/MaktabaPlayold)
* **👤 البورتفوليو الشخصي:** [محمد طارق – Portfolio](https://pluto6169.github.io/Mohammed_Tarek_Portfolio/)

---

### 🎮 الألعاب والوحدات التعليمية

تضم المنصة حاليًا **تسع ألعاب تعليمية تفاعلية** تغطي مجالات الفهرسة، والتصنيف، وإدارة المكتبات، والخدمات المرجعية، ومصطلحات المخطوطات:

| # | اللعبة / الوحدة | المجال والوصف |
| :-: | :--- | :--- |
| **1** | **Book Detective – محقق الكتب** | استكشاف التسجيلات الببليوجرافية وحل تحديات مرتبطة بالفهرسة. |
| **2** | **Library Tycoon – مدير المكتبة** | تجربة إدارة المكتبات وتنظيم الموارد من خلال محاكاة تفاعلية. |
| **3** | **Classification Ladder – سلم التصنيف** | التدرج في حل تحديات التصنيف بمستويات صعوبة متصاعدة. |
| **4** | **Shelf Sorter – منظم الأرفف** | التدريب العملي على تنظيم وترتيب المواد المكتبية على الأرفف. |
| **5** | **Index Tree – سلسلة الفهرس الشجري** | ترتيب الموضوعات من الأعم إلى الأخص لبناء سلاسل هرمية من أرقام تصنيف ديوي (تدريب تصنيف، لا تكشيف). |
| **6** | **Classification Race – سباق التصنيف** | اختبار القدرة والسرعة في تصنيف الموضوعات المختلفة تحت ضغط الوقت. |
| **7** | **Quick Training – التدريب السريع** | ممارسة مفاهيم المكتبات من خلال أنشطة وتدريبات تفاعلية قصيرة. |
| **8** | **Traffic Controller – موجّه المستفيدين** | توجيه المستفيد إلى الخدمة أو المصدر المناسب لاحتياجه البحثي. |
| **9** | **Manuscript Hangman – المشنقة والمخطوطات** | تعلم مصطلحات المكتبات والمخطوطات من خلال لعبة تخمين الكلمات. |

> *ملاحظة: الألعاب ومحتوياتها وبنوك الأسئلة قابلة للتحديث والتطوير المستمر.*

**تجربة مساندة (ليست من التسع):** *Match Concepts* (`match-concepts.html`) تدريب قصير على مطابقة المفاهيم، يُسجّل منفصلًا ولا يُحتسب ضمن الألعاب الأساسية. لا توجد لعبة مستقلة باسم «دليل المستخدم»: التعريف بكل لعبة يظهر في لوحة تعليماتها داخل الصفحة.

---

### 🎯 أهداف المشروع

* **تبسيط المفاهيم التخصصية:** تقديم قواعد الفهرسة والتصنيف والتكشيف بأسلوب مبسط وواضح.
* **تشجيع التعلم النشط:** الانتقال من التلقي النظري إلى التطبيق العملي والتفاعل المباشر.
* **تعزيز المهارات التطبيقية:** تنمية القدرة على التعامل مع التسجيلات الببليوجرافية وترتيب المجموعات.
* **إثراء الحصيلة المصطلحية:** تقديم مصطلحات المكتبات والمخطوطات في سياق تفاعلي جذاب.
* **إتاحة مصدر تعليمي مفتوح:** توفير أداة تعليمية مجانية لطلاب علوم المكتبات والمعلومات والمهتمين بالمجال.

---

### 🛠️ التقنيات المستخدمة وبنية المشروع

* **تقنيات الواجهة الأمامية:** HTML5، CSS3، وJavaScript (ES6+).
* **البنية البرمجية:** بنية **Modular JavaScript** لتنظيم منطق الألعاب، وكتالوج ألعاب واحد (`data/games.js`) يقرأ منه التقدّم وحالة المتعلم وطبقة المزامنة.
* **الخادم الاختياري:** **Cloudflare Workers + D1** مع **Wrangler 4** في مجلد `worker/`: لوحة إدارة على `/admin/`، واستوديو محتوى، ومزامنة تعلم مجهولة بعد موافقة، وتقييمات ألعاب. الموقع يعمل كاملًا دون تفعيل الخادم.
* **بوابات الجودة:** GitHub Actions يشغّل فحوص الكتالوج والمحتوى والإسناد والتحليلات والتكامل واختبارات الألعاب، إضافة إلى اختبارات Worker/D1 وdry-run للنشر.
* **إدارة الإصدارات والاستضافة:** Git وGitHub، مع **GitHub Pages** للموقع و**Cloudflare Workers** للواجهة البرمجية عند تفعيلها.

---

### 🚀 التشغيل المحلي (Local Setup)

لتشغيل المشروع محليًا على جهازك:

<div dir="ltr">

```bash
# 1. استنساخ المستودع (Clone)
git clone https://github.com/pluto6169/MaktabaPlayold.git

# 2. الدخول إلى مجلد المشروع
cd MaktabaPlayold

# 3. فتح ملف index.html في المتصفح أو عبر خادم محلي مثل Live Server
```

</div>

---

### 🚧 حالة التطوير وخارطة الطريق

المشروع **قيد التطوير المستمر**، ويمثل الإصدار الحالي مرحلة من مراحل البناء والتحديث المتواصل.

**أبرز ما يتم العمل عليه حاليًا:**
* إضافة ألعاب وأنشطة تعليمية جديدة.
* تطوير آليات اللعب وتحسين واجهة وتجربة المستخدم (UI/UX).
* مراجعة المحتوى التعليمي والمصطلحات التخصصية وتدقيقها.
* إعادة تنظيم الملفات وتحسين بنية الكود ومعالجة الأخطاء.

**التوجهات المستقبلية:**
* [ ] توسيع قواعد الأسئلة والمصطلحات في الفهرسة والتصنيف.
* [ ] تحسين التوافق مع مختلف الشاشات (Responsive Design) ومعايير إمكانية الوصول.
* [ ] تطوير نظام التغذية الراجعة التعليمية وتتبع تقدم المتعلم.
* [ ] إضافة محاكيات تفاعلية جديدة لبيئات العمل المكتبي.

---

### 📌 فلسفة المشروع

> *"التعلم يجب أن يكون تفاعليًا وعمليًا وممتعًا."*

ينطلق **MaktabaPlay** كرحلة تعلم وتطوير مستمرة تجمع بين المعرفة الأكاديمية في علوم المكتبات والمعلومات وتقنيات تطوير الويب التفاعلية.

---

### 👨‍💻 المطور

تطوير وصيانة مستقلة بواسطة:

**محمد طارق**  
* طالب بالفرقة الرابعة — *تخصص المكتبات والمعلومات*  
* كلية الآداب – جامعة القاهرة  
* 🌐 **البورتفوليو الشخصي:** [pluto6169.github.io/Mohammed_Tarek_Portfolio](https://pluto6169.github.io/Mohammed_Tarek_Portfolio/)  
* 🐙 **حساب GitHub:** [@pluto6169](https://github.com/pluto6169)

</div>

---

<div align="center">
  <strong>MaktabaPlay — Making Library Science More Interactive.</strong><br>
  <strong>نبسط تعلم علوم المكتبات والمعلومات بالتفاعل واللعب.</strong>
</div>

