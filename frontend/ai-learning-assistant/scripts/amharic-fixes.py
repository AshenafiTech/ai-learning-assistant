"""Reviewed corrections to the Gemini-drafted Amharic UI strings (applied after translation)."""
import json, re, glob, os

FIXES = {
  "common": {
    "nav.quizzes": "ፈተናዎች",
    "nav.library": "ቤተ መጻሕፍት",
    "theme.system": "እንደ መሣሪያው",
    "actions.cancel": "ይቅር",
    "actions.delete": "ሰርዝ",
    "actions.deleting": "በመሰረዝ ላይ…",
  },
  "auth": {
    "login.title": "እንኳን ደህና ተመለሱ",
    "login.subtitle": "ማጥናትዎን ለመቀጠል ይግቡ።",
    "login.submitting": "በመግባት ላይ…",
    "register.usernameHint": "3–30 ቁምፊዎች።",
    "register.passwordHint": "ቢያንስ 6 ቁምፊዎች።",
    "register.passwordTooShort": "የይለፍ ቃል ቢያንስ 6 ቁምፊዎች መሆን አለበት።",
  },
  "dashboard": {
    "greeting.morning": "እንደምን አደሩ፣ {{name}}",
    "greeting.afternoon": "እንደምን ዋሉ፣ {{name}}",
    "greeting.evening": "እንደምን አመሹ፣ {{name}}",
    "subtitle": "ዛሬ የሚያጠኗቸው ነገሮች እነዚህ ናቸው።",
    "continue.eyebrow": "ማጥናትዎን ይቀጥሉ",
    "stats.documentsHint": "ያከሏቸው ሰነዶች",
    "stats.flashcardsHintEmpty": "ከሰነድ ካርዶችን ያመንጩ",
    "stats.streakHintActive": "ዛሬም ይቀጥሉበት",
    "stats.streakHintNone": "ተከታታይ ጥናት ለመጀመር ዛሬ ያጥኑ",
    "recentDocuments.title": "የቅርብ ጊዜ ሰነዶች",
    "onboarding.step1Title": "PDF ይጫኑ",
    "onboarding.step2Title": "ይጠይቁ እና ያጠቃልሉ",
    "onboarding.step3Title": "ይለማመዱ",
    "onboarding.step3Body": "ፍላሽ ካርዶችን እና ፈተናዎችን ያመንጩ፤ ከዚያ እድገትዎን እዚህ ይከታተሉ።",
  },
  "documents": {
    "description": "የጥናት ጽሑፎችዎ። ለመወያየት፣ ለማጠቃለል እና ለመለማመድ አንዱን ይክፈቱ።",
    "empty.description": "ከPDF ጋር ለመወያየት፣ ለማጠቃለል እና በፍላሽ ካርዶችና በፈተናዎች ለመለማመድ PDF ይጫኑ።",
    "card.flashcardSets_one": "{{count}} የፍላሽ ካርድ ስብስብ",
    "card.flashcardSets_other": "{{count}} የፍላሽ ካርድ ስብስቦች",
    "delete.title": "ይህን ሰነድ መሰረዝ ይፈልጋሉ?",
    "delete.description": "“{{title}}” ከነፋይሉ፣ ፍላሽ ካርዶቹ፣ ፈተናዎቹ እና የውይይት ታሪኩ ጋር ለዘለቄታው ይሰረዛል።",
    "delete.confirm": "ሰነዱን ሰርዝ",
    "delete.success": "ሰነዱ ተሰርዟል።",
    "upload.browse": "ፋይል ይምረጡ",
    "upload.titleHint": "በሰነዶችዎ ዝርዝር ውስጥ ይታያል። አሁን መቀየር ይችላሉ።",
    "upload.uploading": "በመጫን ላይ… {{percent}}%",
  },
  "flashcards": {
    "description": "ከሁሉም ሰነዶችዎ የተገኙ የፍላሽ ካርድ ስብስቦች።",
    "set.created": "{{time}} የተፈጠረ",
    "set.starred": "{{count}} ኮከብ የተደረገባቸው",
    "set.study": "ስብስቡን ያጥኑ",
    "set.deletedDocument": "የተሰረዘ ሰነድ",
    "empty.description": "አንዱን ሰነድዎን ይክፈቱ እና ከ«Study Flashcards» ትር ፍላሽ ካርዶችን ያመንጩ።",
    "empty.action": "ወደ ሰነዶች ይሂዱ",
  },
  "quizzes": {
    "title": "ፈተናዎች",
    "description": "ከሁሉም ሰነዶችዎ ያመነጯቸው ፈተናዎች በሙሉ።",
    "filters.label": "ፈተናዎችን አጣራ",
    "filters.todo": "ያልተሠሩ",
    "empty.title": "እስካሁን ምንም ፈተና የለም",
    "empty.description": "የተማሩትን ለመፈተን አንድ ሰነድ ከፍተው ከ«Practice Quizzes» ትር ፈተና ያመንጩ።",
    "empty.action": "ወደ ሰነዶች ይሂዱ",
    "emptyFilter.todo": "ሁሉንም ፈተናዎች ጨርሰዋል። ጎበዝ!",
    "emptyFilter.completed": "እስካሁን ያጠናቀቁት ፈተና የለም።",
    "error": "ፈተናዎችዎን መጫን አልቻልንም።",
    "delete.title": "ይህን ፈተና መሰረዝ ይፈልጋሉ?",
    "delete.confirm": "ፈተናውን ሰርዝ",
    "delete.success": "ፈተናው ተሰርዟል።",
  },
  "library": {
    "description": "የጥናት ማስታወሻ፣ ፍላሽ ካርዶች እና ፈተና የተዘጋጀላቸው ርዕሶች። አንዱን ይምረጡና በጥቂት ሰከንዶች ውስጥ ማጥናት ይጀምሩ — ፋይል መጫን አያስፈልግም።",
    "searchLabel": "ርዕሶችን ይፈልጉ",
    "searchPlaceholder": "ርዕስ ይፈልጉ፣ ለምሳሌ ፎቶሲንተሲስ",
    "topic.start": "ማጥናት ይጀምሩ",
    "topic.starting": "በመጨመር ላይ…",
    "topic.includeQuiz": "{{count}} ጥያቄዎች ያሉት ፈተና",
    "suggested.description": "ፋይል መጫን አያስፈልግም — ማስታወሻ፣ ፍላሽ ካርዶች እና ፈተና ዝግጁ ናቸው።",
    "suggested.browse": "ቤተ መጻሕፍቱን ያስሱ",
    "public.getStarted": "ይጀምሩ",
  },
  "profile": {
    "description": "መለያዎን፣ ምርጫዎችዎን እና መረጃዎን ያስተዳድሩ።",
    "preferences.languageHint": "በAI የሚዘጋጁ የጥናት ቁሳቁሶች (ፍላሽ ካርዶች፣ ፈተናዎች፣ ማጠቃለያዎች እና የውይይት መልሶች) በዚህ ቋንቋ ይጻፋሉ።",
    "password.description": "ቢያንስ 6 ቁምፊዎችን ይጠቀሙ። ሌሎች መሣሪያዎች ከመለያዎ ይወጣሉ።",
    "usage.description": "የዕለት የAI አጠቃቀም ገደቦች በእርስዎ የሰዓት ሰቅ ({{timezone}}) እኩለ ሌሊት ላይ ይታደሳሉ።",
    "usage.generate": "የሚመነጩ ይዘቶች (ፍላሽ ካርዶች፣ ፈተናዎች፣ ማጠቃለያዎች)",
    "usage.chat": "የውይይት መልሶች እና ማብራሪያዎች",
    "usage.remaining": "ከ{{limit}} {{remaining}} ቀርቷል",
    "delete.title": "መለያ መሰረዝ",
    "delete.description": "መለያዎን፣ ሰነዶችዎን፣ ፍላሽ ካርዶችዎን፣ ፈተናዎችዎን እና የውይይት ታሪክዎን ለዘለቄታው ይሰርዛል። ይህ እርምጃ ሊቀለበስ አይችልም።",
    "delete.trigger": "መለያዬን ሰርዝ",
    "delete.dialogTitle": "መለያዎን መሰረዝ ይፈልጋሉ?",
    "delete.dialogBody": "የጫኗቸውን PDFዎች ጨምሮ በGobez ውስጥ የፈጠሯቸው ነገሮች በሙሉ ይሰረዛሉ። ለማረጋገጥ የይለፍ ቃልዎን ያስገቡ።",
    "delete.confirm": "ሁሉንም ሰርዝ",
    "delete.deleted": "መለያዎ ተሰርዟል።",
    "delete.failed": "መለያውን መሰረዝ አልተቻለም።",
  },
  "landing": {
    "nav.features": "ባህሪያት",
    "hero.title": "በብልሃት ያጥኑ።",
    "hero.subtitle": "የትምህርት ማስታወሻዎችዎን ወይም የመጽሐፍ ምዕራፍ ይጫኑ። Gobez ስለሱ ለሚያነሷቸው ጥያቄዎች መልስ ይሰጣል፤ ማጠቃለያ፣ ፍላሽ ካርዶች እና ፈተናዎችም ያዘጋጅልዎታል። በዚህም ደጋግሞ ከማንበብ ይልቅ በማስታወስ ላይ ጊዜዎን ያሳልፋሉ።",
    "hero.imageAlt": "Gobez ሰነድን ከAI ውይይት፣ ፍላሽ ካርዶች እና ፈተናዎች ጋር ሲያሳይ",
    "features.subtitle": "ያነበቡትን እንዲያስታውሱ የሚያግዙ የጥናት መሣሪያዎች በአንድ ቦታ።",
    "features.items.summary.body": "የዋና ዋና ሃሳቦችን ግልጽ ማጠቃለያ ያግኙ፣ ወይም ማንኛውም ጽንሰ-ሀሳብ በቀላል ቋንቋና በምሳሌ እንዲብራራልዎ ይጠይቁ።",
    "features.items.flashcards.body": "በጥቂት ሰከንዶች ውስጥ የጥያቄና መልስ ካርዶችን ያዘጋጁ፤ ከዚያ ይገልብጡ፣ ኮከብ ያድርጉ እና ይከልሱ።",
    "features.items.quizzes.title": "ፈተናዎች ከማብራሪያ ጋር",
    "features.items.language.body": "Gobezን በእንግሊዝኛ ወይም በአማርኛ ይጠቀሙ፤ ፍላሽ ካርዶች፣ ፈተናዎች እና መልሶችም በመረጡት ቋንቋ ይዘጋጁልዎታል። ብሩህ እና ጨለማ ገጽታዎችም አሉት።",
    "steps.items.generate.body": "በአንድ ጠቅታ ማጠቃለያ፣ ፍላሽ ካርዶች ወይም ፈተና ያዘጋጁ፣ ወይም ጥያቄ መጠየቅ ይጀምሩ።",
    "steps.items.practice.title": "ይለማመዱ እና ይሻሻሉ",
    "steps.items.practice.body": "ካርዶችዎን ይከልሱ፣ ፈተናዎችን ይውሰዱ እና እድገትዎን በዳሽቦርዱ ላይ ይከታተሉ።",
    "library.body": "ለሁለተኛ ደረጃ ትምህርት ቤት ባዮሎጂ፣ ኬሚስትሪ፣ ፊዚክስ፣ ሒሳብ እና የኢትዮጵያ ታሪክ፤ ለዩኒቨርሲቲ ፕሮግራሚንግ፣ ካልኩለስ፣ ስታቲስቲክስ እና ሌሎችም፤ እንዲሁም የጥናት ክህሎቶች እና የገንዘብ አያያዝ መሰረታዊ ነገሮች። እያንዳንዱ ርዕስ ማስታወሻ፣ ፍላሽ ካርዶች እና ፈተና አለው።",
  },
  "legal": {
    "privacy.sections.store.body": "የተጠቃሚ ስምዎን፣ የኢሜይል አድራሻዎን እና በደህንነት የተመሰጠረ የይለፍ ቃልዎን፤ የጫኗቸውን ሰነዶች እና ከነሱ የወጣውን ጽሑፍ፤ እንዲሁም ያዘጋጇቸውን ፍላሽ ካርዶች፣ ፈተናዎች፣ ማጠቃለያዎች፣ የውይይት መልዕክቶች እና የጥናት እድገትዎን እናከማቻለን።",
    "privacy.sections.where.body": "የመለያ እና የጥናት መረጃዎች በMongoDB Atlas ዳታቤዝ ውስጥ ይቀመጣሉ። የጫኗቸው ፋይሎች በVercel Blob ማከማቻ ውስጥ በማይገመቱ ረጅም አድራሻዎች ይቀመጣሉ፤ የፋይሉን ትክክለኛ አድራሻ የሚያውቅ ሰው ሊከፍተው ስለሚችል፣ ሰነዱ ሚስጥራዊ ከሆነ አድራሻውን አያጋሩ።",
    "privacy.sections.ai.body": "ፍላሽ ካርዶችን፣ ፈተናዎችን፣ ማጠቃለያዎችን እና የውይይት መልሶችን ለማዘጋጀት ከሰነድዎ የሚመለከተው ጽሑፍ ወደ Google Gemini API ይላካል። Gobez በአሁኑ ጊዜ የGeminiን ነጻ አገልግሎት ስለሚጠቀም፣ Google የተላከውን ይዘት ምርቶቹን ለማሻሻል ሊጠቀምበት ይችላል። እባክዎ ሚስጥራዊ የግል መረጃ የያዙ ሰነዶችን አይጫኑ።",
    "privacy.sections.deleting.body": "ማንኛውንም ሰነድ በማንኛውም ጊዜ መሰረዝ ይችላሉ፤ ይህም ፋይሉን እና ከሱ የተዘጋጁትን ነገሮች ሁሉ ይሰርዛል። ሙሉ መለያዎን ከመገለጫ ገጽዎ መሰረዝ ይችላሉ፤ ይህም መለያዎን፣ ሁሉንም የጥናት መረጃዎን እና የጫኗቸውን ፋይሎች ለዘለቄታው ያስወግዳል።",
  },
}

# Reviewed for M3 (spaced repetition)
FIXES_M3 = {
  "common": {
    "nav.review": "ክለሳ",
    "nav.reviewDue": "{{count}} ካርዶች ለክለሳ ዝግጁ",
  },
  "review": {
    "description": "ለዛሬ የደረሱ ካርዶች። እያንዳንዱን ምን ያህል እንዳስታወሱት ይምረጡ — Gobez ቀጣዩን ክለሳ ያዘጋጅልዎታል።",
    "remaining": "{{due}} የደረሱ · {{new}} አዲስ",
    "state.learning": "በመማር ላይ",
    "state.relearning": "እንደገና በመማር ላይ",
    "showAnswer": "መልሱን አሳይ",
    "ratingsLabel": "ምን ያህል አስታወሱት?",
    "exit": "ክለሳውን ጨርስ",
    "empty.description": "አሁን የደረሰ ካርድ የለም።",
    "empty.nextDue": "ቀጣዩ ክለሳ {{time}}።",
    "empty.library": "ቤተ መጻሕፍቱን ያስሱ",
    "summary.continue": "ክለሳውን ይቀጥሉ",
    "summary.dashboard": "ወደ ዳሽቦርድ ይመለሱ",
    "summary.nextDue": "ቀጣዩ ክለሳ {{time}}",
  },
  "dashboard": {
    "stats.documentsHint": "PDFዎች እና የቤተ መጻሕፍት ርዕሶች",
    "review.title": "የዛሬ ክለሳ",
    "review.readyNone": "ለአሁን ሁሉንም ጨርሰዋል",
    "review.noCards": "ዕለታዊ ክለሳዎን ይጀምሩ",
    "review.breakdown": "{{due}} የደረሱ · {{new}} አዲስ",
    "review.start": "ክለሳ ይጀምሩ",
    "review.browseLibrary": "የተዘጋጀ ርዕስ ያክሉ",
    "review.streak_one": "{{count}} ቀን ተከታታይ ክለሳ",
    "review.streak_other": "{{count}} ቀናት ተከታታይ ክለሳ",
    "review.reviewedToday_one": "ዛሬ {{count}} ካርድ ተከልሷል",
    "review.reviewedToday_other": "ዛሬ {{count}} ካርዶች ተከልሰዋል",
    "review.retention": "{{percent}}% ያስታወሱት (30 ቀናት)",
  },
  "flashcards": {
    "deck.name": "የ{{date}} ስብስብ",
    "deck.nameNumbered": "የ{{date}} ስብስብ ({{n}})",
    "deck.cards_one": "{{count}} ካርድ",
    "deck.due": "{{count}} የደረሱ",
    "deck.caughtUp": "ሁሉንም ጨርሰዋል",
    "deck.nextReview": "ቀጣዩ ክለሳ {{time}}",
    "deck.review": "ክለሳ ({{count}})",
    "deck.studyNew": "አዲስ ካርዶችን ያጥኑ",
    "deck.studied": "የተጠኑ",
    "deck.studiedLabel": "{{percent}}% ካርዶች ተጠንተዋል",
    "deck.menuLabel": "ለ{{title}} የሚደረጉ ድርጊቶች",
    "list.reviewAll": "ሁሉንም ይከልሱ ({{count}})",
    "manager.title": "የፍላሽ ካርድ ስብስቦችዎ",
    "manager.count_one": "ለዚህ ሰነድ {{count}} ስብስብ",
    "manager.generate": "ፍላሽ ካርዶችን ፍጠር",
    "manager.generated": "ፍላሽ ካርዶች ተፈጥረዋል።",
    "manager.generateFailed": "ፍላሽ ካርዶችን መፍጠር አልተቻለም።",
    "manager.emptyDescription": "ከዚህ ሰነድ የፍላሽ ካርድ ስብስብ ይፍጠሩ፤ ከዚያ በክፍተት መደጋገም ይከልሱ።",
    "manager.deleteTitle": "የፍላሽ ካርድ ስብስቡን መሰረዝ ይፈልጋሉ?",
    "manager.deleteDescription": "በዚህ ስብስብ ውስጥ ያሉት ካርዶች በሙሉ እና የክለሳ ታሪካቸው ለዘለቄታው ይሰረዛሉ። ይህ ሊቀለበስ አይችልም።",
    "editor.description_one": "{{title}} · {{count}} ካርድ",
    "editor.questionPlaceholder": "ለምሳሌ፦ ትሬድ (thread) ከፕሮሰሱ ጋር የሚጋራው ምንድን ነው?",
    "editor.answerPlaceholder": "ለምሳሌ፦ ሜሞሪውን እና ክፍት ፋይሎቹን።",
    "editor.deleteConfirm": "ይህን ካርድ መሰረዝ ይፈልጋሉ?",
    "editor.empty": "ይህ ስብስብ ገና ካርድ የለውም። ከላይ አንድ ያክሉ።",
    "editor.done": "ጨርስ",
    "editor.status.due": "አሁን የደረሰ",
    "editor.status.scheduled": "{{time}} ይደርሳል",
    "browse.reviewDue": "የደረሱትን ይከልሱ ({{count}})",
  },
  "landing": {
    "features.items.flashcards.title": "ፍላሽ ካርዶች ከክፍተት መደጋገም ጋር",
    "features.items.flashcards.body": "በጥቂት ሰከንዶች ውስጥ የካርድ ስብስብ ያዘጋጁ፤ ከዚያ በየቀኑ ጥቂት ካርዶችን ይከልሱ። Gobez እያንዳንዱን ካርድ ሊረሱት ሲቃረቡ ያቀርብልዎታል።",
    "roadmap.items.mobile": "የአንድሮይድ እና የአይፎን መተግበሪያዎች",
  },
}
for _ns, _fixes in FIXES_M3.items():
    FIXES.setdefault(_ns, {}).update(_fixes)

# Written and reviewed for M4 (cited chat, saved summaries)
FIXES_M4 = {
  "chat": {
    "label": "ስለዚህ ሰነድ ውይይት",
    "title": "Gobezን ይጠይቁ",
    "subtitle": "መልሶቹ ከሰነድዎ የተወሰዱ ናቸው፤ የመጡበትንም ገጽ ያሳያሉ።",
    "clear": "ውይይቱን አጽዳ",
    "clearTitle": "ይህን ውይይት ማጽዳት ይፈልጋሉ?",
    "clearDescription": "ስለዚህ ሰነድ የቀረቡ ጥያቄዎችና መልሶች በሙሉ ይሰረዛሉ።",
    "cleared": "ውይይቱ ጸድቷል።",
    "empty.title": "ስለዚህ ሰነድ ማንኛውንም ነገር ይጠይቁ",
    "empty.description": "Gobez ከሰነድዎ ይመልሳል፤ እያንዳንዱን መልስ ከመጣበት ገጽ ጋር ያገናኛል።",
    "suggestions.label": "እነዚህን ይሞክሩ",
    "suggestions.summary": "ዋና ዋና ሐሳቦቹን አጠቃልሉልኝ",
    "suggestions.terms": "ማወቅ ያለብኝ ቁልፍ ቃላት የትኞቹ ናቸው?",
    "suggestions.quiz": "በ3 ጥያቄዎች ፈትኑኝ",
    "suggestions.simple": "በጣም ከባዱን ክፍል በቀላሉ አስረዱኝ",
    "input.label": "ስለዚህ ሰነድ ጥያቄ ይጠይቁ",
    "input.placeholder": "ጥያቄዎን ይጻፉ…",
    "input.hint": "ለመላክ Enter · ለአዲስ መስመር Shift+Enter",
    "send": "ላክ",
    "stop": "መመለሱን አቁም",
    "retry": "እንደገና ይሞክሩ",
    "regenerate": "አዲስ መልስ ጻፍ",
    "copy": "መልሱን ቅዳ",
    "copied": "ተቀድቷል",
    "you": "እርስዎ፦",
    "gobez": "የGobez መልስ፦",
    "thinking": "Gobez ሰነድዎን በማንበብ ላይ ነው…",
    "loading": "የውይይት ታሪክ በመጫን ላይ",
    "loadError": "ይህን ውይይት መጫን አልተቻለም",
    "error": "የሆነ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።",
    "sources.title": "ምንጮች",
    "sources.page": "ገጽ {{page}}",
    "sources.openPage": "በገጽ {{page}} ያለውን ምንጭ አሳይ",
    "sources.openSource": "ምንጭ {{n}}ን አሳይ",
    "sources.fromPage": "ከገጽ {{page}}",
    "sources.fromSource": "ምንጭ {{n}}",
    "sources.showPage": "ገጽ {{page}}ን ክፈት",
    "sources.close": "ምንጩን ዝጋ",
    "sources.cardLabel": "ከምንጩ የተወሰደ ጥቅስ",
    "sources.noQuote": "Gobez ይህን የሰነድዎን ክፍል ተጠቅሟል።",
  },
  "tools": {
    "dismiss": "{{title}} ዝጋ",
    "summary.title": "ማጠቃለያ",
    "summary.description": "የሰነዱ አጭር ማጠቃለያ ከዋና ዋና ሐሳቦቹ ጋር። ለሚቀጥለው ጊዜ እዚህ ይቀመጣል።",
    "summary.action": "አጠቃልል",
    "summary.again": "እንደገና አጠቃልል",
    "summary.generating": "በማጠቃለል ላይ…",
    "summary.done": "ማጠቃለያው ዝግጁ ነው።",
    "summary.failed": "ይህን ሰነድ ማጠቃለል አልተቻለም።",
    "summary.resultTitle": "ማጠቃለያ",
    "summary.saved": "{{time}} ተቀምጧል",
    "explain.title": "የጽንሰ-ሐሳብ ማብራሪያ",
    "explain.description": "ከሰነዱ አንድ ርዕስ ይጥቀሱ፤ ከምሳሌ ጋር ግልጽ ማብራሪያ ያገኛሉ።",
    "explain.label": "የሚብራራው ጽንሰ-ሐሳብ",
    "explain.placeholder": "ለምሳሌ፦ context switching",
    "explain.action": "አብራራ",
    "explain.generating": "በማብራራት ላይ…",
    "explain.failed": "ያንን ጽንሰ-ሐሳብ ማብራራት አልተቻለም።",
    "explain.resultTitle": "ማብራሪያ፦ {{concept}}",
  },
}
FIXES_M4["document"] = {
    "loading": "ሰነዱ በመጫን ላይ",
    "tabs.chat": "AI ውይይት",
    "tabs.quizzes": "የልምምድ ፈተናዎች",
    "meta.uploaded": "የተጫነበት ቀን፦ {{date}}",
    "notices.fileUnavailable": "ዋናው ፋይል ከአሁን በኋላ አይገኝም፤ ነገር ግን በጽሑፉ ላይ AI መሣሪያዎችን አሁንም መጠቀም ይችላሉ።",
    "notices.noText": "ከዚህ PDF ምንም ጽሑፍ ማውጣት አልተቻለም (የተቃኘ ምስል ሊሆን ይችላል)። ሰነዱን ማየት ይችላሉ፤ ነገር ግን ውይይት፣ ማጠቃለያ፣ ፍላሽ ካርዶች እና ፈተናዎች ሊመረጥ የሚችል ጽሑፍ ያለው PDF ያስፈልጋቸዋል።",
    "library.attribution": "በ<sourceLink>“{{title}}” ({{publisher}})</sourceLink> ላይ የተመሠረተ፣ {{license}}። ከዚህ ምንጭ በAI የተጻፈ ነው — ለፈተናዎ ወሳኝ የሆኑ እውነታዎችን ደግመው ያረጋግጡ።",
    "errors.loadTitle": "ይህን ሰነድ መጫን አልተቻለም",
    "viewer.pageInput": "ወደ ገጽ ሂድ",
    "viewer.pageOf": "ከ{{total}}",
    "viewer.fit": "ከስፋቱ ጋር አስማማ (አሁን {{percent}}%)",
    "viewer.open": "PDFን በአዲስ ትር ክፈት",
    "viewer.openShort": "PDF ክፈት",
    "viewer.loading": "PDF በመጫን ላይ…",
    "viewer.loadingProgress": "PDF በመጫን ላይ… {{percent}}%",
    "viewer.errorTitle": "ይህን PDF እዚህ ማሳየት አልተቻለም",
    "viewer.errorMessage": "አሳሽዎ በገጹ ውስጥ ሊያሳየው አልቻለም። ፋይሉን በቀጥታ መክፈት ይችላሉ።",
    "selection.toolbar": "ለተመረጠው ጽሑፍ የሚደረጉ ድርጊቶች",
    "selection.askLabel": "ስለተመረጠው ጽሑፍ Gobezን ይጠይቁ",
    "selection.explain": "አብራራ",
    "selection.explainLabel": "የተመረጠውን ጽሑፍ አብራራ",
    "prompts.ask": "ከሰነዱ ስለዚህ ክፍል፦\n\n“{{passage}}”\n\nጥያቄዬ፦ ",
    "prompts.explain": "ከሰነዱ የተወሰደውን ይህን ክፍል በቀላል አገላለጽ፣ ካስፈለገም በምሳሌ አስረዱኝ፦\n\n“{{passage}}”",
}

FIXES_M4["learn"] = {
    "loading": "ስብስቡ በመጫን ላይ",
    "error": "ይህን ስብስብ መጫን አልተቻለም።",
    "setup.intro": "ከ“አይቼው አላውቅም” ወደ “አውቀዋለሁ”፦ መጀመሪያ ትክክለኛውን መልስ ይምረጡ፤ ከዚያም ከትውስታዎ ይጻፉት። የሳቱት ሁሉ እስኪያውቁት ድረስ ተመልሶ ይመጣል።",
    "setup.answerWith": "በምን ይመልሳሉ?",
    "progress.exit": "ከመማሪያው ውጣ",
    "keyboardHelp": "አቋራጮች፦ 1–4 አማራጭ ይመርጣሉ፣ Enter ያረጋግጣል ወይም ይቀጥላል፣ Esc ይወጣል።",
    "checkpoint.learned_one": "ከ{{count}} ካርድ {{learned}} ተምረዋል",
    "checkpoint.learned_other": "ከ{{count}} ካርዶች {{learned}} ተምረዋል",
    "summary.title": "ስብስቡን ተምረዋል",
    "summary.gobezTitle": "Gobez! ሁሉንም ተምረዋል",
    "summary.learned_one": "{{count}} ካርድ ተምረዋል።",
    "summary.learned_other": "{{count}} ካርዶች ተምረዋል።",
    "summary.review": "የደረሱ ካርዶችን ይከልሱ",
    "saveFailed": "የአንድ ካርድ ውጤት ማስቀመጥ አልተቻለም። ግንኙነትዎን ያረጋግጡ።",
}
FIXES_M4.setdefault("flashcards", {})["deck.learn"] = "ተማር"

# Written and reviewed for M5 (quiz attempts)
FIXES_M4["quizzes"] = {
    "description": "ከሁሉም ሰነዶችዎ የፈጠሯቸው ፈተናዎች በሙሉ።",
    "loading": "ፈተናውን በመጫን ላይ",
    "error": "ፈተናዎችዎን መጫን አልተቻለም።",
    "empty.description": "የተማሩትን ለመፈተን ሰነድ ከፍተው በ«የልምምድ ፈተናዎች» ትር ፈተና ይፍጠሩ።",
    "delete.description": "“{{title}}” እና ሙከራዎቹ በሙሉ ለዘለቄታው ይሰረዛሉ።",
    "types.truefalse": "እውነት/ሐሰት",
    "card.created": "የተፈጠረበት፦ {{date}}",
    "card.untitled": "የ{{date}} ፈተና",
    "card.delete": "ፈተናውን ሰርዝ",
    "manager.title": "የእርስዎ ፈተናዎች",
    "manager.count_one": "ለዚህ ሰነድ {{count}} ፈተና",
    "manager.count_other": "ለዚህ ሰነድ {{count}} ፈተናዎች",
    "manager.emptyTitle": "ገና ምንም ፈተና የለም",
    "manager.emptyDescription": "በዚህ ሰነድ ራስዎን ይፈትኑ። ፈጣን ፈተና 10 የባለብዙ ምርጫ እና የእውነት/ሐሰት ጥያቄዎች አሉት፤ ወይም የራስዎን አማራጮች ይምረጡ።",
    "generate.quick": "ፈጣን ፈተና",
    "generate.title": "አዲስ ፈተና",
    "generate.description": "Gobez ጥያቄዎቹን ከዚህ ሰነድ ያዘጋጃል።",
    "generate.shortHint": "አጭር መልሶች በAI ይታረማሉ፤ ይህም የውይይት መልእክቶችን ይጠቀማል።",
    "generate.difficulty": "የክብደት ደረጃ",
    "generate.cost": "ከዕለታዊ የAI ፈጠራዎችዎ 1 ይጠቀማል።",
    "generate.submit_one": "{{count}} ጥያቄ ፍጠር",
    "generate.submit_other": "{{count}} ጥያቄዎችን ፍጠር",
    "generate.generating": "በመፍጠር ላይ…",
    "generate.success": "ፈተናዎ ዝግጁ ነው።",
    "generate.error": "ፈተና መፍጠር አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    "start.unfinishedDetail": "{{mode}} · ከ{{total}} {{answered}} ተመልሷል",
    "start.startedAgo": "የተጀመረው {{time}}",
    "start.chooseMode": "እንዴት መሥራት ይፈልጋሉ?",
    "start.orStartOver": "ወይም በሌላ ሁነታ እንደገና ይጀምሩ",
    "start.examDescription": "እስኪጨርሱ ድረስ ምንም ፍንጭ የለም። ከፈለጉ ሰዓት ቆጣሪ ያክሉ።",
    "start.timer": "ሰዓት ቆጣሪ",
    "start.timerOff": "የለም",
    "start.shortNote.practice": "አጭር መልሶች «አረጋግጥ»ን ሲጫኑ በAI ይታረማሉ (ለእያንዳንዱ ጥያቄ 1 የውይይት መልእክት)።",
    "start.shortNote.exam": "አጭር መልሶች ሲያስገቡ በAI ይታረማሉ (ለሙሉ ፈተናው 1 የውይይት መልእክት)።",
    "start.resumedOther": "ያልተጠናቀቀ የ{{mode}} ሙከራ ስላለዎት እሱን ከፍተናል።",
    "take.allQuizzes": "ሁሉም ፈተናዎች",
    "take.notFound": "ፈተናው አልተገኘም",
    "take.attemptNotFoundHint": "ከፈተናው ጋር ተሰርዞ ሊሆን ይችላል።",
    "take.loadError": "ይህን ፈተና መጫን አልተቻለም",
    "take.noQuestions": "ይህ ፈተና ምንም ጥያቄ የለውም።",
    "take.answered": "ከ{{total}} {{done}} ተመልሷል",
    "take.shortPlaceholder": "መልስዎን ይጻፉ…",
    "take.srYourWrongOption": "(የእርስዎ መልስ፣ ስህተት)",
    "take.check": "አረጋግጥ",
    "take.previous": "ቀዳሚ",
    "take.submit": "አስገባ",
    "take.submitExam": "ፈተናውን አስገባ",
    "take.finishPractice": "አሁን ጨርስ",
    "save.saving": "በማስቀመጥ ላይ…",
    "submit.title": "ፈተናውን ማስገባት ይፈልጋሉ?",
    "submit.practiceTitle": "ልምምዱን መጨረስ ይፈልጋሉ?",
    "submit.unsaved_one": "{{count}} መልስ ማስቀመጥ አልተቻለም። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
    "submit.unsaved_other": "{{count}} መልሶችን ማስቀመጥ አልተቻለም። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
    "explain.action": "ስህተቴን አብራሩልኝ",
    "explain.loading": "Gobez በማብራራት ላይ ነው…",
    "explain.hint": "Gobez ከሰነድዎ ያብራራል። 1 የውይይት መልእክት ይጠቀማል።",
    "explain.error": "ይህን ማብራራት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    "summary.title": "ፈተናው ተጠናቋል",
    "summary.message.keepGoing": "ይቀጥሉበት፦ ከታች ያሉትን ማብራሪያዎች ይመልከቱና እንደገና ይሞክሩ።",
    "summary.examTimed_one": "ፈተና · የ{{count}} ደቂቃ ሰዓት ቆጣሪ",
    "summary.examTimed_other": "ፈተና · የ{{count}} ደቂቃ ሰዓት ቆጣሪ",
    "summary.partial_other": "{{count}} ከፊል ትክክል",
    "cards.make_one": "ካመለጠው {{count}} ጥያቄ ፍላሽ ካርድ ፍጠር",
    "cards.make_other": "ካመለጡት {{count}} ጥያቄዎች ፍላሽ ካርዶችን ፍጠር",
    "cards.added_one": "{{count}} ካርድ ወደ ስብስብዎ ታክሏል።",
    "cards.added_other": "{{count}} ካርዶች ወደ ስብስብዎ ታክለዋል።",
    "cards.alreadyAdded": "እነዚህ ጥያቄዎች ቀድሞውኑ በስብስብዎ ውስጥ አሉ።",
    "cards.open": "ስብስቡን ክፈት",
    "results.notFoundHint": "ይህ ፈተና ወይም ሙከራ ተሰርዞ ሊሆን ይችላል።",
    "results.emptyDescription": "ውጤትዎን እዚህ ለማየት የዚህን ፈተና አንድ ሙከራ ይጨርሱ።",
}

for _ns, _fixes in FIXES_M4.items():
    FIXES.setdefault(_ns, {}).update(_fixes)

# Glossary normalisation applied to every Amharic string
GLOSSARY = [
  (r"ፍላሽካርድ", "ፍላሽ ካርድ"),
  (r"ኪዊዝ \(quiz\)", "ፈተና"),
  (r"ኪዊዞች", "ፈተናዎች"),
  (r"ኪዊዝ", "ፈተና"),
  (r"ላይብረሪ", "ቤተ መጻሕፍት"),
  (r"ቤተ-መጽሐፍት|ቤተ መጽሐፍት|ቤተ-መጻሕፍት", "ቤተ መጻሕፍት"),
  (r"\bflashcards\b", "ፍላሽ ካርዶች"),
  (r"\bflashcard\b", "ፍላሽ ካርድ"),
  (r"ይዮሎጂ", "ባዮሎጂ"),
]

# Anything outside Ethiopic, Latin, digits, whitespace and common punctuation is a model glitch
ALLOWED = re.compile(r"[ሀ-᎟ⶀ-⷟꬀-꬯ A-Za-z0-9\s.,;:!?'\"“”‘’«»()\[\]{}<>/\\@#%&*+=|_~^`$€£–—…·•©፡።፣፤፥፦፧፨-]")

def flat(d, p=""):
    out = {}
    for k, v in d.items():
        kk = f"{p}.{k}" if p else k
        if isinstance(v, dict): out.update(flat(v, kk))
        else: out[kk] = v
    return out

def unflat(f):
    out = {}
    for k, v in f.items():
        node = out
        parts = k.split(".")
        for part in parts[:-1]: node = node.setdefault(part, {})
        node[parts[-1]] = v
    return out

def placeholders(s): return sorted(re.findall(r"{{\s*[\w.]+\s*}}|</?\d+>", s))

# Each override was written for a specific English text; warn when that English changes
SNAPSHOT = "scripts/amharic-fixes-english.json"
snapshot = json.load(open(SNAPSHOT)) if os.path.exists(SNAPSHOT) else {}

problems = 0
for path in sorted(glob.glob("src/locales/am/*.json")):
    ns = os.path.basename(path)[:-5]
    en = flat(json.load(open(f"src/locales/en/{ns}.json")))
    am = flat(json.load(open(path)))
    for k, v in FIXES.get(ns, {}).items():
        if k not in en:
            print(f"  note: override {ns}:{k} no longer has an English key (removed or renamed); skipped")
            continue
        key = f"{ns}:{k}"
        if key in snapshot and snapshot[key] != en[k]:
            print(f"  stale override {key}: English changed to {en[k]!r} — update FIXES"); problems += 1
            continue
        snapshot[key] = en[k]
        am[k] = v
    for k, v in am.items():
        v = v.strip() + (' ' if en.get(k, '').endswith(' ') else '')  # keep a trailing space the English has
        for pat, rep in GLOSSARY: v = re.sub(pat, rep, v)
        am[k] = v
        bad = [c for c in v if not ALLOWED.match(c) and c not in en.get(k, "")]  # symbols from the English (⌘, ←) are fine
        if bad: print(f"  foreign characters in {ns}:{k}: {bad}"); problems += 1
        if placeholders(v) != placeholders(en.get(k, "")): print(f"  placeholder mismatch {ns}:{k}"); problems += 1
    ordered = {k: am.get(k, en[k]) for k in en}
    json.dump(unflat(ordered), open(path, "w"), ensure_ascii=False, indent=2)
    open(path, "a").write("\n")
json.dump(snapshot, open(SNAPSHOT, "w"), ensure_ascii=False, indent=2, sort_keys=True)
print("problems:", problems)
