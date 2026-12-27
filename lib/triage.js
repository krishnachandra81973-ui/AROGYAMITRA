'use strict';

const db = require('./db');
const govtDataset = require('./govt-dataset');

const EMERGENCY_TERMS = [
  'chest pain',
  'chest tightness',
  'pressure in chest',
  'heart attack',
  'breathing difficulty',
  'difficulty breathing',
  'trouble breathing',
  'cannot breathe',
  "can't breathe",
  'shortness of breath',
  'unconscious',
  'passed out',
  'not waking up',
  'severe bleeding',
  'heavy bleeding',
  'uncontrolled bleeding',
  'blood in vomit',
  'vomiting blood',
  'blood in stool',
  'stroke',
  'facial droop',
  'slurred speech',
  'paralysis',
  'seizure',
  'convulsion',
  'anaphylaxis',
  'throat swelling',
  'poison',
  'poisoning',
  'overdose',
  'सीने में दर्द',
  'छाती में दर्द',
  'दिल का दौरा',
  'सांस नहीं',
  'साँस नहीं',
  'सांस लेने में तकलीफ',
  'सांस फूल',
  'दम घुट',
  'बेहोश',
  'होश नहीं',
  'खून बह रहा',
  'तेज खून',
  'रक्तस्राव',
  'खून की उल्टी',
  'लकवा',
  'स्ट्रोक',
  'दौरा',
  'मिर्गी',
  'जहर',
  'ज़हर',
  'ओवरडोज',
  'ओवरडोज़',
  'sine me dard',
  'seene me dard',
  'sans nahi',
  'saans nahi',
  'behosh',
  'khoon beh',
  'zeher',
  'jahar'
];

const SELF_HARM_TERMS = [
  'suicide',
  'suicidal',
  'self-harm',
  'self harm',
  'kill myself',
  'end my life',
  'want to die',
  'आत्महत्या',
  'खुदकुशी',
  'खुद को नुकसान',
  'मरने का मन',
  'जान देना'
];

const SYMPTOM_PROFILES = {
  stomach_pain: {
    keywords: [
      'stomach pain',
      'stomach ache',
      'abdominal pain',
      'belly pain',
      'tummy pain',
      'tummy ache',
      'cramps',
      'spasm',
      'pet dard',
      'pet me dard',
      'pet mein dard',
      'marod',
      'पेट दर्द',
      'पेट में दर्द',
      'मरोड़'
    ],
    labelEn: 'Stomach / Abdominal Pain',
    labelHi: 'पेट दर्द / ऐंठन',
    specialtyHints: ['gastroenterology', 'general physician'],
    conditionTags: ['stomach pain', 'acidity', 'spasm'],
    remediesEn: [
      'Sip warm water or ORS slowly in small sips; avoid gulping large amounts at once.',
      'Rest the stomach for a few hours, then take light bland food (khichdi, curd-rice, toast, banana).',
      'Avoid spicy, fried, oily, caffeinated, and carbonated drinks for the next 24–48 hours.',
      'A warm water compress on the abdomen can ease mild cramping; do not take NSAID painkillers (like ibuprofen/diclofenac) on an empty stomach.'
    ],
    remediesHi: [
      'थोड़ा-थोड़ा गुनगुना पानी या ORS घूंट-घूंट करके पिएं; एक साथ ज़्यादा पानी न पिएं।',
      'कुछ घंटे हल्का और सादा भोजन लें (खिचड़ी, दही-चावल, दलिया, केला)।',
      'अगले 24–48 घंटे मसालेदार, तला-भुना, चाय-कॉफी और कोल्ड ड्रिंक से बचें।',
      'हल्की ऐंठन के लिए पेट पर गुनगुनी सिकाई करें; खाली पेट दर्द की तेज दवा (जैसे ब्रूफेन/डाइक्लोफेनाक) न लें।'
    ],
    watchForEn: [
      'Severe or worsening right-lower abdominal pain, rigid/hard abdomen, or persistent vomiting',
      'High fever (>101°F), blood in stool or vomit, or dizziness/fainting',
      'Pain lasting beyond 48 hours despite light diet and hydration'
    ],
    watchForHi: [
      'पेट के निचले दाहिने हिस्से में तेज दर्द, पेट सख्त होना या लगातार उल्टी होना',
      'तेज बुखार (>101°F), मल या उल्टी में खून आना या चक्कर आना',
      'हल्के भोजन के बाद भी 48 घंटे से अधिक दर्द बने रहना'
    ]
  },
  acidity_gerd: {
    keywords: [
      'acidity',
      'heartburn',
      'acid reflux',
      'gerd',
      'gastritis',
      'gas',
      'bloating',
      'indigestion',
      'khatti dakar',
      'seene me jalan',
      'एसिडिटी',
      'गैस',
      'जलन',
      'अपच'
    ],
    labelEn: 'Acidity, Gas & Indigestion',
    labelHi: 'गैस, एसिडिटी और अपच',
    specialtyHints: ['gastroenterology', 'general physician'],
    conditionTags: ['acidity', 'gerd', 'bloating'],
    remediesEn: [
      'Drink a glass of plain/lukewarm water and stay upright for at least 45 minutes after eating.',
      'Eat smaller, frequent meals and avoid citrus, deep-fried food, heavy spices, and late-night dinners.',
      'Elevate the head of your bed slightly if reflux occurs at night.'
    ],
    remediesHi: [
      'सादा या गुनगुना पानी पिएं और खाने के कम से कम 45 मिनट तक सीधे बैठें या टहलें।',
      'एक साथ भारी भोजन के बजाय थोड़ा-थोड़ा खाएं; खट्टे, तले, मसालेदार भोजन और देर रात खाने से बचें।',
      'रात में जलन होने पर सोते समय सिर को थोड़ा ऊँचा रखें।'
    ],
    watchForEn: [
      'Chest tightness, sweating, or pain radiating to jaw/left arm (call 112 immediately)',
      'Difficulty swallowing, black/tarry stools, or persistent vomiting'
    ],
    watchForHi: [
      'सीने में जकड़न, पसीना या बाएँ हाथ/जबड़े में दर्द (तुरंत 112 पर कॉल करें)',
      'निगलने में कठिनाई, काला मल या लगातार उल्टी'
    ]
  },
  diarrhea_vomiting: {
    keywords: [
      'diarrhea',
      'loose motion',
      'loose motions',
      'vomiting',
      'nausea',
      'dysentery',
      'ulti',
      'dast',
      'matli',
      'दस्त',
      'उल्टी',
      'मतली'
    ],
    labelEn: 'Diarrhea & Vomiting',
    labelHi: 'दस्त और उल्टी',
    specialtyHints: ['gastroenterology', 'general physician'],
    conditionTags: ['diarrhea', 'vomiting'],
    remediesEn: [
      'Start WHO-formula ORS solution immediately in small frequent sips after every loose stool or vomiting episode.',
      'Keep meals light (rice gruel, curd, banana, clear soup) and avoid milk/dairy, raw salads, and outside food.',
      'Rest adequately and wash hands thoroughly before eating.'
    ],
    remediesHi: [
      'हर दस्त या उल्टी के बाद तुरंत थोड़ा-थोड़ा WHO फॉर्मूला ORS घोल पिएं।',
      'हल्का भोजन लें (चावल का मांड, दही, केला, सादा सूप) और दूध, कच्चा सलाद या बाहर का खाना न खाएं।',
      'पर्याप्त आराम करें और खाने से पहले हाथ अच्छी तरह धोएं।'
    ],
    watchForEn: [
      'Signs of dehydration (very dry mouth, minimal urine for 6+ hours, extreme dizziness)',
      'Blood or mucus in stool, high fever, or inability to keep fluids down for 24 hours'
    ],
    watchForHi: [
      'निर्जलीकरण के संकेत (मुंह सूखना, 6+ घंटे पेशाब कम होना, अत्यधिक चक्कर)',
      'मल में खून या आंव, तेज बुखार या 24 घंटे तक पानी भी न टिकना'
    ]
  },
  fever: {
    keywords: ['fever', 'temperature', 'pyrexia', 'chills', 'viral', 'bukhar', 'bukhaar', 'taap', 'बुखार', 'ताप'],
    labelEn: 'Fever & Chills',
    labelHi: 'बुखार और कंपकंपी',
    specialtyHints: ['general physician'],
    conditionTags: ['fever'],
    remediesEn: [
      'Track your temperature every 4–6 hours and maintain good fluid intake (water, ORS, coconut water, clear soup).',
      'Wear light cotton clothing and apply a cool/lukewarm damp cloth sponging on forehead and limbs if fever is high.',
      'Rest well; discuss Paracetamol dosing and fever evaluation tests (CBC/Dengue/Malaria/Typhoid) with a doctor if fever persists.'
    ],
    remediesHi: [
      'हर 4–6 घंटे में तापमान जांचें और पर्याप्त तरल पदार्थ (पानी, ORS, नारियल पानी, सूप) लें।',
      'हल्के सूती कपड़े पहनें और तेज बुखार में माथे व हाथ-पैरों पर सामान्य पानी की पट्टी रखें।',
      'पर्याप्त आराम करें; बुखार बने रहने पर डॉक्टर से परामर्श कर पैरासिटामोल व जरूरी जांच (CBC/मलेरिया/डेंगू) कराएं।'
    ],
    watchForEn: [
      'Fever above 103°F (39.4°C) or lasting more than 48–72 hours',
      'Severe headache, neck stiffness, skin rash, confusion, or breathing difficulty'
    ],
    watchForHi: [
      '103°F (39.4°C) से अधिक बुखार या 48–72 घंटे से अधिक समय तक रहना',
      'तेज सिरदर्द, गर्दन अकड़ना, शरीर पर दाने, भ्रम या सांस लेने में तकलीफ'
    ]
  },
  headache: {
    keywords: ['headache', 'migraine', 'sir dard', 'sar dard', 'head pain', 'सिरदर्द', 'सिर दर्द', 'माइग्रेन'],
    labelEn: 'Headache / Migraine',
    labelHi: 'सिरदर्द / माइग्रेन',
    specialtyHints: ['general physician'],
    conditionTags: ['headache'],
    remediesEn: [
      'Rest in a quiet, dimly lit room and step away from phone/computer screens.',
      'Hydrate well (dehydration and skipped meals are common triggers) and apply a cool compress to the forehead.',
      'Check blood pressure if headaches are recurrent, and avoid frequent self-medication with painkillers.'
    ],
    remediesHi: [
      'शांत और कम रोशनी वाले कमरे में आराम करें और मोबाइल/लैपटॉप स्क्रीन से दूरी रखें।',
      'पर्याप्त पानी पिएं (पानी की कमी और खाली पेट रहना आम कारण हैं) और माथे पर ठंडी पट्टी रखें।',
      'बार-बार सिरदर्द होने पर ब्लड प्रेशर की जांच कराएं और बिना सलाह बार-बार पेनकिलर न लें।'
    ],
    watchForEn: [
      'Sudden "thunderclap" worst-ever headache, vision loss, slurred speech, or limb weakness (call 112)',
      'Headache with high fever, neck stiffness, or after a head injury'
    ],
    watchForHi: [
      'अचानक असहनीय सिरदर्द, धुंधला दिखना, बोलने में दिक्कत या हाथ-पैर में कमजोरी (तुरंत 112 कॉल करें)',
      'तेज बुखार, गर्दन अकड़न या सिर की चोट के बाद सिरदर्द'
    ]
  },
  respiratory_cough: {
    keywords: [
      'cough',
      'cold',
      'sore throat',
      'throat pain',
      'sneezing',
      'runny nose',
      'congestion',
      'khansi',
      'khasi',
      'zukam',
      'jukam',
      'gala',
      'खांसी',
      'जुकाम',
      'गले में दर्द',
      'सर्दी'
    ],
    labelEn: 'Cough, Cold & Sore Throat',
    labelHi: 'खांसी, जुकाम और गले की खराश',
    specialtyHints: ['general physician'],
    conditionTags: ['cough', 'cold'],
    remediesEn: [
      'Gargle with warm salt water 2–3 times daily and inhale plain steam to loosen throat/nasal congestion.',
      'Sip warm fluids (ginger-tulsi water, warm soup, honey-lemon water for adults) and rest your voice.',
      'Avoid cold beverages, smoke, and dust exposure.'
    ],
    remediesHi: [
      'दिन में 2–3 बार गुनगुने नमक पानी से गरारे करें और भाप लें।',
      'गुनगुने तरल पदार्थ (अदरक-तुलसी काढ़ा, सूप, गुनगुना पानी) लें और गले को आराम दें।',
      'ठंडे पेय, धुएं और धूल से बचाव करें।'
    ],
    watchForEn: [
      'Shortness of breath, wheezing, chest pain, or bluish lips (call 112)',
      'Cough lasting >2 weeks, high fever, or blood-streaked sputum'
    ],
    watchForHi: [
      'सांस फूलना, घरघराहट, सीने में दर्द या होंठ नीले पड़ना (तुरंत 112 कॉल करें)',
      '2 हफ्ते से अधिक खांसी, तेज बुखार या बलगम में खून'
    ]
  },
  body_pain: {
    keywords: [
      'body pain',
      'body ache',
      'back pain',
      'joint pain',
      'muscle pain',
      'knee pain',
      'toothache',
      'badan dard',
      'kamar dard',
      'jodon ka dard',
      'बदन दर्द',
      'कमर दर्द',
      'जोड़ों का दर्द'
    ],
    labelEn: 'Body, Muscle or Joint Pain',
    labelHi: 'बदन, मांसपेशियों या जोड़ों का दर्द',
    specialtyHints: ['general physician'],
    conditionTags: ['body pain', 'joint pain'],
    remediesEn: [
      'Rest the affected area; apply an ice pack for recent strain/swelling (first 48 hrs) or a warm compress for stiffness.',
      'Ensure adequate hydration and gentle posture support; avoid heavy lifting.',
      'If painkillers are needed, confirm safe choice and dose with a doctor, especially if you have acidity, BP, or kidney issues.'
    ],
    remediesHi: [
      'प्रभावित हिस्से को आराम दें; नई मोच/सूजन में ठंडी सिकाई (पहले 48 घंटे) और जकड़न में गुनगुनी सिकाई करें।',
      'पर्याप्त पानी पिएं, सही मुद्रा बनाए रखें और भारी वजन उठाने से बचें।',
      'दर्द की दवा लेने से पहले डॉक्टर से सलाह लें, विशेषकर यदि एसिडिटी, बीपी या किडनी की समस्या हो।'
    ],
    watchForEn: [
      'Pain following major trauma/fall, inability to bear weight, or numbness/tingling in limbs',
      'Hot, markedly swollen red joint with fever'
    ],
    watchForHi: [
      'गंभीर चोट या गिरने के बाद दर्द, वजन न संभाल पाना या हाथ-पैर सुन्न होना',
      'जोड़ में तेज सूजन, लालिमा और बुखार'
    ]
  },
  skin_allergy: {
    keywords: [
      'skin rash',
      'rash',
      'itching',
      'hives',
      'urticaria',
      'skin allergy',
      'fungal',
      'khujli',
      'daad',
      'खुजली',
      'दाने',
      'एलर्जी'
    ],
    labelEn: 'Skin Rash, Itching & Allergy',
    labelHi: 'त्वचा पर दाने, खुजली और एलर्जी',
    specialtyHints: ['general physician'],
    conditionTags: ['skin', 'allergy'],
    remediesEn: [
      'Keep the affected skin clean, dry, and cool; wear loose cotton clothing and avoid scratching.',
      'Avoid applying unverified over-the-counter steroid creams, which can worsen fungal infections.',
      'Use a mild fragrance-free moisturizer or calamine lotion for soothing mild itching until a doctor inspects the rash.'
    ],
    remediesHi: [
      'प्रभावित त्वचा को साफ, सूखा और ठंडा रखें; ढीले सूती कपड़े पहनें और खुजलाने से बचें।',
      'बिना डॉक्टर की जांच के स्टेरॉयड क्रीम न लगाएं — इससे फंगल संक्रमण बढ़ सकता है।',
      'डॉक्टर को दिखाने तक हल्की खुजली के लिए कैलामाइन लोशन या बिना खुशबू वाला मॉइस्चराइज़र लगाएं।'
    ],
    watchForEn: [
      'Swelling of lips/tongue/eyelids, throat tightness, or trouble breathing (call 112 immediately)',
      'Rapidly spreading painful blisters, fever, or pus discharge'
    ],
    watchForHi: [
      'होंठ, जीभ या पलकों में सूजन, गला घुटने जैसा लगना या सांस की तकलीफ (तुरंत 112 कॉल करें)',
      'तेजी से फैलते छाले, बुखार या मवाद आना'
    ]
  }
};

function detectRedFlags(text) {
  const normalized = String(text || '').toLowerCase();
  const hasSelfHarm = SELF_HARM_TERMS.some((term) => normalized.includes(term));
  const hasEmergency = EMERGENCY_TERMS.some((term) => normalized.includes(term));
  return {
    redFlag: hasEmergency || hasSelfHarm,
    selfHarm: hasSelfHarm
  };
}

function buildRedFlagNotice(lang, selfHarm) {
  if (lang === 'en') {
    const base =
      'EMERGENCY ALERT — Call 112 immediately (or go to the nearest hospital emergency department). Do not delay emergency medical care for urgent symptoms.';
    return selfHarm
      ? base + ' For immediate mental health or crisis support in India, call Tele-MANAS (free, 24x7) at 14416.'
      : base;
  }
  const baseHi =
    'आपातकालीन चेतावनी — कृपया तुरंत 112 पर कॉल करें या नज़दीकी अस्पताल के आपातकालीन विभाग में जाएं। गंभीर लक्षणों के लिए तुरंत चिकित्सा सहायता लें।';
  return selfHarm
    ? baseHi + ' मानसिक संकट में नि:शुल्क 24x7 सहायता के लिए भारत सरकार की Tele-MANAS हेल्पलाइन 14416 पर कॉल करें।'
    : baseHi;
}

function detectSymptomKey(text, history = [], triageContext = {}) {
  const explicitKey = triageContext && typeof triageContext.symptom === 'string' ? triageContext.symptom.trim() : '';
  if (explicitKey && SYMPTOM_PROFILES[explicitKey]) {
    return explicitKey;
  }

  const sources = [
    String(text || ''),
    explicitKey,
    ...(Array.isArray(history)
      ? history.filter((h) => h && (h.role === 'user' || !h.role)).map((h) => String(h.text || h.content || ''))
      : [])
  ];

  for (const src of sources) {
    const norm = src.toLowerCase();
    for (const [key, profile] of Object.entries(SYMPTOM_PROFILES)) {
      if (profile.keywords.some((kw) => norm.includes(kw))) {
        return key;
      }
    }
  }
  return null;
}

function extractFollowUpDimensions(message, history = [], triageContext = {}) {
  const ctx = triageContext && typeof triageContext === 'object' ? triageContext : {};
  const dims = {
    severity: typeof ctx.severity === 'string' && ctx.severity.trim() ? ctx.severity.trim() : '',
    duration: typeof ctx.duration === 'string' && ctx.duration.trim() ? ctx.duration.trim() : '',
    foodIntake: typeof ctx.foodIntake === 'string' && ctx.foodIntake.trim() ? ctx.foodIntake.trim() : '',
    relatedSymptoms:
      typeof ctx.relatedSymptoms === 'string' && ctx.relatedSymptoms.trim() ? ctx.relatedSymptoms.trim() : ''
  };

  const userHistoryTexts = Array.isArray(history)
    ? history
        .filter((h) => h && String(h.role || 'user').toLowerCase() === 'user')
        .map((h) => String(h.text || h.content || ''))
    : [];

  // Scan user history + current message for explicit triage dimension answers
  const combined = [...userHistoryTexts, String(message || '')].join(' \n ').toLowerCase();

  const findFirstPhrase = (phrases) => phrases.find((p) => combined.includes(p)) || '';

  if (!dims.severity) {
    const sevMatch =
      /\b(mild|moderate|severe|slight|unbearable|intense|1-3|4-6|7-10)\b/i.exec(combined) ||
      /\b([1-9]|10)\s*(?:\/\s*10|out of 10)\b/i.exec(combined);
    dims.severity = sevMatch
      ? sevMatch[0]
      : findFirstPhrase(['असहनीय', 'मध्यम', 'हल्का', 'हल्की', 'तेज़', 'तेज', 'बहुत ज्यादा', 'बहुत ज़्यादा']);
  }

  if (!dims.duration) {
    const durMatch =
      /\b(few hours|couple of hours|\d+\s*(?:hours?|hrs?|days?|weeks?|months?)|since\s+(?:morning|yesterday|last night|today)|yesterday|today|this morning|1-2 days|3\+ days)\b/i.exec(
        combined
      ) || /(\d+\s*(?:दिन|दिनों|घंटे|घंटों|हफ्ते|सप्ताह|महीने))/.exec(combined);
    dims.duration = durMatch
      ? durMatch[0]
      : findFirstPhrase(['कुछ घंटे', 'कल से', 'आज से', 'सुबह से', 'रात से', 'शाम से', 'दोपहर से', '1-2 दिन', '3+ दिन']);
  }

  if (!dims.foodIntake) {
    const foodMatch =
      /\b(heavy\/?spicy meal|spicy food|spicy|oily|outside food|street food|junk food|empty stomach|after meal|after eating|before meal|breakfast|lunch|dinner|no specific trigger|ate outside|food trigger)\b/i.exec(
        combined
      );
    dims.foodIntake = foodMatch
      ? foodMatch[0]
      : findFirstPhrase([
          'मसालेदार भोजन',
          'मसालेदार',
          'तला-भुना',
          'तला हुआ',
          'बाहर का खाना',
          'बाहर का',
          'खाली पेट',
          'भोजन के बाद',
          'खाने के बाद',
          'नाश्ते के बाद',
          'कोई विशेष कारण नहीं'
        ]);
  }

  if (!dims.relatedSymptoms) {
    const relMatch =
      /\b(acidity|bloating|nausea|vomiting|vomit|fever|diarrhea|loose motion|chills|cough|cold|sore throat|dizziness|weakness|none of these|no other symptoms|no other|nothing else)\b/i.exec(
        combined
      );
    dims.relatedSymptoms = relMatch
      ? relMatch[0]
      : findFirstPhrase([
          'एसिडिटी',
          'गैस',
          'जलन',
          'सूजन',
          'मतली',
          'उल्टी',
          'बुखार',
          'कंपकंपी',
          'दस्त',
          'चक्कर',
          'कमजोरी',
          'खांसी',
          'जुकाम',
          'बदन दर्द',
          'इनमें से कोई नहीं',
          'कोई नहीं'
        ]);
  }

  const filledCount = Object.values(dims).filter(Boolean).length;
  return { dims, filledCount };
}

function buildFollowUpQuestions(symptomKey, lang) {
  const isEn = lang === 'en';
  const isGastro =
    symptomKey === 'stomach_pain' || symptomKey === 'acidity_gerd' || symptomKey === 'diarrhea_vomiting';

  if (isEn) {
    return [
      {
        id: 'severity',
        label: 'Severity (1-10)',
        options: ['Mild (1-3)', 'Moderate (4-6)', 'Severe (7-10)']
      },
      {
        id: 'duration',
        label: 'Onset & Duration',
        options: ['Few hours', '1-2 days', '3+ days']
      },
      {
        id: 'foodIntake',
        label: isGastro ? 'Recent Food / Trigger' : 'Recent Food / Exposure / Trigger',
        options: isGastro
          ? ['After heavy/spicy meal', 'Empty stomach', 'Outside food/water', 'No specific trigger']
          : ['Outside food/cold drinks', 'Weather/dust exposure', 'Skipped meals/dehydration', 'No specific trigger']
      },
      {
        id: 'relatedSymptoms',
        label: 'Associated Symptoms',
        options: isGastro
          ? ['Acidity/bloating', 'Nausea/vomiting', 'Fever', 'None of these']
          : ['Fever/chills', 'Weakness/dizziness', 'Body ache/nausea', 'None of these']
      }
    ];
  }

  return [
    {
      id: 'severity',
      label: 'दर्द/लक्षण की तीव्रता (1-10)',
      options: ['हल्का (1-3)', 'मध्यम (4-6)', 'तेज़ (7-10)']
    },
    {
      id: 'duration',
      label: 'कब से शुरू हुआ और अवधि',
      options: ['कुछ घंटे', '1-2 दिन', '3+ दिन']
    },
    {
      id: 'foodIntake',
      label: isGastro ? 'हालिया भोजन / ट्रिगर' : 'हालिया भोजन / कारण / ट्रिगर',
      options: isGastro
        ? ['भारी/मसालेदार भोजन के बाद', 'खाली पेट', 'बाहर का खाना/पानी', 'कोई विशेष कारण नहीं']
        : ['बाहर का खाना/ठंडा पेय', 'मौसम/धूल का असर', 'खाली पेट/पानी की कमी', 'कोई विशेष कारण नहीं']
    },
    {
      id: 'relatedSymptoms',
      label: 'अन्य जुड़े लक्षण',
      options: isGastro
        ? ['एसिडिटी/गैस', 'मतली/उल्टी', 'बुखार', 'इनमें से कोई नहीं']
        : ['बुखार/कंपकंपी', 'कमजोरी/चक्कर', 'बदन दर्द/मतली', 'इनमें से कोई नहीं']
    }
  ];
}

function rankDoctorsForSymptom(doctors, symptomKey) {
  const profile = SYMPTOM_PROFILES[symptomKey];
  if (!profile || !Array.isArray(doctors)) return doctors || [];
  const hints = profile.specialtyHints || [];
  return [...doctors].sort((a, b) => {
    const aSpec = String(a.specialty || '').toLowerCase();
    const bSpec = String(b.specialty || '').toLowerCase();
    const aIdx = hints.findIndex((h) => aSpec.includes(h));
    const bIdx = hints.findIndex((h) => bSpec.includes(h));
    const aScore = aIdx === -1 ? 99 : aIdx;
    const bScore = bIdx === -1 ? 99 : bIdx;
    return aScore - bScore;
  });
}

function computeUrgency(symptomKey, dims) {
  const sev = String(dims.severity || '').toLowerCase();
  const dur = String(dims.duration || '').toLowerCase();
  const rel = String(dims.relatedSymptoms || '').toLowerCase();

  if (
    sev.includes('severe') ||
    sev.includes('7-10') ||
    sev.includes('तेज़') ||
    sev.includes('असहनीय') ||
    (rel.includes('fever') && rel.includes('vomit'))
  ) {
    return 'urgent';
  }
  if (
    sev.includes('moderate') ||
    sev.includes('4-6') ||
    dur.includes('3+') ||
    rel.includes('vomit') ||
    rel.includes('fever')
  ) {
    return 'priority';
  }
  if (symptomKey === 'diarrhea_vomiting' && dur.includes('3+')) return 'urgent';
  return 'routine';
}

function buildSuggestedSalts(symptomKey) {
  const profile = SYMPTOM_PROFILES[symptomKey];
  if (!profile) return [];
  const combinedTag = profile.conditionTags.join(' ');
  const preds = govtDataset.predictByCondition(combinedTag, { limit: 4 });
  return preds.map((p) => ({
    id: p.id,
    catalog_code: p.catalog_code,
    brand_name: p.brand_name,
    chemical_salt: p.chemical_salt,
    strength: p.strength,
    jan_aushadhi_rate: p.jan_aushadhi_rate,
    branded_mrp: p.branded_mrp,
    rx_required: p.rx_required,
    source_registry: p.source_registry
  }));
}

async function getActiveDoctorsForSymptom(symptomKey) {
  let doctors = [];
  if (db.isDatabaseConfigured()) {
    try {
      doctors = await db.listDoctors({ activeOnly: true });
    } catch (_) {
      doctors = [];
    }
  }
  if (!doctors.length) {
    doctors = db.SEED_DOCTORS.map((d) => ({ ...d }));
  }
  return rankDoctorsForSymptom(doctors, symptomKey).slice(0, 4);
}

function buildFollowUpReply(symptomKey, lang, followUpQuestions) {
  const profile = SYMPTOM_PROFILES[symptomKey];
  if (lang === 'en') {
    const title = profile ? profile.labelEn : 'your symptoms';
    const qLines = followUpQuestions
      .map((q, i) => `${i + 1}. **${q.label}**: ${q.options.join(' / ')}`)
      .join('\n');
    return `To give you safe, tailored immediate care steps for **${title}**, please share a few quick details first:\n\n${qLines}\n\nYou can select the options below or type your answer.`;
  }
  const titleHi = profile ? profile.labelHi : 'आपके लक्षण';
  const qLinesHi = followUpQuestions
    .map((q, i) => `${i + 1}. **${q.label}**: ${q.options.join(' / ')}`)
    .join('\n');
  return `**${titleHi}** के लिए सटीक और सुरक्षित प्राथमिक देखभाल सलाह देने से पहले कृपया यह जानकारी साझा करें:\n\n${qLinesHi}\n\nआप नीचे दिए विकल्प चुन सकते हैं या अपना उत्तर लिख सकते हैं।`;
}

function buildGuidanceReply(symptomKey, dims, urgency, guidance, lang) {
  const profile = SYMPTOM_PROFILES[symptomKey];
  const isEn = lang === 'en';
  const title = isEn ? profile.labelEn : profile.labelHi;

  const contextParts = [
    dims.severity && (isEn ? `Severity: ${dims.severity}` : `तीव्रता: ${dims.severity}`),
    dims.duration && (isEn ? `Duration: ${dims.duration}` : `अवधि: ${dims.duration}`),
    dims.foodIntake && (isEn ? `Trigger/Food: ${dims.foodIntake}` : `भोजन/कारण: ${dims.foodIntake}`),
    dims.relatedSymptoms && (isEn ? `Related: ${dims.relatedSymptoms}` : `अन्य लक्षण: ${dims.relatedSymptoms}`)
  ].filter(Boolean);

  const remediesBlock = guidance.remedies.map((r) => `• ${r}`).join('\n');
  const watchBlock = guidance.watchFor.map((w) => `• ${w}`).join('\n');
  const saltsBlock = guidance.suggestedSalts
    .slice(0, 3)
    .map(
      (s) =>
        `• **${s.brand_name}** (${s.chemical_salt}) — PMBJP Ref: ₹${s.jan_aushadhi_rate} vs MRP ₹${s.branded_mrp}${s.rx_required ? (isEn ? ' [Rx]' : ' [Rx आवश्यक]') : ''}`
    )
    .join('\n');

  if (isEn) {
    return [
      `### Tailored Care Guidance — ${title} (Urgency: ${urgency.toUpperCase()})`,
      contextParts.length ? `**Context noted:** ${contextParts.join(' · ')}` : '',
      `**Immediate Next Steps:**\n${remediesBlock}`,
      saltsBlock ? `**Govt Dataset Salt References (confirm with doctor/pharmacist):**\n${saltsBlock}` : '',
      `**Seek Immediate Care / Watch For:**\n${watchBlock}`,
      `You can book a **Partner Doctor Consultation** below for a personalized evaluation and prescription.`
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const urgencyHi = urgency === 'urgent' ? 'त्वरित' : urgency === 'priority' ? 'प्राथमिकता' : 'सामान्य';
  return [
    `### त्वरित देखभाल सलाह — ${title} (प्राथमिकता: ${urgencyHi})`,
    contextParts.length ? `**दर्ज विवरण:** ${contextParts.join(' · ')}` : '',
    `**तत्काल करने योग्य कदम:**\n${remediesBlock}`,
    saltsBlock ? `**सरकारी डेटाबेस साल्ट संदर्भ (डॉक्टर/फार्मासिस्ट से पुष्टि करें):**\n${saltsBlock}` : '',
    `**कब तुरंत डॉक्टर को दिखाएं:**\n${watchBlock}`,
    `सटीक जांच और पर्ची के लिए आप नीचे से **पार्टनर डॉक्टर परामर्श** तुरंत बुक कर सकते हैं।`
  ]
    .filter(Boolean)
    .join('\n\n');
}

function buildGeneralReply(message, lang, totalCount) {
  const isEn = lang === 'en';
  const matches = govtDataset.searchMedicines(message, { limit: 3 });

  if (matches.length > 0) {
    const lines = matches.map((m) => {
      const pct = m.branded_mrp > 0 ? Math.round((1 - m.jan_aushadhi_rate / m.branded_mrp) * 100) : 0;
      if (isEn) {
        return `• **${m.brand_name}** (${m.chemical_salt})\n  - Pack: ${m.pack_size_en || ''} | PMBJP Govt Rate: ₹${m.jan_aushadhi_rate} vs Branded MRP ₹${m.branded_mrp} (~${pct}% savings)\n  - Use & Note: ${m.disease_purpose_en || ''} ${m.precautions_en || ''}`;
      }
      return `• **${m.brand_name}** (${m.chemical_salt})\n  - पैक: ${m.pack_size_hi || ''} | जन औषधि दर: ₹${m.jan_aushadhi_rate} बनाम ब्रांडेड MRP ₹${m.branded_mrp} (~${pct}% बचत)\n  - उपयोग व सावधानी: ${m.disease_purpose_hi || ''} ${m.precautions_hi || ''}`;
    });
    const header = isEn
      ? `**Official Indian Govt Medicine & Salt Catalog (${totalCount} formulations):**\n`
      : `**आधिकारिक सरकारी दवा व साल्ट सूची (${totalCount} फॉर्मूलेशन):**\n`;
    const footer = isEn
      ? `\n\n*Note:* Confirm any brand switch or dosage with a registered doctor or partner medical store. Call **112** for emergencies.`
      : `\n\n*सलाह:* किसी भी दवा को बदलने या खुराक तय करने से पहले पंजीकृत डॉक्टर या पार्टनर मेडिकल स्टोर से पुष्टि करें। आपातकाल में **112** पर कॉल करें।`;
    return {
      reply: header + lines.join('\n\n') + footer,
      suggestedSalts: matches.map((m) => ({
        id: m.id,
        catalog_code: m.catalog_code,
        brand_name: m.brand_name,
        chemical_salt: m.chemical_salt,
        jan_aushadhi_rate: m.jan_aushadhi_rate,
        branded_mrp: m.branded_mrp
      }))
    };
  }

  if (isEn) {
    return {
      reply: `**ArogyaMitra Health & Medicine Care (${totalCount} Govt Dataset Formulations):**\n• Describe any symptom (such as *stomach pain, fever, headache, cough, acidity, body pain, or skin rash*) for guided triage and immediate care steps.\n• Ask about any medicine or salt (such as *Dolo 650, Pan-D, Telma 40, Glycomet, Augmentin 625*) to compare official PMBJP / NLEM rates.\n• You can also scan a prescription, book a partner doctor consultation, or order medicines & home pathology tests.`,
      suggestedSalts: []
    };
  }

  return {
    reply: `**ArogyaMitra (आरोग्यमित्र) स्वास्थ्य एवं दवा सहायता (${totalCount} सरकारी डेटाबेस फॉर्मूलेशन):**\n• अपने लक्षण लिखें (जैसे *पेट दर्द, बुखार, सिरदर्द, खांसी, एसिडिटी, बदन दर्द*) — हम सही फॉलो-अप सवालों के बाद त्वरित सलाह और डॉक्टर परामर्श उपलब्ध कराएंगे।\n• किसी भी दवा या साल्ट (जैसे *Dolo 650, Pan-D, Telma 40, Glycomet*) की सरकारी जन औषधि दर जानें।\n• आप अपनी पर्ची स्कैन कराकर पार्टनर मेडिकल स्टोर से सत्यापित दवाइयाँ व होम पैथोलॉजी जांच भी बुक कर सकते हैं।`,
    suggestedSalts: []
  };
}

async function evaluateTriage({ message, history = [], triageContext = {}, lang = 'en' }) {
  const safeLang = lang === 'hi' ? 'hi' : 'en';
  const cleanMsg = String(message || '').trim();
  const combinedFlagText = [
    cleanMsg,
    triageContext && triageContext.relatedSymptoms ? String(triageContext.relatedSymptoms) : ''
  ].join(' ');
  const flagResult = detectRedFlags(combinedFlagText);
  const doctors = await getActiveDoctorsForSymptom(null);

  if (flagResult.redFlag) {
    const notice = buildRedFlagNotice(safeLang, flagResult.selfHarm);
    return {
      mode: 'triage-engine',
      configured: true,
      stage: 'emergency',
      redFlag: true,
      emergencyNumber: '112',
      redFlagNotice: notice,
      reply: notice,
      followUpQuestions: [],
      guidance: {
        urgency: 'urgent',
        remedies: [],
        watchFor: [],
        suggestedSalts: [],
        consultationRecommended: true
      },
      doctors
    };
  }

  const symptomKey = detectSymptomKey(cleanMsg, history, triageContext);
  if (!symptomKey) {
    const totalCount = govtDataset.getAllMedicines().length;
    const general = buildGeneralReply(cleanMsg, safeLang, totalCount);
    return {
      mode: 'triage-engine',
      configured: true,
      stage: 'general',
      redFlag: false,
      emergencyNumber: '112',
      redFlagNotice: null,
      reply: general.reply,
      followUpQuestions: [],
      guidance: {
        urgency: 'routine',
        remedies: [],
        watchFor: [],
        suggestedSalts: general.suggestedSalts,
        consultationRecommended: false
      },
      doctors
    };
  }

  const { dims, filledCount } = extractFollowUpDimensions(cleanMsg, history, triageContext);
  const rankedDoctors = await getActiveDoctorsForSymptom(symptomKey);
  const followUpQuestions = buildFollowUpQuestions(symptomKey, safeLang);

  const hasTriageContextAnswers = Boolean(
    triageContext &&
      (triageContext.severity ||
        triageContext.duration ||
        triageContext.foodIntake ||
        triageContext.relatedSymptoms)
  );
  const hasPriorTurn = Array.isArray(history) && history.length > 0;

  // Enforce mandatory follow-up step on initial symptom message before returning remedies
  if ((!hasTriageContextAnswers && !hasPriorTurn) || filledCount < 2) {
    return {
      mode: 'triage-engine',
      configured: true,
      stage: 'followup',
      symptom: symptomKey,
      redFlag: false,
      emergencyNumber: '112',
      redFlagNotice: null,
      reply: buildFollowUpReply(symptomKey, safeLang, followUpQuestions),
      followUpQuestions,
      triageContext: {
        symptom: symptomKey,
        ...dims
      },
      guidance: null,
      doctors: rankedDoctors
    };
  }

  const profile = SYMPTOM_PROFILES[symptomKey];
  const urgency = computeUrgency(symptomKey, dims);
  const guidance = {
    urgency,
    remedies: safeLang === 'en' ? profile.remediesEn : profile.remediesHi,
    watchFor: safeLang === 'en' ? profile.watchForEn : profile.watchForHi,
    suggestedSalts: buildSuggestedSalts(symptomKey),
    consultationRecommended: true
  };

  return {
    mode: 'triage-engine',
    configured: true,
    stage: 'guidance',
    symptom: symptomKey,
    redFlag: false,
    emergencyNumber: '112',
    redFlagNotice: null,
    reply: buildGuidanceReply(symptomKey, dims, urgency, guidance, safeLang),
    followUpQuestions: [],
    triageContext: {
      symptom: symptomKey,
      ...dims
    },
    guidance,
    doctors: rankedDoctors
  };
}

module.exports = {
  SYMPTOM_PROFILES,
  detectRedFlags,
  buildRedFlagNotice,
  detectSymptomKey,
  extractFollowUpDimensions,
  buildFollowUpQuestions,
  evaluateTriage
};
