/*
 * University departments for the national exit exam picker. `key` is what's saved on the
 * profile (examDepartment), so keep keys stable; names can change. Amharic names are drafts for
 * review. Add departments freely; the picker groups them by `field`.
 */
export const FIELDS = ["health", "engineering", "business", "natural", "social", "agriculture", "education", "law"];

export const DEPARTMENTS = [
  { key: "nursing", field: "health", en: "Nursing", am: "ነርሲንግ" },
  { key: "midwifery", field: "health", en: "Midwifery", am: "ሚድዋይፈሪ" },
  { key: "public-health", field: "health", en: "Public Health", am: "የሕብረተሰብ ጤና" },
  { key: "pharmacy", field: "health", en: "Pharmacy", am: "ፋርማሲ" },
  { key: "medical-laboratory-science", field: "health", en: "Medical Laboratory Science", am: "ሜዲካል ላቦራቶሪ ሳይንስ" },
  { key: "anesthesia", field: "health", en: "Anesthesia", am: "አኔስቴዥያ" },
  { key: "medicine", field: "health", en: "Medicine", am: "ሕክምና" },
  { key: "environmental-health", field: "health", en: "Environmental Health", am: "የአካባቢ ጤና" },
  { key: "health-informatics", field: "health", en: "Health Informatics", am: "ሄልዝ ኢንፎርማቲክስ" },

  { key: "civil-engineering", field: "engineering", en: "Civil Engineering", am: "ሲቪል ምህንድስና" },
  { key: "mechanical-engineering", field: "engineering", en: "Mechanical Engineering", am: "ሜካኒካል ምህንድስና" },
  { key: "electrical-computer-engineering", field: "engineering", en: "Electrical and Computer Engineering", am: "ኤሌክትሪካልና ኮምፒውተር ምህንድስና" },
  { key: "chemical-engineering", field: "engineering", en: "Chemical Engineering", am: "ኬሚካል ምህንድስና" },
  { key: "software-engineering", field: "engineering", en: "Software Engineering", am: "ሶፍትዌር ምህንድስና" },
  { key: "architecture", field: "engineering", en: "Architecture", am: "አርክቴክቸር" },
  { key: "water-resources-engineering", field: "engineering", en: "Water Resources Engineering", am: "የውሃ ሀብት ምህንድስና" },
  { key: "construction-technology-management", field: "engineering", en: "Construction Technology and Management", am: "የኮንስትራክሽን ቴክኖሎጂና ማኔጅመንት" },

  { key: "accounting-finance", field: "business", en: "Accounting and Finance", am: "አካውንቲንግና ፋይናንስ" },
  { key: "management", field: "business", en: "Management", am: "ማኔጅመንት" },
  { key: "economics", field: "business", en: "Economics", am: "ኢኮኖሚክስ" },
  { key: "marketing-management", field: "business", en: "Marketing Management", am: "ማርኬቲንግ ማኔጅመንት" },
  { key: "logistics-supply-chain", field: "business", en: "Logistics and Supply Chain Management", am: "ሎጂስቲክስና የአቅርቦት ሰንሰለት ማኔጅመንት" },
  { key: "hotel-tourism-management", field: "business", en: "Hotel and Tourism Management", am: "ሆቴልና ቱሪዝም ማኔጅመንት" },

  { key: "computer-science", field: "natural", en: "Computer Science", am: "ኮምፒውተር ሳይንስ" },
  { key: "information-technology", field: "natural", en: "Information Technology", am: "ኢንፎርሜሽን ቴክኖሎጂ" },
  { key: "information-systems", field: "natural", en: "Information Systems", am: "ኢንፎርሜሽን ሲስተምስ" },
  { key: "mathematics", field: "natural", en: "Mathematics", am: "ሂሳብ" },
  { key: "statistics", field: "natural", en: "Statistics", am: "ስታትስቲክስ" },
  { key: "physics", field: "natural", en: "Physics", am: "ፊዚክስ" },
  { key: "chemistry", field: "natural", en: "Chemistry", am: "ኬሚስትሪ" },
  { key: "biology", field: "natural", en: "Biology", am: "ባዮሎጂ" },
  { key: "geology", field: "natural", en: "Geology", am: "ጂኦሎጂ" },
  { key: "sport-science", field: "natural", en: "Sport Science", am: "ስፖርት ሳይንስ" },

  { key: "sociology", field: "social", en: "Sociology", am: "ሶሺዮሎጂ" },
  { key: "psychology", field: "social", en: "Psychology", am: "ሳይኮሎጂ" },
  { key: "social-work", field: "social", en: "Social Work", am: "ሶሻል ወርክ" },
  { key: "geography-environmental-studies", field: "social", en: "Geography and Environmental Studies", am: "ጂኦግራፊና የአካባቢ ጥናት" },
  { key: "history-heritage-management", field: "social", en: "History and Heritage Management", am: "ታሪክና ቅርስ አስተዳደር" },
  { key: "english-language-literature", field: "social", en: "English Language and Literature", am: "እንግሊዝኛ ቋንቋና ሥነ ጽሑፍ" },
  { key: "amharic-language-literature", field: "social", en: "Amharic Language and Literature", am: "አማርኛ ቋንቋና ሥነ ጽሑፍ" },
  { key: "journalism-communication", field: "social", en: "Journalism and Communication", am: "ጋዜጠኝነትና ኮሙኒኬሽን" },
  { key: "civics-ethical-studies", field: "social", en: "Civics and Ethical Studies", am: "ሥነ ዜጋና ሥነ ምግባር" },
  { key: "public-administration", field: "social", en: "Public Administration and Development Management", am: "የሕዝብ አስተዳደርና ልማት ማኔጅመንት" },
  { key: "political-science", field: "social", en: "Political Science and International Relations", am: "ፖለቲካል ሳይንስና ዓለም አቀፍ ግንኙነት" },

  { key: "plant-science", field: "agriculture", en: "Plant Science", am: "የዕፅዋት ሳይንስ" },
  { key: "animal-science", field: "agriculture", en: "Animal Science", am: "የእንስሳት ሳይንስ" },
  { key: "agricultural-economics", field: "agriculture", en: "Agricultural Economics", am: "የግብርና ኢኮኖሚክስ" },
  { key: "natural-resource-management", field: "agriculture", en: "Natural Resource Management", am: "የተፈጥሮ ሀብት አስተዳደር" },
  { key: "rural-development", field: "agriculture", en: "Rural Development and Agricultural Extension", am: "የገጠር ልማትና የግብርና ኤክስቴንሽን" },
  { key: "veterinary-medicine", field: "agriculture", en: "Veterinary Medicine", am: "የእንስሳት ሕክምና" },

  { key: "educational-planning-management", field: "education", en: "Educational Planning and Management", am: "የትምህርት እቅድና አስተዳደር" },
  { key: "special-needs-education", field: "education", en: "Special Needs and Inclusive Education", am: "ልዩ ፍላጎትና አካታች ትምህርት" },
  { key: "early-childhood-education", field: "education", en: "Early Childhood Care and Education", am: "የቅድመ ልጅነት እንክብካቤና ትምህርት" },

  { key: "law", field: "law", en: "Law", am: "ሕግ" },
];

export const departmentName = (key, lang) => {
  const department = DEPARTMENTS.find((d) => d.key === key);
  return department ? (lang === "am" ? department.am : department.en) : null;
};
