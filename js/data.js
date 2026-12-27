(function (global) {
  'use strict';

  const META = {
    brandName: 'ArogyaMitra',
    brandNameHi: 'आरोग्यमित्र',
    version: '3.0.0',
    datasetVersion: "2026.1",
    datasetSources: ["PMBJP (Pradhan Mantri Bhartiya Janaushadhi Pariyojana)","NLEM-2022 (National List of Essential Medicines)","CDSCO Approved Formulations"],
    emergencyNumber: '112',
    teleManasNumber: '14416',
    officialPmbjpUrl: 'https://janaushadhi.gov.in/',
    esanjeevaniUrl: 'https://esanjeevani.mohfw.gov.in/',
    cdscoUrl: 'https://cdsco.gov.in/',
    abdmUrl: 'https://abdm.gov.in/',
    priceNoticeEn:
      'Backed by the bundled Indian Government medicine & salt dataset (PMBJP Jan Aushadhi, NLEM 2022, CDSCO). Verify live store stock and MRP with your partner medical store.',
    priceNoticeHi:
      'भारतीय सरकारी दवा एवं साल्ट डेटासेट (PMBJP जन औषधि, NLEM 2022, CDSCO) पर आधारित। ऑर्डर से पहले पार्टनर मेडिकल स्टोर पर उपलब्धता और MRP की पुष्टि करें।'
  };

  const CATEGORIES = [
    { id: 'all', label_hi: 'सभी दवाएं', label_en: 'All Medicines', short_hi: 'सभी', short_en: 'All' },
    { id: 'diabetes', label_hi: 'डायबिटीज', label_en: 'Diabetes', short_hi: 'शुगर', short_en: 'Diabetes' },
    { id: 'bp', label_hi: 'ब्लड प्रेशर', label_en: 'Blood Pressure', short_hi: 'बीपी', short_en: 'BP' },
    { id: 'cardiac', label_hi: 'हृदय एवं कोलेस्ट्रॉल', label_en: 'Cardiac & Lipids', short_hi: 'हृदय', short_en: 'Cardiac' },
    { id: 'antibiotic', label_hi: 'एंटीबायोटिक', label_en: 'Antibiotics', short_hi: 'एंटीबायोटिक', short_en: 'Antibiotic' },
    { id: 'gastro', label_hi: 'गैस व पेट', label_en: 'Gastro & Acidity', short_hi: 'गैस/पेट', short_en: 'Gastro' },
    { id: 'pain', label_hi: 'दर्द व बुखार', label_en: 'Pain & Fever', short_hi: 'दर्द/बुखार', short_en: 'Pain' },
    { id: 'respiratory', label_hi: 'श्वसन व एलर्जी', label_en: 'Respiratory & Allergy', short_hi: 'श्वसन/एलर्जी', short_en: 'Respiratory' },
    { id: 'vitamin', label_hi: 'विटामिन व सप्लीमेंट', label_en: 'Vitamins & Supplements', short_hi: 'विटामिन', short_en: 'Vitamins' },
    { id: 'general', label_hi: 'सामान्य व थायरॉयड', label_en: 'General & Thyroid', short_hi: 'सामान्य', short_en: 'General' }
  ];

  const RAW_MEDICINES = [
  {
    "id": 1,
    "brand_name": "Dolo 650",
    "aliases": [
      "Paracetamol 650"
    ],
    "chemical_salt": "Paracetamol IP 650mg",
    "strength": "650mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 34,
    "jan_aushadhi_rate": 9.5,
    "generic_salt_name": "Paracetamol Tablets IP 650mg",
    "generic_salt_name_hi": "पैरासिटामोल टैबलेट IP 650mg",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद लें। डॉक्टर की सलाह के बिना 24 घंटे में 4 से अधिक गोलियाँ न लें। लिवर रोग होने पर पहले डॉक्टर से पूछें।",
    "precautions_en": "Take after food. Do not exceed 4 tablets in 24 hours without medical advice. Consult a doctor if you have liver disease.",
    "disease_purpose_hi": "तेज़ बुखार, सिरदर्द, बदन दर्द और वायरल बुखार से राहत के लिए।",
    "disease_purpose_en": "Relief from fever, headache, body ache, and mild-to-moderate pain.",
    "catalog_code": "AM-1001",
    "savings_amount": 24.5,
    "savings_pct": 72,
    "precautions": "भोजन के बाद लें। डॉक्टर की सलाह के बिना 24 घंटे में 4 से अधिक गोलियाँ न लें। लिवर रोग होने पर पहले डॉक्टर से पूछें।",
    "disease_purpose": "तेज़ बुखार, सिरदर्द, बदन दर्द और वायरल बुखार से राहत के लिए।",
    "pmbjp_code": "PMBJP-0101",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Paracetamol IP 650mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "fever",
      "headache",
      "body_pain",
      "viral_fever"
    ],
    "nlem_ceiling_price": 10.2
  },
  {
    "id": 2,
    "brand_name": "Crocin 500",
    "aliases": [
      "Paracetamol 500"
    ],
    "chemical_salt": "Paracetamol IP 500mg",
    "strength": "500mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 24,
    "jan_aushadhi_rate": 6,
    "generic_salt_name": "Paracetamol Tablets IP 500mg",
    "generic_salt_name_hi": "पैरासिटामोल टैबलेट IP 500mg",
    "rx_required": false,
    "precautions_hi": "खाना खाने के बाद पानी के साथ लें। अन्य पैरासिटामोल युक्त दवाओं के साथ दोहराव से बचें।",
    "precautions_en": "Take with water after meals. Avoid duplicating with other paracetamol-containing medicines.",
    "disease_purpose_hi": "हल्के से मध्यम बुखार, बदन दर्द और सिरदर्द के लिए।",
    "disease_purpose_en": "Relief from mild-to-moderate fever, body ache, and headache.",
    "catalog_code": "AM-1002",
    "savings_amount": 18,
    "savings_pct": 75,
    "precautions": "खाना खाने के बाद पानी के साथ लें। अन्य पैरासिटामोल युक्त दवाओं के साथ दोहराव से बचें।",
    "disease_purpose": "हल्के से मध्यम बुखार, बदन दर्द और सिरदर्द के लिए।",
    "pmbjp_code": "PMBJP-0102",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Paracetamol IP 500mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "fever",
      "headache",
      "body_pain"
    ],
    "nlem_ceiling_price": 6.8
  },
  {
    "id": 3,
    "brand_name": "Combiflam",
    "aliases": [
      "Ibuprofen Paracetamol"
    ],
    "chemical_salt": "Ibuprofen (400mg) + Paracetamol (325mg)",
    "strength": "400mg + 325mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 52,
    "jan_aushadhi_rate": 11.2,
    "generic_salt_name": "Ibuprofen 400mg + Paracetamol 325mg Tablets",
    "generic_salt_name_hi": "आइबुप्रोफेन 400mg + पैरासिटामोल 325mg टैबलेट",
    "rx_required": false,
    "precautions_hi": "हमेशा भोजन के बाद पर्याप्त पानी के साथ लें। पेट में अल्सर, किडनी समस्या या गर्भावस्था में बिना डॉक्टर सलाह न लें।",
    "precautions_en": "Always take after food with water. Avoid without doctor advice in stomach ulcers, kidney issues, or pregnancy.",
    "disease_purpose_hi": "मांसपेशियों के दर्द, दांत दर्द, मोच और हल्की सूजन में राहत के लिए।",
    "disease_purpose_en": "Relief from muscle pain, toothache, sprains, and inflammation.",
    "catalog_code": "AM-1003",
    "savings_amount": 40.8,
    "savings_pct": 78,
    "precautions": "हमेशा भोजन के बाद पर्याप्त पानी के साथ लें। पेट में अल्सर, किडनी समस्या या गर्भावस्था में बिना डॉक्टर सलाह न लें।",
    "disease_purpose": "मांसपेशियों के दर्द, दांत दर्द, मोच और हल्की सूजन में राहत के लिए।",
    "pmbjp_code": "PMBJP-0103",
    "source_registry": "PMBJP",
    "salt_components": [
      "Ibuprofen (400mg)",
      "Paracetamol (325mg)"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "body_pain",
      "muscle_pain",
      "toothache",
      "fever"
    ],
    "nlem_ceiling_price": 12.5
  },
  {
    "id": 4,
    "brand_name": "Zerodol-SP",
    "aliases": [
      "Aceclofenac SP"
    ],
    "chemical_salt": "Aceclofenac (100mg) + Paracetamol (325mg) + Serratiopeptidase (15mg)",
    "strength": "100mg + 325mg + 15mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 132,
    "jan_aushadhi_rate": 26.5,
    "generic_salt_name": "Aceclofenac 100mg + Paracetamol 325mg + Serratiopeptidase 15mg Tablets",
    "generic_salt_name_hi": "एसेक्लोफेनाक 100mg + पैरासिटामोल 325mg + सेराटियोपेप्टिडेज 15mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद ही लें। खाली पेट न लें; किडनी, लिवर या पेट के अल्सर रोगी केवल डॉक्टर की सलाह से लें।",
    "precautions_en": "Take only after food. Patients with kidney, liver, or ulcer history must consult a doctor first.",
    "disease_purpose_hi": "चोट की सूजन, जोड़ों के दर्द और डॉक्टर द्वारा बताए गए ऑपरेशन के बाद के दर्द में।",
    "disease_purpose_en": "Doctor-prescribed relief for inflammatory pain, swelling, and joint pain.",
    "catalog_code": "AM-1004",
    "savings_amount": 105.5,
    "savings_pct": 80,
    "precautions": "भोजन के बाद ही लें। खाली पेट न लें; किडनी, लिवर या पेट के अल्सर रोगी केवल डॉक्टर की सलाह से लें।",
    "disease_purpose": "चोट की सूजन, जोड़ों के दर्द और डॉक्टर द्वारा बताए गए ऑपरेशन के बाद के दर्द में।",
    "pmbjp_code": "PMBJP-0104",
    "source_registry": "CDSCO",
    "salt_components": [
      "Aceclofenac (100mg)",
      "Paracetamol (325mg)",
      "Serratiopeptidase (15mg)"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "joint_pain",
      "swelling",
      "post_op_pain",
      "body_pain"
    ],
    "nlem_ceiling_price": 29
  },
  {
    "id": 5,
    "brand_name": "Zerodol-P",
    "aliases": [
      "Aceclofenac Paracetamol"
    ],
    "chemical_salt": "Aceclofenac (100mg) + Paracetamol (325mg)",
    "strength": "100mg + 325mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 72,
    "jan_aushadhi_rate": 15,
    "generic_salt_name": "Aceclofenac 100mg + Paracetamol 325mg Tablets",
    "generic_salt_name_hi": "एसेक्लोफेनाक 100mg + पैरासिटामोल 325mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। लंबे समय तक बिना डॉक्टर सलाह सेवन न करें; चक्कर आने पर वाहन न चलाएं।",
    "precautions_en": "Take after meals. Avoid prolonged use without medical advice; avoid driving if dizzy.",
    "disease_purpose_hi": "गठिया, दांत दर्द, कमर दर्द और जोड़ों के दर्द से राहत के लिए।",
    "disease_purpose_en": "Relief from arthritis, back pain, toothache, and joint pain.",
    "catalog_code": "AM-1005",
    "savings_amount": 57,
    "savings_pct": 79,
    "precautions": "भोजन के बाद लें। लंबे समय तक बिना डॉक्टर सलाह सेवन न करें; चक्कर आने पर वाहन न चलाएं।",
    "disease_purpose": "गठिया, दांत दर्द, कमर दर्द और जोड़ों के दर्द से राहत के लिए।",
    "pmbjp_code": "PMBJP-0105",
    "source_registry": "PMBJP",
    "salt_components": [
      "Aceclofenac (100mg)",
      "Paracetamol (325mg)"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "joint_pain",
      "back_pain",
      "toothache",
      "body_pain"
    ],
    "nlem_ceiling_price": 16.5
  },
  {
    "id": 6,
    "brand_name": "Meftal-Spas",
    "aliases": [
      "Dicyclomine Mefenamic Acid"
    ],
    "chemical_salt": "Mefenamic Acid (250mg) + Dicyclomine (10mg)",
    "strength": "250mg + 10mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 52,
    "jan_aushadhi_rate": 9.8,
    "generic_salt_name": "Dicyclomine 10mg + Mefenamic Acid 250mg Tablets",
    "generic_salt_name_hi": "डाइसाइक्लोमिन 10mg + मेफेनामिक एसिड 250mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। तेज़ पेट दर्द, बुखार या उल्टी होने पर स्वयं दवा लेने के बजाय डॉक्टर को दिखाएं।",
    "precautions_en": "Take after food. Seek medical evaluation for severe abdominal pain, fever, or vomiting.",
    "disease_purpose_hi": "पेट में मरोड़, ऐंठन और मासिक धर्म (पीरियड्स) के दर्द से राहत के लिए।",
    "disease_purpose_en": "Relief from abdominal cramps, spasms, and menstrual pain.",
    "catalog_code": "AM-1006",
    "savings_amount": 42.2,
    "savings_pct": 81,
    "precautions": "भोजन के बाद लें। तेज़ पेट दर्द, बुखार या उल्टी होने पर स्वयं दवा लेने के बजाय डॉक्टर को दिखाएं।",
    "disease_purpose": "पेट में मरोड़, ऐंठन और मासिक धर्म (पीरियड्स) के दर्द से राहत के लिए।",
    "pmbjp_code": "PMBJP-0106",
    "source_registry": "PMBJP",
    "salt_components": [
      "Mefenamic Acid (250mg)",
      "Dicyclomine (10mg)"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "stomach_pain",
      "abdominal_cramps",
      "menstrual_pain",
      "spasm"
    ],
    "nlem_ceiling_price": 11
  },
  {
    "id": 7,
    "brand_name": "Voveran 50",
    "aliases": [
      "Diclofenac 50"
    ],
    "chemical_salt": "Diclofenac Sodium IP 50mg",
    "strength": "50mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 96,
    "jan_aushadhi_rate": 6.5,
    "generic_salt_name": "Diclofenac Gastro-resistant Tablets IP 50mg",
    "generic_salt_name_hi": "डाइक्लोफेनाक गैस्ट्रो-रेजिस्टेंट टैबलेट IP 50mg",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। हृदय, किडनी या उच्च रक्तचाप के मरीज केवल डॉक्टर की सलाह से लें।",
    "precautions_en": "Take after food. Heart, kidney, or hypertension patients must consult a doctor before use.",
    "disease_purpose_hi": "गंभीर जोड़ों व हड्डियों के दर्द और सूजन के लिए डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Prescription anti-inflammatory relief for severe joint or musculoskeletal pain.",
    "catalog_code": "AM-1007",
    "savings_amount": 89.5,
    "savings_pct": 93,
    "precautions": "भोजन के बाद लें। हृदय, किडनी या उच्च रक्तचाप के मरीज केवल डॉक्टर की सलाह से लें।",
    "disease_purpose": "गंभीर जोड़ों व हड्डियों के दर्द और सूजन के लिए डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0107",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Diclofenac Sodium IP 50mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "joint_pain",
      "inflammation",
      "body_pain"
    ],
    "nlem_ceiling_price": 7.5
  },
  {
    "id": 8,
    "brand_name": "Pan-D",
    "aliases": [
      "Pantoprazole Domperidone"
    ],
    "chemical_salt": "Pantoprazole (40mg) + Domperidone (30mg SR)",
    "strength": "40mg + 30mg SR",
    "category": "gastro",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 195,
    "jan_aushadhi_rate": 27,
    "generic_salt_name": "Pantoprazole 40mg + Domperidone 30mg SR Capsules",
    "generic_salt_name_hi": "पैंटोप्राजोल 40mg + डोमपेरिडोन 30mg SR कैप्सूल",
    "rx_required": true,
    "precautions_hi": "सुबह नाश्ते से 30 मिनट पहले खाली पेट लें। कैप्सूल को चबाएं या तोड़ें नहीं।",
    "precautions_en": "Take on an empty stomach 30 minutes before breakfast. Swallow whole; do not crush or chew.",
    "disease_purpose_hi": "गैस, एसिड रिफ्लक्स, सीने में जलन और जी मिचलाने से राहत के लिए।",
    "disease_purpose_en": "Management of acidity, acid reflux, heartburn, and associated nausea.",
    "catalog_code": "AM-1008",
    "savings_amount": 168,
    "savings_pct": 86,
    "precautions": "सुबह नाश्ते से 30 मिनट पहले खाली पेट लें। कैप्सूल को चबाएं या तोड़ें नहीं।",
    "disease_purpose": "गैस, एसिड रिफ्लक्स, सीने में जलन और जी मिचलाने से राहत के लिए।",
    "pmbjp_code": "PMBJP-0201",
    "source_registry": "PMBJP",
    "salt_components": [
      "Pantoprazole (40mg)",
      "Domperidone (30mg SR)"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "gerd",
      "heartburn",
      "stomach_pain",
      "nausea"
    ],
    "nlem_ceiling_price": 29.5
  },
  {
    "id": 9,
    "brand_name": "Pan 40",
    "aliases": [
      "Pantoprazole 40"
    ],
    "chemical_salt": "Pantoprazole Sodium IP 40mg",
    "strength": "40mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 98,
    "jan_aushadhi_rate": 12.5,
    "generic_salt_name": "Pantoprazole Gastro-resistant Tablets IP 40mg",
    "generic_salt_name_hi": "पैंटोप्राजोल गैस्ट्रो-रेजिस्टेंट टैबलेट IP 40mg",
    "rx_required": true,
    "precautions_hi": "सुबह नाश्ते से 30 मिनट पहले खाली पेट सादे पानी से लें। सीने में भारी दर्द हो तो एसिडिटी मानकर न टालें — 112 पर कॉल करें।",
    "precautions_en": "Take 30 minutes before breakfast with water. Never ignore crushing chest pain as acidity — call 112.",
    "disease_purpose_hi": "एसिडिटी, पेट में जलन, गैस्ट्राइटिस और पेप्टिक अल्सर के उपचार में सहायक।",
    "disease_purpose_en": "Used for acidity, gastritis, GERD, and peptic ulcer management.",
    "catalog_code": "AM-1009",
    "savings_amount": 85.5,
    "savings_pct": 87,
    "precautions": "सुबह नाश्ते से 30 मिनट पहले खाली पेट सादे पानी से लें। सीने में भारी दर्द हो तो एसिडिटी मानकर न टालें — 112 पर कॉल करें।",
    "disease_purpose": "एसिडिटी, पेट में जलन, गैस्ट्राइटिस और पेप्टिक अल्सर के उपचार में सहायक।",
    "pmbjp_code": "PMBJP-0202",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Pantoprazole Sodium IP 40mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "gastritis",
      "gerd",
      "stomach_pain",
      "ulcer"
    ],
    "nlem_ceiling_price": 14
  },
  {
    "id": 10,
    "brand_name": "Omez 20",
    "aliases": [
      "Omeprazole 20"
    ],
    "chemical_salt": "Omeprazole IP 20mg",
    "strength": "20mg",
    "category": "gastro",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 62,
    "jan_aushadhi_rate": 6.2,
    "generic_salt_name": "Omeprazole Capsules IP 20mg",
    "generic_salt_name_hi": "ओमेप्राजोल कैप्सूल IP 20mg",
    "rx_required": true,
    "precautions_hi": "सुबह खाली पेट साबुत निगलें। लंबे समय तक उपयोग से पहले डॉक्टर से सलाह लें।",
    "precautions_en": "Swallow whole before breakfast. Consult a doctor before long-term daily use.",
    "disease_purpose_hi": "पेट में अधिक एसिड बनने, अपच और खट्टी डकारों को कम करने के लिए।",
    "disease_purpose_en": "Reduces excess stomach acid, indigestion, and acid reflux.",
    "catalog_code": "AM-1010",
    "savings_amount": 55.8,
    "savings_pct": 90,
    "precautions": "सुबह खाली पेट साबुत निगलें। लंबे समय तक उपयोग से पहले डॉक्टर से सलाह लें।",
    "disease_purpose": "पेट में अधिक एसिड बनने, अपच और खट्टी डकारों को कम करने के लिए।",
    "pmbjp_code": "PMBJP-0203",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Omeprazole IP 20mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "indigestion",
      "gerd",
      "stomach_pain"
    ],
    "nlem_ceiling_price": 7.2
  },
  {
    "id": 11,
    "brand_name": "Razo-D",
    "aliases": [
      "Rabeprazole Domperidone"
    ],
    "chemical_salt": "Rabeprazole (20mg) + Domperidone (30mg SR)",
    "strength": "20mg + 30mg SR",
    "category": "gastro",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 225,
    "jan_aushadhi_rate": 28.5,
    "generic_salt_name": "Rabeprazole 20mg + Domperidone 30mg SR Capsules",
    "generic_salt_name_hi": "रेबेप्राजोल 20mg + डोमपेरिडोन 30mg SR कैप्सूल",
    "rx_required": true,
    "precautions_hi": "सुबह नाश्ते से पहले खाली पेट लें। हृदय रोगी डोमपेरिडोन लेने से पहले डॉक्टर से परामर्श करें।",
    "precautions_en": "Take on an empty stomach before breakfast. Heart patients should consult a doctor before using domperidone.",
    "disease_purpose_hi": "तेज एसिडिटी, गले में जलन और उल्टी जैसा महसूस होने में सहायक।",
    "disease_purpose_en": "Helps relieve acid reflux, heartburn, and nausea.",
    "catalog_code": "AM-1011",
    "savings_amount": 196.5,
    "savings_pct": 87,
    "precautions": "सुबह नाश्ते से पहले खाली पेट लें। हृदय रोगी डोमपेरिडोन लेने से पहले डॉक्टर से परामर्श करें।",
    "disease_purpose": "तेज एसिडिटी, गले में जलन और उल्टी जैसा महसूस होने में सहायक।",
    "pmbjp_code": "PMBJP-0204",
    "source_registry": "PMBJP",
    "salt_components": [
      "Rabeprazole (20mg)",
      "Domperidone (30mg SR)"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "heartburn",
      "nausea",
      "stomach_pain"
    ],
    "nlem_ceiling_price": 31
  },
  {
    "id": 12,
    "brand_name": "Emeset 4",
    "aliases": [
      "Ondansetron 4"
    ],
    "chemical_salt": "Ondansetron Hydrochloride 4mg",
    "strength": "4mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 58,
    "jan_aushadhi_rate": 8,
    "generic_salt_name": "Ondansetron Tablets IP 4mg",
    "generic_salt_name_hi": "ऑन्डैनसेट्रॉन टैबलेट IP 4mg",
    "rx_required": true,
    "precautions_hi": "डॉक्टर के निर्देशानुसार लें। लगातार उल्टी या शरीर में पानी की कमी होने पर तुरंत डॉक्टर से मिलें।",
    "precautions_en": "Use only as directed by a doctor. Seek prompt care for persistent vomiting or dehydration.",
    "disease_purpose_hi": "उल्टी और मतली (जी मिचलाने) को नियंत्रित करने के लिए।",
    "disease_purpose_en": "Controls nausea and vomiting when prescribed.",
    "catalog_code": "AM-1012",
    "savings_amount": 50,
    "savings_pct": 86,
    "precautions": "डॉक्टर के निर्देशानुसार लें। लगातार उल्टी या शरीर में पानी की कमी होने पर तुरंत डॉक्टर से मिलें।",
    "disease_purpose": "उल्टी और मतली (जी मिचलाने) को नियंत्रित करने के लिए।",
    "pmbjp_code": "PMBJP-0205",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ondansetron Hydrochloride 4mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "nausea",
      "vomiting",
      "stomach_pain",
      "gastroenteritis"
    ],
    "nlem_ceiling_price": 9
  },
  {
    "id": 13,
    "brand_name": "Telma 40",
    "aliases": [
      "Telmisartan 40"
    ],
    "chemical_salt": "Telmisartan IP 40mg",
    "strength": "40mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 138,
    "jan_aushadhi_rate": 22,
    "generic_salt_name": "Telmisartan Tablets IP 40mg",
    "generic_salt_name_hi": "टेलमिसार्टन टैबलेट IP 40mg",
    "rx_required": true,
    "precautions_hi": "प्रतिदिन एक निश्चित समय पर लें। बिना डॉक्टर से पूछे दवा अचानक बंद या न बदलें। गर्भावस्था में प्रतिबंधित।",
    "precautions_en": "Take at the same time daily. Never stop or switch abruptly without doctor advice. Not for use in pregnancy.",
    "disease_purpose_hi": "उच्च रक्तचाप (हाई बीपी) को नियंत्रित रखने में सहायक।",
    "disease_purpose_en": "Helps control high blood pressure (hypertension) and lower cardiovascular risk.",
    "catalog_code": "AM-1013",
    "savings_amount": 116,
    "savings_pct": 84,
    "precautions": "प्रतिदिन एक निश्चित समय पर लें। बिना डॉक्टर से पूछे दवा अचानक बंद या न बदलें। गर्भावस्था में प्रतिबंधित।",
    "disease_purpose": "उच्च रक्तचाप (हाई बीपी) को नियंत्रित रखने में सहायक।",
    "pmbjp_code": "PMBJP-0301",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Telmisartan IP 40mg"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp"
    ],
    "nlem_ceiling_price": 24.5
  },
  {
    "id": 14,
    "brand_name": "Telma-H",
    "aliases": [
      "Telma-H 40/12.5",
      "Telmisartan HCTZ"
    ],
    "chemical_salt": "Telmisartan (40mg) + Hydrochlorothiazide (12.5mg)",
    "strength": "40mg + 12.5mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 182,
    "jan_aushadhi_rate": 29.5,
    "generic_salt_name": "Telmisartan 40mg + Hydrochlorothiazide 12.5mg Tablets",
    "generic_salt_name_hi": "टेलमिसार्टन 40mg + हाइड्रोक्लोरोथियाजाइड 12.5mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "सुबह लें ताकि रात में बार-बार पेशाब न हो। किडनी/इलेक्ट्रोलाइट जांच नियमित कराएं; डॉक्टर बिना पूछे दवा न बदलें।",
    "precautions_en": "Usually taken in the morning. Monitor kidney function and electrolytes; do not switch without doctor advice.",
    "disease_purpose_hi": "अनियंत्रित हाई ब्लड प्रेशर के नियंत्रण के लिए कॉम्बिनेशन दवा।",
    "disease_purpose_en": "Combination therapy prescribed for managing high blood pressure.",
    "catalog_code": "AM-1014",
    "savings_amount": 152.5,
    "savings_pct": 84,
    "precautions": "सुबह लें ताकि रात में बार-बार पेशाब न हो। किडनी/इलेक्ट्रोलाइट जांच नियमित कराएं; डॉक्टर बिना पूछे दवा न बदलें।",
    "disease_purpose": "अनियंत्रित हाई ब्लड प्रेशर के नियंत्रण के लिए कॉम्बिनेशन दवा।",
    "pmbjp_code": "PMBJP-0302",
    "source_registry": "PMBJP",
    "salt_components": [
      "Telmisartan (40mg)",
      "Hydrochlorothiazide (12.5mg)"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp"
    ],
    "nlem_ceiling_price": 32
  },
  {
    "id": 15,
    "brand_name": "Telma-AM",
    "aliases": [
      "Telmisartan Amlodipine"
    ],
    "chemical_salt": "Telmisartan (40mg) + Amlodipine (5mg)",
    "strength": "40mg + 5mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 210,
    "jan_aushadhi_rate": 32,
    "generic_salt_name": "Telmisartan 40mg + Amlodipine 5mg Tablets",
    "generic_salt_name_hi": "टेलमिसार्टन 40mg + अम्लोडिपिन 5mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "रोज़ एक तय समय पर लें। पैरों या टखनों में सूजन या चक्कर आएं तो डॉक्टर को बताएं।",
    "precautions_en": "Take at a fixed time daily. Inform your doctor if ankle swelling or dizziness occurs.",
    "disease_purpose_hi": "हाई ब्लड प्रेशर को स्थिर रखने के लिए दो-दवा संयोजन।",
    "disease_purpose_en": "Dual-action combination medicine for high blood pressure.",
    "catalog_code": "AM-1015",
    "savings_amount": 178,
    "savings_pct": 85,
    "precautions": "रोज़ एक तय समय पर लें। पैरों या टखनों में सूजन या चक्कर आएं तो डॉक्टर को बताएं।",
    "disease_purpose": "हाई ब्लड प्रेशर को स्थिर रखने के लिए दो-दवा संयोजन।",
    "pmbjp_code": "PMBJP-0303",
    "source_registry": "PMBJP",
    "salt_components": [
      "Telmisartan (40mg)",
      "Amlodipine (5mg)"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp"
    ],
    "nlem_ceiling_price": 35
  },
  {
    "id": 16,
    "brand_name": "Amlong 5",
    "aliases": [
      "Amlong 5mg",
      "Amlodipine 5"
    ],
    "chemical_salt": "Amlodipine Besylate IP 5mg",
    "strength": "5mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 58,
    "jan_aushadhi_rate": 6.8,
    "generic_salt_name": "Amlodipine Tablets IP 5mg",
    "generic_salt_name_hi": "अम्लोडिपिन टैबलेट IP 5mg",
    "rx_required": true,
    "precautions_hi": "प्रतिदिन निश्चित समय पर लें। अचानक दवा बंद न करें और नियमित बीपी मापें।",
    "precautions_en": "Take at the same time each day. Do not stop abruptly; monitor blood pressure regularly.",
    "disease_purpose_hi": "रक्त वाहिकाओं को आराम देकर ब्लड प्रेशर कम करने में सहायक।",
    "disease_purpose_en": "Relaxes blood vessels to help lower blood pressure.",
    "catalog_code": "AM-1016",
    "savings_amount": 51.2,
    "savings_pct": 88,
    "precautions": "प्रतिदिन निश्चित समय पर लें। अचानक दवा बंद न करें और नियमित बीपी मापें।",
    "disease_purpose": "रक्त वाहिकाओं को आराम देकर ब्लड प्रेशर कम करने में सहायक।",
    "pmbjp_code": "PMBJP-0304",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Amlodipine Besylate IP 5mg"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp",
      "angina"
    ],
    "nlem_ceiling_price": 7.8
  },
  {
    "id": 17,
    "brand_name": "Concor 5",
    "aliases": [
      "Bisoprolol 5"
    ],
    "chemical_salt": "Bisoprolol Fumarate 5mg",
    "strength": "5mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 128,
    "jan_aushadhi_rate": 19.5,
    "generic_salt_name": "Bisoprolol Tablets IP 5mg",
    "generic_salt_name_hi": "बिसोप्रोलोल टैबलेट IP 5mg",
    "rx_required": true,
    "precautions_hi": "सुबह नियमित समय पर लें। बिना डॉक्टर सलाह अचानक बंद न करें; पल्स रेट जांचते रहें।",
    "precautions_en": "Take daily as prescribed. Never discontinue abruptly without doctor supervision; monitor heart rate.",
    "disease_purpose_hi": "दिल की धड़कन, हाई बीपी और हृदय संबंधी स्थितियों के प्रबंधन में।",
    "disease_purpose_en": "Beta-blocker prescribed for blood pressure, heart rate, and cardiac care.",
    "catalog_code": "AM-1017",
    "savings_amount": 108.5,
    "savings_pct": 85,
    "precautions": "सुबह नियमित समय पर लें। बिना डॉक्टर सलाह अचानक बंद न करें; पल्स रेट जांचते रहें।",
    "disease_purpose": "दिल की धड़कन, हाई बीपी और हृदय संबंधी स्थितियों के प्रबंधन में।",
    "pmbjp_code": "PMBJP-0401",
    "source_registry": "PMBJP",
    "salt_components": [
      "Bisoprolol Fumarate 5mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "hypertension",
      "cardiac",
      "palpitations"
    ],
    "nlem_ceiling_price": 21.5
  },
  {
    "id": 18,
    "brand_name": "Ecosprin 75",
    "aliases": [
      "Aspirin 75"
    ],
    "chemical_salt": "Aspirin (Acetylsalicylic Acid) 75mg",
    "strength": "75mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "14 Tablets / Strip",
    "pack_size_hi": "14 गोलियां / स्ट्रिप",
    "branded_mrp": 9.5,
    "jan_aushadhi_rate": 3.8,
    "generic_salt_name": "Aspirin Gastro-resistant Tablets IP 75mg",
    "generic_salt_name_hi": "एस्पिरिन गैस्ट्रो-रेजिस्टेंट टैबलेट IP 75mg",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। रक्तस्राव/पेट अल्सर की स्थिति में केवल डॉक्टर की सलाह से ही लें।",
    "precautions_en": "Take after meals. Use strictly under medical guidance due to bleeding risk.",
    "disease_purpose_hi": "खून में थक्के बनने से बचाव हेतु डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Low-dose antiplatelet prescribed to reduce clot risk.",
    "catalog_code": "AM-1018",
    "savings_amount": 5.7,
    "savings_pct": 60,
    "precautions": "भोजन के बाद लें। रक्तस्राव/पेट अल्सर की स्थिति में केवल डॉक्टर की सलाह से ही लें।",
    "disease_purpose": "खून में थक्के बनने से बचाव हेतु डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0402",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Aspirin (Acetylsalicylic Acid) 75mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cardiac",
      "antiplatelet",
      "heart_protection"
    ],
    "nlem_ceiling_price": 4.5
  },
  {
    "id": 19,
    "brand_name": "Glycomet 500",
    "aliases": [
      "Metformin 500",
      "Metformin 500mg SR"
    ],
    "chemical_salt": "Metformin Hydrochloride IP 500mg SR",
    "strength": "500mg SR",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 42,
    "jan_aushadhi_rate": 8.5,
    "generic_salt_name": "Metformin Hydrochloride Sustained Release Tablets IP 500mg",
    "generic_salt_name_hi": "मेटफॉर्मिन हाइड्रोक्लोराइड SR टैबलेट IP 500mg",
    "rx_required": true,
    "precautions_hi": "भोजन के साथ या तुरंत बाद साबुत निगलें। नियमित HbA1c और किडनी जांच डॉक्टर के कहने पर कराएं।",
    "precautions_en": "Swallow whole with or right after meals. Monitor HbA1c and kidney function periodically.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण की प्रमुख दवा।",
    "disease_purpose_en": "First-line oral medicine for managing blood sugar in Type-2 diabetes.",
    "catalog_code": "AM-1019",
    "savings_amount": 33.5,
    "savings_pct": 80,
    "precautions": "भोजन के साथ या तुरंत बाद साबुत निगलें। नियमित HbA1c और किडनी जांच डॉक्टर के कहने पर कराएं।",
    "disease_purpose": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण की प्रमुख दवा।",
    "pmbjp_code": "PMBJP-0501",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Metformin Hydrochloride IP 500mg SR"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 9.5
  },
  {
    "id": 20,
    "brand_name": "Glycomet-GP 2",
    "aliases": [
      "Glimepiride Metformin 2/500"
    ],
    "chemical_salt": "Metformin (500mg) + Glimepiride (2mg)",
    "strength": "500mg + 2mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 145,
    "jan_aushadhi_rate": 28,
    "generic_salt_name": "Glimepiride 2mg + Metformin 500mg Tablets",
    "generic_salt_name_hi": "ग्लिमेपाइराइड 2mg + मेटफॉर्मिन 500mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "नाश्ते से पहले या पहले निवाले के साथ लें और भोजन न छोड़ें (लो शुगर का खतरा)।",
    "precautions_en": "Take with or right before breakfast and do not skip meals to avoid low blood sugar.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में बढ़े हुए ब्लड शुगर को नियंत्रित करने के लिए।",
    "disease_purpose_en": "Combination therapy prescribed for blood glucose control in Type-2 diabetes.",
    "catalog_code": "AM-1020",
    "savings_amount": 117,
    "savings_pct": 81,
    "precautions": "नाश्ते से पहले या पहले निवाले के साथ लें और भोजन न छोड़ें (लो शुगर का खतरा)।",
    "disease_purpose": "टाइप-2 डायबिटीज में बढ़े हुए ब्लड शुगर को नियंत्रित करने के लिए।",
    "pmbjp_code": "PMBJP-0502",
    "source_registry": "PMBJP",
    "salt_components": [
      "Metformin (500mg)",
      "Glimepiride (2mg)"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 31
  },
  {
    "id": 21,
    "brand_name": "Amaryl 1mg",
    "aliases": [
      "Glimepiride 1mg"
    ],
    "chemical_salt": "Glimepiride IP 1mg",
    "strength": "1mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 88,
    "jan_aushadhi_rate": 11.5,
    "generic_salt_name": "Glimepiride Tablets IP 1mg",
    "generic_salt_name_hi": "ग्लिमेपाइराइड टैबलेट IP 1mg",
    "rx_required": true,
    "precautions_hi": "सुबह नाश्ते के साथ लें। पसीना आना, कंपकंपी या चक्कर लो शुगर के लक्षण हो सकते हैं — डॉक्टर से संपर्क करें।",
    "precautions_en": "Take with breakfast. Watch for low blood sugar symptoms (sweating, shakiness, dizziness).",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में इंसुलिन स्राव बढ़ाकर शुगर नियंत्रण हेतु।",
    "disease_purpose_en": "Helps manage blood sugar in Type-2 diabetes under medical supervision.",
    "catalog_code": "AM-1021",
    "savings_amount": 76.5,
    "savings_pct": 87,
    "precautions": "सुबह नाश्ते के साथ लें। पसीना आना, कंपकंपी या चक्कर लो शुगर के लक्षण हो सकते हैं — डॉक्टर से संपर्क करें।",
    "disease_purpose": "टाइप-2 डायबिटीज में इंसुलिन स्राव बढ़ाकर शुगर नियंत्रण हेतु।",
    "pmbjp_code": "PMBJP-0503",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Glimepiride IP 1mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 13
  },
  {
    "id": 22,
    "brand_name": "Forxiga 10",
    "aliases": [
      "Dapagliflozin 10"
    ],
    "chemical_salt": "Dapagliflozin 10mg",
    "strength": "10mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 480,
    "jan_aushadhi_rate": 65,
    "generic_salt_name": "Dapagliflozin Tablets 10mg",
    "generic_salt_name_hi": "डापाग्लिफ्लोज़िन टैबलेट 10mg",
    "rx_required": true,
    "precautions_hi": "दिनभर पर्याप्त पानी पिएं। जननांग/यूरिन संक्रमण के लक्षण होने पर डॉक्टर को दिखाएं।",
    "precautions_en": "Stay well hydrated. Consult your doctor if urinary or genital infection symptoms appear.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज और कुछ हृदय/किडनी रोगों में डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Prescribed for Type-2 diabetes and selected heart/kidney protection regimens.",
    "catalog_code": "AM-1022",
    "savings_amount": 415,
    "savings_pct": 86,
    "precautions": "दिनभर पर्याप्त पानी पिएं। जननांग/यूरिन संक्रमण के लक्षण होने पर डॉक्टर को दिखाएं।",
    "disease_purpose": "टाइप-2 डायबिटीज और कुछ हृदय/किडनी रोगों में डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0504",
    "source_registry": "CDSCO",
    "salt_components": [
      "Dapagliflozin 10mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "cardiac",
      "kidney_protection"
    ],
    "nlem_ceiling_price": 70
  },
  {
    "id": 23,
    "brand_name": "Januvia 100",
    "aliases": [
      "Januvia 100mg",
      "Sitagliptin 100"
    ],
    "chemical_salt": "Sitagliptin Phosphate 100mg",
    "strength": "100mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 385,
    "jan_aushadhi_rate": 48,
    "generic_salt_name": "Sitagliptin Tablets IP 100mg",
    "generic_salt_name_hi": "सिटाग्लिप्टिन टैबलेट IP 100mg",
    "rx_required": true,
    "precautions_hi": "दिन में एक बार डॉक्टर के निर्देशानुसार लें। किडनी कार्यक्षमता के अनुसार खुराक डॉक्टर तय करते हैं।",
    "precautions_en": "Take once daily as prescribed. Dose adjustment may be needed based on kidney function.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में भोजन के बाद बढ़ने वाली शुगर के नियंत्रण हेतु।",
    "disease_purpose_en": "Helps manage blood sugar levels in Type-2 diabetes.",
    "catalog_code": "AM-1023",
    "savings_amount": 337,
    "savings_pct": 88,
    "precautions": "दिन में एक बार डॉक्टर के निर्देशानुसार लें। किडनी कार्यक्षमता के अनुसार खुराक डॉक्टर तय करते हैं।",
    "disease_purpose": "टाइप-2 डायबिटीज में भोजन के बाद बढ़ने वाली शुगर के नियंत्रण हेतु।",
    "pmbjp_code": "PMBJP-0505",
    "source_registry": "CDSCO",
    "salt_components": [
      "Sitagliptin Phosphate 100mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 52
  },
  {
    "id": 24,
    "brand_name": "Atorva 10",
    "aliases": [
      "Lipitor 10mg",
      "Atorvastatin 10"
    ],
    "chemical_salt": "Atorvastatin Calcium IP 10mg",
    "strength": "10mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 115,
    "jan_aushadhi_rate": 14.2,
    "generic_salt_name": "Atorvastatin Tablets IP 10mg",
    "generic_salt_name_hi": "एटोर्वास्टेटिन टैबलेट IP 10mg",
    "rx_required": true,
    "precautions_hi": "आमतौर पर शाम/रात में एक तय समय पर लें। असामान्य मांसपेशियों में दर्द होने पर डॉक्टर को बताएं।",
    "precautions_en": "Usually taken in the evening at a consistent time. Report unusual muscle pain to your doctor.",
    "disease_purpose_hi": "कोलेस्ट्रॉल (LDL) कम करने और हृदय रोग जोखिम घटाने में सहायक।",
    "disease_purpose_en": "Lowers LDL cholesterol and helps reduce cardiovascular risk.",
    "catalog_code": "AM-1024",
    "savings_amount": 100.8,
    "savings_pct": 88,
    "precautions": "आमतौर पर शाम/रात में एक तय समय पर लें। असामान्य मांसपेशियों में दर्द होने पर डॉक्टर को बताएं।",
    "disease_purpose": "कोलेस्ट्रॉल (LDL) कम करने और हृदय रोग जोखिम घटाने में सहायक।",
    "pmbjp_code": "PMBJP-0403",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Atorvastatin Calcium IP 10mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cholesterol",
      "cardiac",
      "dyslipidemia"
    ],
    "nlem_ceiling_price": 16
  },
  {
    "id": 25,
    "brand_name": "Rosuvas 10",
    "aliases": [
      "Rosuvas 10mg",
      "Rosuvastatin 10"
    ],
    "chemical_salt": "Rosuvastatin IP 10mg",
    "strength": "10mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 178,
    "jan_aushadhi_rate": 26,
    "generic_salt_name": "Rosuvastatin Tablets IP 10mg",
    "generic_salt_name_hi": "रोसुवास्टेटिन टैबलेट IP 10mg",
    "rx_required": true,
    "precautions_hi": "नियमित समय पर लें। डॉक्टर से पूछे बिना बंद न करें; लिवर/लिपिड जांच कराते रहें।",
    "precautions_en": "Take at the same time daily. Do not stop without medical advice; follow scheduled lipid/liver tests.",
    "disease_purpose_hi": "खराब कोलेस्ट्रॉल नियंत्रित करने और हृदय सुरक्षा के लिए निर्धारित।",
    "disease_purpose_en": "Prescribed to lower cholesterol and support heart health.",
    "catalog_code": "AM-1025",
    "savings_amount": 152,
    "savings_pct": 85,
    "precautions": "नियमित समय पर लें। डॉक्टर से पूछे बिना बंद न करें; लिवर/लिपिड जांच कराते रहें।",
    "disease_purpose": "खराब कोलेस्ट्रॉल नियंत्रित करने और हृदय सुरक्षा के लिए निर्धारित।",
    "pmbjp_code": "PMBJP-0404",
    "source_registry": "PMBJP",
    "salt_components": [
      "Rosuvastatin IP 10mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cholesterol",
      "cardiac",
      "dyslipidemia"
    ],
    "nlem_ceiling_price": 28.5
  },
  {
    "id": 26,
    "brand_name": "Augmentin 625 Duo",
    "aliases": [
      "Amoxyclav 625",
      "Amoxicillin Clavulanate 625"
    ],
    "chemical_salt": "Amoxicillin (500mg) + Clavulanic Acid (125mg)",
    "strength": "625mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 205,
    "jan_aushadhi_rate": 60,
    "generic_salt_name": "Amoxicillin 500mg + Potassium Clavulanate 125mg Tablets IP",
    "generic_salt_name_hi": "अमोक्सिसिलिन 500mg + पोटेशियम क्लैवुलेनेट 125mg टैबलेट IP",
    "rx_required": true,
    "precautions_hi": "पेनिसिलिन एलर्जी हो तो बिल्कुल न लें। केवल डॉक्टर की पर्ची पर ही लें और पूरा कोर्स करें।",
    "precautions_en": "Avoid if allergic to penicillin. Prescription-only; complete the full doctor-directed course.",
    "disease_purpose_hi": "डॉक्टर द्वारा प्रमाणित बैक्टीरियल संक्रमण (गले, कान, छाती, दांत आदि) के लिए।",
    "disease_purpose_en": "Prescription antibiotic for bacterial infections (throat, ear, chest, dental, etc.).",
    "catalog_code": "AM-1026",
    "savings_amount": 145,
    "savings_pct": 71,
    "precautions": "पेनिसिलिन एलर्जी हो तो बिल्कुल न लें। केवल डॉक्टर की पर्ची पर ही लें और पूरा कोर्स करें।",
    "disease_purpose": "डॉक्टर द्वारा प्रमाणित बैक्टीरियल संक्रमण (गले, कान, छाती, दांत आदि) के लिए।",
    "pmbjp_code": "PMBJP-0601",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Amoxicillin (500mg)",
      "Clavulanic Acid (125mg)"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "bacterial_infection",
      "throat_infection",
      "respiratory_infection",
      "dental_infection"
    ],
    "nlem_ceiling_price": 65
  },
  {
    "id": 27,
    "brand_name": "Azithral 500",
    "aliases": [
      "Azithromycin 500"
    ],
    "chemical_salt": "Azithromycin IP 500mg",
    "strength": "500mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "5 Tablets / Strip",
    "pack_size_hi": "5 गोलियां / स्ट्रिप",
    "branded_mrp": 135,
    "jan_aushadhi_rate": 38,
    "generic_salt_name": "Azithromycin Tablets IP 500mg",
    "generic_salt_name_hi": "एजिथ्रोमाइसिन टैबलेट IP 500mg",
    "rx_required": true,
    "precautions_hi": "सामान्य जुकाम या वायरल बुखार में स्वयं एंटीबायोटिक न लें। केवल डॉक्टर द्वारा बताए दिन तक पूरा कोर्स करें।",
    "precautions_en": "Do not self-medicate antibiotics for viral colds. Complete only the doctor-prescribed course.",
    "disease_purpose_hi": "बैक्टीरियल श्वसन, गले, कान व त्वचा संक्रमण हेतु।",
    "disease_purpose_en": "Prescription antibiotic for selected bacterial infections.",
    "catalog_code": "AM-1027",
    "savings_amount": 97,
    "savings_pct": 72,
    "precautions": "सामान्य जुकाम या वायरल बुखार में स्वयं एंटीबायोटिक न लें। केवल डॉक्टर द्वारा बताए दिन तक पूरा कोर्स करें।",
    "disease_purpose": "बैक्टीरियल श्वसन, गले, कान व त्वचा संक्रमण हेतु।",
    "pmbjp_code": "PMBJP-0602",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Azithromycin IP 500mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "bacterial_infection",
      "throat_infection",
      "respiratory_infection"
    ],
    "nlem_ceiling_price": 42
  },
  {
    "id": 28,
    "brand_name": "Taxim-O 200",
    "aliases": [
      "Cefixime 200"
    ],
    "chemical_salt": "Cefixime IP 200mg",
    "strength": "200mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 118,
    "jan_aushadhi_rate": 42,
    "generic_salt_name": "Cefixime Dispersible Tablets IP 200mg",
    "generic_salt_name_hi": "सेफिक्साइम डिस्पर्सिबल टैबलेट IP 200mg",
    "rx_required": true,
    "precautions_hi": "पर्ची आधारित एंटीबायोटिक। सेफालोस्पोरिन या पेनिसिलिन एलर्जी हो तो डॉक्टर को पहले बताएं।",
    "precautions_en": "Prescription-only antibiotic. Inform your doctor of any cephalosporin or penicillin allergy.",
    "disease_purpose_hi": "टाइफाइड, मूत्र संक्रमण (UTI) व कुछ बैक्टीरियल संक्रमणों के लिए।",
    "disease_purpose_en": "Prescription antibiotic for typhoid, UTI, and certain bacterial infections.",
    "catalog_code": "AM-1028",
    "savings_amount": 76,
    "savings_pct": 64,
    "precautions": "पर्ची आधारित एंटीबायोटिक। सेफालोस्पोरिन या पेनिसिलिन एलर्जी हो तो डॉक्टर को पहले बताएं।",
    "disease_purpose": "टाइफाइड, मूत्र संक्रमण (UTI) व कुछ बैक्टीरियल संक्रमणों के लिए।",
    "pmbjp_code": "PMBJP-0603",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Cefixime IP 200mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "typhoid",
      "uti",
      "bacterial_infection"
    ],
    "nlem_ceiling_price": 46
  },
  {
    "id": 29,
    "brand_name": "Cifran 500",
    "aliases": [
      "Ciprofloxacin 500"
    ],
    "chemical_salt": "Ciprofloxacin IP 500mg",
    "strength": "500mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 45,
    "jan_aushadhi_rate": 14.5,
    "generic_salt_name": "Ciprofloxacin Tablets IP 500mg",
    "generic_salt_name_hi": "सिप्रोफ्लोक्सासिन टैबलेट IP 500mg",
    "rx_required": true,
    "precautions_hi": "दूध, दही या कैल्शियम/आयरन सप्लीमेंट के साथ न लें (कम से कम 2 घंटे का अंतर रखें)। केवल डॉक्टर सलाह से लें।",
    "precautions_en": "Avoid taking with dairy, calcium, or iron supplements (keep a 2-hour gap). Prescription only.",
    "disease_purpose_hi": "डॉक्टर द्वारा निर्धारित पेट, दस्त या मूत्र संबंधी बैक्टीरियल संक्रमण में।",
    "disease_purpose_en": "Prescription antibiotic for specific bacterial GI or urinary infections.",
    "catalog_code": "AM-1029",
    "savings_amount": 30.5,
    "savings_pct": 68,
    "precautions": "दूध, दही या कैल्शियम/आयरन सप्लीमेंट के साथ न लें (कम से कम 2 घंटे का अंतर रखें)। केवल डॉक्टर सलाह से लें।",
    "disease_purpose": "डॉक्टर द्वारा निर्धारित पेट, दस्त या मूत्र संबंधी बैक्टीरियल संक्रमण में।",
    "pmbjp_code": "PMBJP-0604",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ciprofloxacin IP 500mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "uti",
      "gi_infection",
      "bacterial_infection",
      "diarrhea"
    ],
    "nlem_ceiling_price": 16
  },
  {
    "id": 30,
    "brand_name": "Flagyl 400",
    "aliases": [
      "Metronidazole 400"
    ],
    "chemical_salt": "Metronidazole IP 400mg",
    "strength": "400mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 24,
    "jan_aushadhi_rate": 7.5,
    "generic_salt_name": "Metronidazole Tablets IP 400mg",
    "generic_salt_name_hi": "मेट्रोनिडाजोल टैबलेट IP 400mg",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। दवा चलने के दौरान और बंद करने के 48 घंटे बाद तक शराब बिल्कुल न लें।",
    "precautions_en": "Take after food. Strictly avoid alcohol during treatment and for 48 hours afterwards.",
    "disease_purpose_hi": "अमीबिक पेचिश, पेट व दांत/मसूड़ों के कुछ संक्रमणों के लिए।",
    "disease_purpose_en": "Prescribed for amoebic GI infections and certain anaerobic/dental infections.",
    "catalog_code": "AM-1030",
    "savings_amount": 16.5,
    "savings_pct": 69,
    "precautions": "भोजन के बाद लें। दवा चलने के दौरान और बंद करने के 48 घंटे बाद तक शराब बिल्कुल न लें।",
    "disease_purpose": "अमीबिक पेचिश, पेट व दांत/मसूड़ों के कुछ संक्रमणों के लिए।",
    "pmbjp_code": "PMBJP-0605",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Metronidazole IP 400mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "amoebiasis",
      "diarrhea",
      "stomach_infection",
      "dental_infection"
    ],
    "nlem_ceiling_price": 8.5
  },
  {
    "id": 31,
    "brand_name": "Montair-LC",
    "aliases": [
      "Montelukast Levocetirizine"
    ],
    "chemical_salt": "Montelukast (10mg) + Levocetirizine (5mg)",
    "strength": "10mg + 5mg",
    "category": "respiratory",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 198,
    "jan_aushadhi_rate": 31,
    "generic_salt_name": "Levocetirizine 5mg + Montelukast 10mg Tablets",
    "generic_salt_name_hi": "लेवोसेटिरिज़िन 5mg + मॉन्टेलुकास्ट 10mg टैबलेट",
    "rx_required": true,
    "precautions_hi": "आमतौर पर शाम/रात में लें। हल्की नींद आ सकती है; अचानक सांस फूलने पर यह इमरजेंसी दवा नहीं है — 112 पर कॉल करें।",
    "precautions_en": "Usually taken in the evening. May cause drowsiness; not a rescue medicine for acute asthma attacks — call 112.",
    "disease_purpose_hi": "एलर्जिक जुकाम, छींक, नाक बहने और सांस नली की एलर्जी के प्रबंधन में।",
    "disease_purpose_en": "Helps manage allergic rhinitis, sneezing, and chronic allergy symptoms.",
    "catalog_code": "AM-1031",
    "savings_amount": 167,
    "savings_pct": 84,
    "precautions": "आमतौर पर शाम/रात में लें। हल्की नींद आ सकती है; अचानक सांस फूलने पर यह इमरजेंसी दवा नहीं है — 112 पर कॉल करें।",
    "disease_purpose": "एलर्जिक जुकाम, छींक, नाक बहने और सांस नली की एलर्जी के प्रबंधन में।",
    "pmbjp_code": "PMBJP-0701",
    "source_registry": "PMBJP",
    "salt_components": [
      "Montelukast (10mg)",
      "Levocetirizine (5mg)"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "allergy",
      "allergic_rhinitis",
      "cough",
      "wheezing"
    ],
    "nlem_ceiling_price": 34
  },
  {
    "id": 32,
    "brand_name": "Cetzine 10",
    "aliases": [
      "Cetzine 10mg",
      "Cetirizine 10"
    ],
    "chemical_salt": "Cetirizine Hydrochloride IP 10mg",
    "strength": "10mg",
    "category": "respiratory",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 24,
    "jan_aushadhi_rate": 4.5,
    "generic_salt_name": "Cetirizine Tablets IP 10mg",
    "generic_salt_name_hi": "सेटिरिज़िन टैबलेट IP 10mg",
    "rx_required": false,
    "precautions_hi": "नींद या सुस्ती आ सकती है, अतः वाहन या मशीन चलाने से बचें। चेहरे/गले में सूजन हो तो तुरंत 112 पर कॉल करें।",
    "precautions_en": "May cause drowsiness; avoid driving if affected. Call 112 immediately for facial or throat swelling.",
    "disease_purpose_hi": "खुजली, पित्ती (एलर्जी), छींक और नाक बहने से राहत के लिए।",
    "disease_purpose_en": "Relief from itching, hives, sneezing, and seasonal allergies.",
    "catalog_code": "AM-1032",
    "savings_amount": 19.5,
    "savings_pct": 81,
    "precautions": "नींद या सुस्ती आ सकती है, अतः वाहन या मशीन चलाने से बचें। चेहरे/गले में सूजन हो तो तुरंत 112 पर कॉल करें।",
    "disease_purpose": "खुजली, पित्ती (एलर्जी), छींक और नाक बहने से राहत के लिए।",
    "pmbjp_code": "PMBJP-0702",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Cetirizine Hydrochloride IP 10mg"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "allergy",
      "itching",
      "urticaria",
      "cold",
      "sneezing"
    ],
    "nlem_ceiling_price": 5.2
  },
  {
    "id": 33,
    "brand_name": "Allegra 120",
    "aliases": [
      "Fexofenadine 120"
    ],
    "chemical_salt": "Fexofenadine Hydrochloride 120mg",
    "strength": "120mg",
    "category": "respiratory",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 218,
    "jan_aushadhi_rate": 34,
    "generic_salt_name": "Fexofenadine Tablets IP 120mg",
    "generic_salt_name_hi": "फेक्सोफेनाडाइन टैबलेट IP 120mg",
    "rx_required": false,
    "precautions_hi": "फलों के रस (संतरा/सेब) की जगह सादे पानी से लें। एंटासिड के साथ अंतर रखें।",
    "precautions_en": "Take with plain water rather than fruit juice. Separate timing from antacids.",
    "disease_purpose_hi": "मौसमी एलर्जी, छींक और त्वचा पर चकत्तों से राहत (कम नींद आने वाला विकल्प)।",
    "disease_purpose_en": "Non-drowsy relief from seasonal allergic rhinitis and skin allergy symptoms.",
    "catalog_code": "AM-1033",
    "savings_amount": 184,
    "savings_pct": 84,
    "precautions": "फलों के रस (संतरा/सेब) की जगह सादे पानी से लें। एंटासिड के साथ अंतर रखें।",
    "disease_purpose": "मौसमी एलर्जी, छींक और त्वचा पर चकत्तों से राहत (कम नींद आने वाला विकल्प)।",
    "pmbjp_code": "PMBJP-0703",
    "source_registry": "PMBJP",
    "salt_components": [
      "Fexofenadine Hydrochloride 120mg"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "allergy",
      "skin_allergy",
      "sneezing"
    ],
    "nlem_ceiling_price": 38
  },
  {
    "id": 34,
    "brand_name": "Ascoril-LS",
    "aliases": [
      "Ambroxol Levosalbutamol Syrup"
    ],
    "chemical_salt": "Levosalbutamol + Ambroxol + Guaiphenesin",
    "strength": "100ml Syrup",
    "category": "respiratory",
    "form": "syrup",
    "pack_size_en": "100ml Syrup Bottle",
    "pack_size_hi": "100ml सिरप बोतल",
    "branded_mrp": 125,
    "jan_aushadhi_rate": 28,
    "generic_salt_name": "Ambroxol + Levosalbutamol + Guaiphenesin Syrup",
    "generic_salt_name_hi": "एम्ब्रॉक्सोल + लेवोसालबुटामोल + गुआइफेनेसिन सिरप",
    "rx_required": true,
    "precautions_hi": "बोतल अच्छी तरह हिलाएं और नापने वाले ढक्कन से डॉक्टर की बताई मात्रा ही लें। बच्चों में केवल बाल रोग विशेषज्ञ की सलाह से दें।",
    "precautions_en": "Shake well and measure strictly using a dosing cap as prescribed. Consult a doctor for children.",
    "disease_purpose_hi": "बलगम वाली खांसी में कफ को ढीला करने और सांस नली खोलने में सहायक।",
    "disease_purpose_en": "Mucolytic bronchodilator syrup prescribed for productive (wet) cough.",
    "catalog_code": "AM-1034",
    "savings_amount": 97,
    "savings_pct": 78,
    "precautions": "बोतल अच्छी तरह हिलाएं और नापने वाले ढक्कन से डॉक्टर की बताई मात्रा ही लें। बच्चों में केवल बाल रोग विशेषज्ञ की सलाह से दें।",
    "disease_purpose": "बलगम वाली खांसी में कफ को ढीला करने और सांस नली खोलने में सहायक।",
    "pmbjp_code": "PMBJP-0704",
    "source_registry": "CDSCO",
    "salt_components": [
      "Levosalbutamol",
      "Ambroxol",
      "Guaiphenesin"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "wet_cough",
      "cough",
      "bronchitis"
    ],
    "nlem_ceiling_price": 32
  },
  {
    "id": 35,
    "brand_name": "Thyronorm 50mcg",
    "aliases": [
      "Thyroxine 50mcg",
      "Levothyroxine 50mcg"
    ],
    "chemical_salt": "Thyroxine Sodium IP 50mcg",
    "strength": "50mcg",
    "category": "general",
    "form": "tablet",
    "pack_size_en": "100 Tablets / Bottle",
    "pack_size_hi": "100 गोलियां / बोतल",
    "branded_mrp": 165,
    "jan_aushadhi_rate": 24,
    "generic_salt_name": "Thyroxine Sodium Tablets IP 50mcg",
    "generic_salt_name_hi": "थायरॉक्सिन सोडियम टैबलेट IP 50mcg",
    "rx_required": true,
    "precautions_hi": "सुबह खाली पेट सादे पानी से लें (चाय/नाश्ते से 30–60 मिनट पहले)। ब्रांड/डोज़ बदलने पर डॉक्टर से TSH जांच कराएं।",
    "precautions_en": "Take on an empty stomach with water 30–60 min before tea/food. Consult your doctor for TSH monitoring if changing brand.",
    "disease_purpose_hi": "हाइपोथायरायडिज्म (कम थायरॉयड हार्मोन) के नियमित उपचार हेतु।",
    "disease_purpose_en": "Daily hormone replacement prescribed for hypothyroidism.",
    "catalog_code": "AM-1035",
    "savings_amount": 141,
    "savings_pct": 85,
    "precautions": "सुबह खाली पेट सादे पानी से लें (चाय/नाश्ते से 30–60 मिनट पहले)। ब्रांड/डोज़ बदलने पर डॉक्टर से TSH जांच कराएं।",
    "disease_purpose": "हाइपोथायरायडिज्म (कम थायरॉयड हार्मोन) के नियमित उपचार हेतु।",
    "pmbjp_code": "PMBJP-0901",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Thyroxine Sodium IP 50mcg"
    ],
    "therapeutic_class": "Endocrine & Thyroid",
    "indications": [
      "hypothyroidism",
      "thyroid"
    ],
    "nlem_ceiling_price": 26.5
  },
  {
    "id": 36,
    "brand_name": "Shelcal 500",
    "aliases": [
      "Calcium Vitamin D3 500"
    ],
    "chemical_salt": "Calcium Carbonate (500mg) + Vitamin D3 (250 IU)",
    "strength": "500mg + 250 IU",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 131,
    "jan_aushadhi_rate": 20,
    "generic_salt_name": "Calcium 500mg with Vitamin D3 250 IU Tablets IP",
    "generic_salt_name_hi": "कैल्शियम 500mg + विटामिन D3 250 IU टैबलेट IP",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद लें। आयरन या थायरॉयड की दवा के साथ कम से कम 2 घंटे का अंतर रखें।",
    "precautions_en": "Take after meals. Keep at least a 2-hour gap from iron or thyroid medicines.",
    "disease_purpose_hi": "कैल्शियम व विटामिन D3 की कमी दूर करने और हड्डियों की मजबूती के लिए।",
    "disease_purpose_en": "Supports bone health and helps address calcium/Vitamin D deficiency.",
    "catalog_code": "AM-1036",
    "savings_amount": 111,
    "savings_pct": 85,
    "precautions": "भोजन के बाद लें। आयरन या थायरॉयड की दवा के साथ कम से कम 2 घंटे का अंतर रखें।",
    "disease_purpose": "कैल्शियम व विटामिन D3 की कमी दूर करने और हड्डियों की मजबूती के लिए।",
    "pmbjp_code": "PMBJP-0801",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Calcium Carbonate (500mg)",
      "Vitamin D3 (250 IU)"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "calcium_deficiency",
      "bone_health",
      "vitamin_d"
    ],
    "nlem_ceiling_price": 22
  },
  {
    "id": 37,
    "brand_name": "Becosules Z",
    "aliases": [
      "Vitamin B Complex Zinc"
    ],
    "chemical_salt": "Vitamin B-Complex + Vitamin C + Zinc",
    "strength": "Capsule",
    "category": "vitamin",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 56,
    "jan_aushadhi_rate": 12,
    "generic_salt_name": "Vitamin B Complex with Vitamin C & Zinc Capsules",
    "generic_salt_name_hi": "विटामिन B-कॉम्प्लेक्स + विटामिन C + जिंक कैप्सूल",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद दिन में एक कैप्सूल लें। अत्यधिक सप्लीमेंट बिना सलाह न लें।",
    "precautions_en": "Take one capsule after a meal. Avoid taking multiple overlapping supplements without advice.",
    "disease_purpose_hi": "विटामिन की कमी, मुंह के छालों और कमजोरी में सहायक सप्लीमेंट।",
    "disease_purpose_en": "Supplement for B-vitamin, Vitamin C, and zinc deficiency.",
    "catalog_code": "AM-1037",
    "savings_amount": 44,
    "savings_pct": 79,
    "precautions": "भोजन के बाद दिन में एक कैप्सूल लें। अत्यधिक सप्लीमेंट बिना सलाह न लें।",
    "disease_purpose": "विटामिन की कमी, मुंह के छालों और कमजोरी में सहायक सप्लीमेंट।",
    "pmbjp_code": "PMBJP-0802",
    "source_registry": "PMBJP",
    "salt_components": [
      "Vitamin B-Complex",
      "Vitamin C",
      "Zinc"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "vitamin_deficiency",
      "mouth_ulcer",
      "weakness"
    ],
    "nlem_ceiling_price": 14
  },
  {
    "id": 38,
    "brand_name": "Neurobion Forte",
    "aliases": [
      "Vitamin B1 B6 B12"
    ],
    "chemical_salt": "Vitamin B1 + B6 + B12 (Cyanocobalamin)",
    "strength": "Multi-Vitamin Tablet",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 42,
    "jan_aushadhi_rate": 9.2,
    "generic_salt_name": "Vitamin B1 + B6 + B12 Tablets",
    "generic_salt_name_hi": "विटामिन B1 + B6 + B12 टैबलेट",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद पानी के साथ लें। हाथ-पैर में लगातार सुन्नपन हो तो डॉक्टर से मूल कारण की जांच कराएं।",
    "precautions_en": "Take after food with water. Seek medical evaluation for persistent numbness or tingling.",
    "disease_purpose_hi": "विटामिन B की कमी और नसों की कमजोरी में सहायक सप्लीमेंट।",
    "disease_purpose_en": "Supports nerve health and treats Vitamin B1/B6/B12 deficiency.",
    "catalog_code": "AM-1038",
    "savings_amount": 32.8,
    "savings_pct": 78,
    "precautions": "भोजन के बाद पानी के साथ लें। हाथ-पैर में लगातार सुन्नपन हो तो डॉक्टर से मूल कारण की जांच कराएं।",
    "disease_purpose": "विटामिन B की कमी और नसों की कमजोरी में सहायक सप्लीमेंट।",
    "pmbjp_code": "PMBJP-0803",
    "source_registry": "PMBJP",
    "salt_components": [
      "Vitamin B1",
      "B6",
      "B12 (Cyanocobalamin)"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "neuropathy",
      "vitamin_b12_deficiency",
      "weakness"
    ],
    "nlem_ceiling_price": 11
  },
  {
    "id": 39,
    "brand_name": "Orofer-XT",
    "aliases": [
      "Ferrous Ascorbate Folic Acid"
    ],
    "chemical_salt": "Ferrous Ascorbate (100mg Iron) + Folic Acid (1.5mg)",
    "strength": "100mg + 1.5mg",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 185,
    "jan_aushadhi_rate": 24.5,
    "generic_salt_name": "Ferrous Ascorbate 100mg + Folic Acid 1.5mg Tablets",
    "generic_salt_name_hi": "फेरस एस्कॉर्बेट 100mg + फोलिक एसिड 1.5mg टैबलेट",
    "rx_required": false,
    "precautions_hi": "चाय, कॉफी, दूध या कैल्शियम के साथ न लें। पेट खराब या गहरा मल सामान्य हो सकता है।",
    "precautions_en": "Avoid taking with tea, coffee, milk, or calcium. Mild stomach upset or dark stools can occur.",
    "disease_purpose_hi": "आयरन की कमी (एनीमिया) और लो हीमोग्लोबिन में सहायक।",
    "disease_purpose_en": "Iron and folic acid supplement for anemia management.",
    "catalog_code": "AM-1039",
    "savings_amount": 160.5,
    "savings_pct": 87,
    "precautions": "चाय, कॉफी, दूध या कैल्शियम के साथ न लें। पेट खराब या गहरा मल सामान्य हो सकता है।",
    "disease_purpose": "आयरन की कमी (एनीमिया) और लो हीमोग्लोबिन में सहायक।",
    "pmbjp_code": "PMBJP-0804",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ferrous Ascorbate (100mg Iron)",
      "Folic Acid (1.5mg)"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "anemia",
      "iron_deficiency",
      "low_hemoglobin"
    ],
    "nlem_ceiling_price": 27
  },
  {
    "id": 40,
    "brand_name": "Uprise-D3 60K",
    "aliases": [
      "Cholecalciferol 60000 IU",
      "Vitamin D3 Weekly"
    ],
    "chemical_salt": "Cholecalciferol (Vitamin D3) 60,000 IU",
    "strength": "60,000 IU",
    "category": "vitamin",
    "form": "weekly_capsule",
    "pack_size_en": "4 Capsules / 60,000 IU Weekly",
    "pack_size_hi": "4 कैप्सूल / 60,000 IU साप्ताहिक",
    "branded_mrp": 310,
    "jan_aushadhi_rate": 45,
    "generic_salt_name": "Cholecalciferol (Vitamin D3) Capsules IP 60,000 IU",
    "generic_salt_name_hi": "कोलेकैल्सीफेरॉल (विटामिन D3) कैप्सूल IP 60,000 IU",
    "rx_required": true,
    "precautions_hi": "यह रोज़ खाने की दवा नहीं है — सामान्यतः सप्ताह में केवल 1 बार भोजन या दूध के साथ (डॉक्टर की सलाह अनुसार) लें।",
    "precautions_en": "NOT for daily use — typically taken once weekly with a meal or milk strictly as directed by your doctor.",
    "disease_purpose_hi": "विटामिन D की गंभीर कमी के साप्ताहिक उपचार हेतु।",
    "disease_purpose_en": "Weekly high-dose Vitamin D3 therapy for diagnosed deficiency.",
    "catalog_code": "AM-1040",
    "savings_amount": 265,
    "savings_pct": 85,
    "precautions": "यह रोज़ खाने की दवा नहीं है — सामान्यतः सप्ताह में केवल 1 बार भोजन या दूध के साथ (डॉक्टर की सलाह अनुसार) लें।",
    "disease_purpose": "विटामिन D की गंभीर कमी के साप्ताहिक उपचार हेतु।",
    "pmbjp_code": "PMBJP-0805",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Cholecalciferol (Vitamin D3) 60,000 IU"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "vitamin_d_deficiency",
      "bone_health"
    ],
    "nlem_ceiling_price": 49
  },
  {
    "id": 41,
    "brand_name": "Razo 20",
    "aliases": [
      "Rabeprazole 20"
    ],
    "chemical_salt": "Rabeprazole Sodium IP 20mg",
    "strength": "20mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 140,
    "jan_aushadhi_rate": 18,
    "generic_salt_name": "Rabeprazole Sodium Gastro-resistant Tablets IP 20mg",
    "generic_salt_name_hi": "रेबेप्राजोल सोडियम टैबलेट IP 20mg",
    "rx_required": true,
    "precautions_hi": "सुबह नाश्ते से पहले खाली पेट साबुत निगलें। लंबे समय तक बिना सलाह न लें।",
    "precautions_en": "Swallow whole on an empty stomach before breakfast. Do not continue long term without medical review.",
    "disease_purpose_hi": "एसिडिटी, सीने में जलन और गैस्ट्रिक अल्सर नियंत्रण में सहायक।",
    "disease_purpose_en": "Reduces stomach acid for GERD, heartburn, and peptic ulcers.",
    "catalog_code": "AM-1041",
    "savings_amount": 122,
    "savings_pct": 87,
    "precautions": "सुबह नाश्ते से पहले खाली पेट साबुत निगलें। लंबे समय तक बिना सलाह न लें।",
    "disease_purpose": "एसिडिटी, सीने में जलन और गैस्ट्रिक अल्सर नियंत्रण में सहायक।",
    "pmbjp_code": "PMBJP-0206",
    "source_registry": "PMBJP",
    "salt_components": [
      "Rabeprazole Sodium IP 20mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "gerd",
      "heartburn",
      "stomach_pain"
    ],
    "nlem_ceiling_price": 20
  },
  {
    "id": 42,
    "brand_name": "Galvus 50",
    "aliases": [
      "Vildagliptin 50",
      "Galvus 50mg"
    ],
    "chemical_salt": "Vildagliptin IP 50mg",
    "strength": "50mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 280,
    "jan_aushadhi_rate": 42,
    "generic_salt_name": "Vildagliptin Tablets IP 50mg",
    "generic_salt_name_hi": "विल्डाग्लिप्टिन टैबलेट IP 50mg",
    "rx_required": true,
    "precautions_hi": "डॉक्टर के निर्देशानुसार लें। नियमित ब्लड शुगर और लिवर फंक्शन जांच कराते रहें।",
    "precautions_en": "Take as prescribed. Keep up with routine blood sugar and liver monitoring.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण के लिए।",
    "disease_purpose_en": "DPP-4 inhibitor prescribed for blood sugar control in Type-2 diabetes.",
    "catalog_code": "AM-1042",
    "savings_amount": 238,
    "savings_pct": 85,
    "precautions": "डॉक्टर के निर्देशानुसार लें। नियमित ब्लड शुगर और लिवर फंक्शन जांच कराते रहें।",
    "disease_purpose": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण के लिए।",
    "pmbjp_code": "PMBJP-0506",
    "source_registry": "CDSCO",
    "salt_components": [
      "Vildagliptin IP 50mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 46
  },
  {
    "id": 43,
    "brand_name": "Calpol 650",
    "aliases": [
      "Paracetamol 650",
      "Acetaminophen 650"
    ],
    "chemical_salt": "Paracetamol IP 650mg",
    "strength": "650mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 35,
    "jan_aushadhi_rate": 12.5,
    "generic_salt_name": "Paracetamol IP 650mg",
    "generic_salt_name_hi": "Paracetamol IP 650mg",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद लें। 24 घंटे में 4 ग्राम से अधिक पैरासिटामोल न लें।",
    "precautions_en": "Take after food. Do not exceed 4g Paracetamol in 24 hours.",
    "disease_purpose_hi": "बुखार और हल्के से मध्यम दर्द से राहत के लिए।",
    "disease_purpose_en": "Reduces fever and mild-to-moderate pain.",
    "catalog_code": "AM-1043",
    "savings_amount": 22.5,
    "savings_pct": 64,
    "precautions": "भोजन के बाद लें। 24 घंटे में 4 ग्राम से अधिक पैरासिटामोल न लें।",
    "disease_purpose": "बुखार और हल्के से मध्यम दर्द से राहत के लिए।",
    "pmbjp_code": "PMBJP-0108",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Paracetamol IP 650mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "fever",
      "headache",
      "body_pain"
    ],
    "nlem_ceiling_price": 14
  },
  {
    "id": 44,
    "brand_name": "Brufen 400",
    "aliases": [
      "Ibuprofen 400"
    ],
    "chemical_salt": "Ibuprofen IP 400mg",
    "strength": "400mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 29,
    "jan_aushadhi_rate": 8.4,
    "generic_salt_name": "Ibuprofen IP 400mg",
    "generic_salt_name_hi": "Ibuprofen IP 400mg",
    "rx_required": false,
    "precautions_hi": "भोजन के साथ लें। पेट के अल्सर या किडनी रोग में न लें।",
    "precautions_en": "Always take with food. Avoid in peptic ulcer or kidney disease.",
    "disease_purpose_hi": "दर्द, बुखार और सूजन कम करने के लिए।",
    "disease_purpose_en": "NSAID for pain, fever, and inflammatory swelling.",
    "catalog_code": "AM-1044",
    "savings_amount": 20.6,
    "savings_pct": 71,
    "precautions": "भोजन के साथ लें। पेट के अल्सर या किडनी रोग में न लें।",
    "disease_purpose": "दर्द, बुखार और सूजन कम करने के लिए।",
    "pmbjp_code": "PMBJP-0109",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ibuprofen IP 400mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "body_pain",
      "toothache",
      "inflammation",
      "fever"
    ],
    "nlem_ceiling_price": 9.5
  },
  {
    "id": 45,
    "brand_name": "Nise 100",
    "aliases": [
      "Nimesulide 100"
    ],
    "chemical_salt": "Nimesulide IP 100mg",
    "strength": "100mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 98,
    "jan_aushadhi_rate": 9,
    "generic_salt_name": "Nimesulide IP 100mg",
    "generic_salt_name_hi": "Nimesulide IP 100mg",
    "rx_required": true,
    "precautions_hi": "12 वर्ष से कम बच्चों या लिवर रोगियों के लिए नहीं। केवल डॉक्टर की सलाह से कम अवधि के लिए।",
    "precautions_en": "Not for children under 12 years or patients with liver disease. Short-term prescription only.",
    "disease_purpose_hi": "तीव्र दर्द और सूजन में डॉक्टर की सलाह अनुसार।",
    "disease_purpose_en": "Acute inflammatory pain and musculoskeletal discomfort.",
    "catalog_code": "AM-1045",
    "savings_amount": 89,
    "savings_pct": 91,
    "precautions": "12 वर्ष से कम बच्चों या लिवर रोगियों के लिए नहीं। केवल डॉक्टर की सलाह से कम अवधि के लिए।",
    "disease_purpose": "तीव्र दर्द और सूजन में डॉक्टर की सलाह अनुसार।",
    "pmbjp_code": "PMBJP-0110",
    "source_registry": "CDSCO",
    "salt_components": [
      "Nimesulide IP 100mg"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "body_pain",
      "joint_pain",
      "toothache"
    ],
    "nlem_ceiling_price": 11
  },
  {
    "id": 46,
    "brand_name": "Sumo L",
    "aliases": [
      "Paracetamol Pediatric"
    ],
    "chemical_salt": "Paracetamol Oral Suspension IP 250mg/5ml",
    "strength": "250mg/5ml",
    "category": "pain",
    "form": "syrup",
    "pack_size_en": "60ml Suspension Bottle",
    "pack_size_hi": "60ml सस्पेंशन बोतल",
    "branded_mrp": 48,
    "jan_aushadhi_rate": 16,
    "generic_salt_name": "Paracetamol Oral Suspension IP 250mg/5ml",
    "generic_salt_name_hi": "Paracetamol Oral Suspension IP 250mg/5ml",
    "rx_required": false,
    "precautions_hi": "बच्चे के वजन के अनुसार बाल रोग विशेषज्ञ की बताई मात्रा ही दें।",
    "precautions_en": "Dose strictly by child weight as guided by a pediatrician.",
    "disease_purpose_hi": "बुखार और दर्द से राहत के लिए सिरप।",
    "disease_purpose_en": "Fever and pain relief suspension.",
    "catalog_code": "AM-1046",
    "savings_amount": 32,
    "savings_pct": 67,
    "precautions": "बच्चे के वजन के अनुसार बाल रोग विशेषज्ञ की बताई मात्रा ही दें।",
    "disease_purpose": "बुखार और दर्द से राहत के लिए सिरप।",
    "pmbjp_code": "PMBJP-0111",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Paracetamol Oral Suspension IP 250mg/5ml"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "fever",
      "pediatric_fever",
      "body_pain"
    ],
    "nlem_ceiling_price": 18
  },
  {
    "id": 47,
    "brand_name": "Drotin-M",
    "aliases": [
      "Drotaverine Mefenamic Acid"
    ],
    "chemical_salt": "Drotaverine (80mg) + Mefenamic Acid (250mg)",
    "strength": "80mg + 250mg",
    "category": "pain",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 138,
    "jan_aushadhi_rate": 22,
    "generic_salt_name": "Drotaverine (80mg) + Mefenamic Acid (250mg)",
    "generic_salt_name_hi": "Drotaverine (80mg) + Mefenamic Acid (250mg)",
    "rx_required": true,
    "precautions_hi": "भोजन के बाद लें। तेज़ बुखार या लगातार पेट दर्द बढ़ने पर तुरंत डॉक्टर को दिखाएं।",
    "precautions_en": "Take after meals. Seek urgent care if severe fever or persistent abdominal tenderness develops.",
    "disease_purpose_hi": "पेट की मरोड़, ऐंठन और दर्द से राहत के लिए।",
    "disease_purpose_en": "Antispasmodic relief for smooth muscle abdominal cramps and colic.",
    "catalog_code": "AM-1047",
    "savings_amount": 116,
    "savings_pct": 84,
    "precautions": "भोजन के बाद लें। तेज़ बुखार या लगातार पेट दर्द बढ़ने पर तुरंत डॉक्टर को दिखाएं।",
    "disease_purpose": "पेट की मरोड़, ऐंठन और दर्द से राहत के लिए।",
    "pmbjp_code": "PMBJP-0112",
    "source_registry": "PMBJP",
    "salt_components": [
      "Drotaverine (80mg)",
      "Mefenamic Acid (250mg)"
    ],
    "therapeutic_class": "Analgesics, Antipyretics & NSAIDs",
    "indications": [
      "stomach_pain",
      "abdominal_cramps",
      "spasm",
      "menstrual_pain"
    ],
    "nlem_ceiling_price": 25
  },
  {
    "id": 48,
    "brand_name": "Drotin DS",
    "aliases": [
      "Drotaverine 80"
    ],
    "chemical_salt": "Drotaverine Hydrochloride IP 80mg",
    "strength": "80mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 118,
    "jan_aushadhi_rate": 17.5,
    "generic_salt_name": "Drotaverine Hydrochloride IP 80mg",
    "generic_salt_name_hi": "Drotaverine Hydrochloride IP 80mg",
    "rx_required": true,
    "precautions_hi": "डॉक्टर की सलाह से लें; गंभीर पेट दर्द को छिपाने के लिए लगातार उपयोग न करें।",
    "precautions_en": "Use under medical advice; do not mask severe acute abdominal pain.",
    "disease_purpose_hi": "पेट व आंतों की ऐंठन और मरोड़ से राहत।",
    "disease_purpose_en": "Relieves gastrointestinal and biliary smooth muscle spasm.",
    "catalog_code": "AM-1048",
    "savings_amount": 100.5,
    "savings_pct": 85,
    "precautions": "डॉक्टर की सलाह से लें; गंभीर पेट दर्द को छिपाने के लिए लगातार उपयोग न करें।",
    "disease_purpose": "पेट व आंतों की ऐंठन और मरोड़ से राहत।",
    "pmbjp_code": "PMBJP-0207",
    "source_registry": "PMBJP",
    "salt_components": [
      "Drotaverine Hydrochloride IP 80mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "stomach_pain",
      "abdominal_cramps",
      "spasm"
    ],
    "nlem_ceiling_price": 19.5
  },
  {
    "id": 49,
    "brand_name": "Digene Gel",
    "aliases": [
      "Antacid Gel",
      "Magaldrate Simethicone"
    ],
    "chemical_salt": "Dried Aluminium Hydroxide + Magnesium Hydroxide + Simethicone",
    "strength": "200ml Suspension",
    "category": "gastro",
    "form": "syrup",
    "pack_size_en": "200ml Mint Bottle",
    "pack_size_hi": "200ml मिंट बोतल",
    "branded_mrp": 155,
    "jan_aushadhi_rate": 38,
    "generic_salt_name": "Dried Aluminium Hydroxide + Magnesium Hydroxide + Simethicone",
    "generic_salt_name_hi": "Dried Aluminium Hydroxide + Magnesium Hydroxide + Simethicone",
    "rx_required": false,
    "precautions_hi": "एंटीबायोटिक या आयरन की गोली से कम से कम 2 घंटे का अंतर रखें।",
    "precautions_en": "Keep a 2-hour gap from antibiotics or iron tablets.",
    "disease_purpose_hi": "गैस, एसिडिटी और सीने की जलन से तुरंत राहत।",
    "disease_purpose_en": "Fast-acting antacid and antiflatulent for gas and acidity.",
    "catalog_code": "AM-1049",
    "savings_amount": 117,
    "savings_pct": 75,
    "precautions": "एंटीबायोटिक या आयरन की गोली से कम से कम 2 घंटे का अंतर रखें।",
    "disease_purpose": "गैस, एसिडिटी और सीने की जलन से तुरंत राहत।",
    "pmbjp_code": "PMBJP-0208",
    "source_registry": "PMBJP",
    "salt_components": [
      "Dried Aluminium Hydroxide",
      "Magnesium Hydroxide",
      "Simethicone"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "acidity",
      "stomach_pain",
      "bloating",
      "heartburn",
      "indigestion"
    ],
    "nlem_ceiling_price": 42
  },
  {
    "id": 50,
    "brand_name": "Electral ORS",
    "aliases": [
      "ORS Powder",
      "WHO ORS"
    ],
    "chemical_salt": "Oral Rehydration Salts IP (WHO Formula)",
    "strength": "21.8g Sachet",
    "category": "gastro",
    "form": "powder",
    "pack_size_en": "21.8g Sachet (1 Litre)",
    "pack_size_hi": "21.8g सैशे (1 लीटर)",
    "branded_mrp": 22,
    "jan_aushadhi_rate": 6.5,
    "generic_salt_name": "Oral Rehydration Salts IP (WHO Formula)",
    "generic_salt_name_hi": "Oral Rehydration Salts IP (WHO Formula)",
    "rx_required": false,
    "precautions_hi": "पूरा पैकेट 1 लीटर साफ पानी में घोलें और 24 घंटे के भीतर उपयोग करें।",
    "precautions_en": "Dissolve entire sachet in 1 litre clean drinking water; consume within 24 hours.",
    "disease_purpose_hi": "दस्त, उल्टी या डिहाइड्रेशन में पानी और इलेक्ट्रोलाइट्स की पूर्ति।",
    "disease_purpose_en": "Restores water and essential electrolytes during diarrhea or heat exhaustion.",
    "catalog_code": "AM-1050",
    "savings_amount": 15.5,
    "savings_pct": 70,
    "precautions": "पूरा पैकेट 1 लीटर साफ पानी में घोलें और 24 घंटे के भीतर उपयोग करें।",
    "disease_purpose": "दस्त, उल्टी या डिहाइड्रेशन में पानी और इलेक्ट्रोलाइट्स की पूर्ति।",
    "pmbjp_code": "PMBJP-0209",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Oral Rehydration Salts IP (WHO Formula)"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "diarrhea",
      "dehydration",
      "vomiting",
      "stomach_pain",
      "gastroenteritis"
    ],
    "nlem_ceiling_price": 7.5
  },
  {
    "id": 51,
    "brand_name": "Econorm 250",
    "aliases": [
      "Saccharomyces Boulardii"
    ],
    "chemical_salt": "Saccharomyces boulardii 250mg",
    "strength": "250mg",
    "category": "gastro",
    "form": "sachet",
    "pack_size_en": "10 Sachets / Box",
    "pack_size_hi": "10 सैशे / बॉक्स",
    "branded_mrp": 280,
    "jan_aushadhi_rate": 55,
    "generic_salt_name": "Saccharomyces boulardii 250mg",
    "generic_salt_name_hi": "Saccharomyces boulardii 250mg",
    "rx_required": false,
    "precautions_hi": "बहुत गर्म पानी की जगह सामान्य पानी या दही में मिलाकर लें।",
    "precautions_en": "Mix in room-temperature water or curd, not very hot liquids.",
    "disease_purpose_hi": "दस्त के दौरान आंतों के स्वस्थ संतुलन में सहायक।",
    "disease_purpose_en": "Probiotic yeast supporting gut recovery during diarrhea.",
    "catalog_code": "AM-1051",
    "savings_amount": 225,
    "savings_pct": 80,
    "precautions": "बहुत गर्म पानी की जगह सामान्य पानी या दही में मिलाकर लें।",
    "disease_purpose": "दस्त के दौरान आंतों के स्वस्थ संतुलन में सहायक।",
    "pmbjp_code": "PMBJP-0210",
    "source_registry": "CDSCO",
    "salt_components": [
      "Saccharomyces boulardii 250mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "diarrhea",
      "stomach_pain",
      "gut_health"
    ],
    "nlem_ceiling_price": 62
  },
  {
    "id": 52,
    "brand_name": "Domstal 10",
    "aliases": [
      "Domperidone 10"
    ],
    "chemical_salt": "Domperidone IP 10mg",
    "strength": "10mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 36,
    "jan_aushadhi_rate": 6,
    "generic_salt_name": "Domperidone IP 10mg",
    "generic_salt_name_hi": "Domperidone IP 10mg",
    "rx_required": true,
    "precautions_hi": "भोजन से 15-30 मिनट पहले लें। हृदय ताल विकार में डॉक्टर से पूछें।",
    "precautions_en": "Take 15-30 minutes before meals. Avoid in cardiac rhythm disorders.",
    "disease_purpose_hi": "मतली, उल्टी और पेट के भारीपन से राहत।",
    "disease_purpose_en": "Relieves nausea, vomiting, and upper abdominal fullness.",
    "catalog_code": "AM-1052",
    "savings_amount": 30,
    "savings_pct": 83,
    "precautions": "भोजन से 15-30 मिनट पहले लें। हृदय ताल विकार में डॉक्टर से पूछें।",
    "disease_purpose": "मतली, उल्टी और पेट के भारीपन से राहत।",
    "pmbjp_code": "PMBJP-0211",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Domperidone IP 10mg"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "nausea",
      "vomiting",
      "bloating",
      "indigestion"
    ],
    "nlem_ceiling_price": 7.2
  },
  {
    "id": 53,
    "brand_name": "Normaxin",
    "aliases": [
      "Chlordiazepoxide Clidinium Dicyclomine"
    ],
    "chemical_salt": "Clidinium (2.5mg) + Chlordiazepoxide (5mg) + Dicyclomine (10mg)",
    "strength": "2.5mg + 5mg + 10mg",
    "category": "gastro",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 58,
    "jan_aushadhi_rate": 14,
    "generic_salt_name": "Clidinium (2.5mg) + Chlordiazepoxide (5mg) + Dicyclomine (10mg)",
    "generic_salt_name_hi": "Clidinium (2.5mg) + Chlordiazepoxide (5mg) + Dicyclomine (10mg)",
    "rx_required": true,
    "precautions_hi": "नींद आ सकती है। केवल डॉक्टर की पर्ची पर लें; शराब व वाहन चलाने से बचें।",
    "precautions_en": "May cause drowsiness. Prescription-only; avoid alcohol and driving.",
    "disease_purpose_hi": "IBS और पेट की ऐंठन के लिए डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Prescribed for irritable bowel syndrome (IBS) and stress-linked gut spasms.",
    "catalog_code": "AM-1053",
    "savings_amount": 44,
    "savings_pct": 76,
    "precautions": "नींद आ सकती है। केवल डॉक्टर की पर्ची पर लें; शराब व वाहन चलाने से बचें।",
    "disease_purpose": "IBS और पेट की ऐंठन के लिए डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0212",
    "source_registry": "CDSCO",
    "salt_components": [
      "Clidinium (2.5mg)",
      "Chlordiazepoxide (5mg)",
      "Dicyclomine (10mg)"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "ibs",
      "stomach_pain",
      "abdominal_cramps"
    ],
    "nlem_ceiling_price": 16.5
  },
  {
    "id": 54,
    "brand_name": "Udapa 10",
    "aliases": [
      "Rabeprazole 20 Levosulpiride"
    ],
    "chemical_salt": "Rabeprazole (20mg) + Levosulpiride (75mg SR)",
    "strength": "20mg + 75mg SR",
    "category": "gastro",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 245,
    "jan_aushadhi_rate": 39,
    "generic_salt_name": "Rabeprazole (20mg) + Levosulpiride (75mg SR)",
    "generic_salt_name_hi": "Rabeprazole (20mg) + Levosulpiride (75mg SR)",
    "rx_required": true,
    "precautions_hi": "सुबह खाली पेट लें। केवल डॉक्टर की सलाह से उपयोग करें।",
    "precautions_en": "Take on empty stomach in morning. Prescription-only.",
    "disease_purpose_hi": "पुराने एसिड रिफ्लक्स और अपच में सहायक।",
    "disease_purpose_en": "Dual acid-suppressant and prokinetic for persistent GERD.",
    "catalog_code": "AM-1054",
    "savings_amount": 206,
    "savings_pct": 84,
    "precautions": "सुबह खाली पेट लें। केवल डॉक्टर की सलाह से उपयोग करें।",
    "disease_purpose": "पुराने एसिड रिफ्लक्स और अपच में सहायक।",
    "pmbjp_code": "PMBJP-0213",
    "source_registry": "PMBJP",
    "salt_components": [
      "Rabeprazole (20mg)",
      "Levosulpiride (75mg SR)"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "gerd",
      "acidity",
      "stomach_pain",
      "gastroparesis"
    ],
    "nlem_ceiling_price": 44
  },
  {
    "id": 55,
    "brand_name": "Duphalac 150ml",
    "aliases": [
      "Lactulose Solution"
    ],
    "chemical_salt": "Lactulose Solution IP 10g/15ml",
    "strength": "150ml Solution",
    "category": "gastro",
    "form": "syrup",
    "pack_size_en": "150ml Oral Solution",
    "pack_size_hi": "150ml ओरल सॉल्यूशन",
    "branded_mrp": 185,
    "jan_aushadhi_rate": 52,
    "generic_salt_name": "Lactulose Solution IP 10g/15ml",
    "generic_salt_name_hi": "Lactulose Solution IP 10g/15ml",
    "rx_required": false,
    "precautions_hi": "दिनभर पर्याप्त पानी पिएं।",
    "precautions_en": "Drink plenty of water through the day.",
    "disease_purpose_hi": "कब्ज से राहत के लिए सुरक्षित लैक्सेटिव।",
    "disease_purpose_en": "Osmotic laxative for gentle relief from constipation.",
    "catalog_code": "AM-1055",
    "savings_amount": 133,
    "savings_pct": 72,
    "precautions": "दिनभर पर्याप्त पानी पिएं।",
    "disease_purpose": "कब्ज से राहत के लिए सुरक्षित लैक्सेटिव।",
    "pmbjp_code": "PMBJP-0214",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Lactulose Solution IP 10g/15ml"
    ],
    "therapeutic_class": "Gastrointestinal & Acid-Peptic",
    "indications": [
      "constipation",
      "stomach_pain"
    ],
    "nlem_ceiling_price": 58
  },
  {
    "id": 56,
    "brand_name": "Losar 50",
    "aliases": [
      "Losartan 50"
    ],
    "chemical_salt": "Losartan Potassium IP 50mg",
    "strength": "50mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 120,
    "jan_aushadhi_rate": 16.5,
    "generic_salt_name": "Losartan Potassium IP 50mg",
    "generic_salt_name_hi": "Losartan Potassium IP 50mg",
    "rx_required": true,
    "precautions_hi": "नियमित बीपी और पोटैशियम जांच कराएं। गर्भावस्था में प्रतिबंधित।",
    "precautions_en": "Monitor BP and serum potassium regularly. Avoid in pregnancy.",
    "disease_purpose_hi": "उच्च रक्तचाप और किडनी सुरक्षा के लिए।",
    "disease_purpose_en": "ARB antihypertensive for blood pressure and diabetic kidney protection.",
    "catalog_code": "AM-1056",
    "savings_amount": 103.5,
    "savings_pct": 86,
    "precautions": "नियमित बीपी और पोटैशियम जांच कराएं। गर्भावस्था में प्रतिबंधित।",
    "disease_purpose": "उच्च रक्तचाप और किडनी सुरक्षा के लिए।",
    "pmbjp_code": "PMBJP-0305",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Losartan Potassium IP 50mg"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp",
      "kidney_protection"
    ],
    "nlem_ceiling_price": 18.5
  },
  {
    "id": 57,
    "brand_name": "Stamlo 5",
    "aliases": [
      "Amlodipine 5mg"
    ],
    "chemical_salt": "Amlodipine Besylate IP 5mg",
    "strength": "5mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "30 Tablets / Strip",
    "pack_size_hi": "30 गोलियां / स्ट्रिप",
    "branded_mrp": 165,
    "jan_aushadhi_rate": 18,
    "generic_salt_name": "Amlodipine Besylate IP 5mg",
    "generic_salt_name_hi": "Amlodipine Besylate IP 5mg",
    "rx_required": true,
    "precautions_hi": "प्रतिदिन निश्चित समय पर लें। अचानक बंद न करें।",
    "precautions_en": "Take at the same time daily. Do not stop abruptly.",
    "disease_purpose_hi": "ब्लड प्रेशर को नियंत्रित रखने की दवा।",
    "disease_purpose_en": "Calcium channel blocker for steady 24-hour blood pressure control.",
    "catalog_code": "AM-1057",
    "savings_amount": 147,
    "savings_pct": 89,
    "precautions": "प्रतिदिन निश्चित समय पर लें। अचानक बंद न करें।",
    "disease_purpose": "ब्लड प्रेशर को नियंत्रित रखने की दवा।",
    "pmbjp_code": "PMBJP-0306",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Amlodipine Besylate IP 5mg"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp"
    ],
    "nlem_ceiling_price": 20.5
  },
  {
    "id": 58,
    "brand_name": "Metolar XR 50",
    "aliases": [
      "Metoprolol Succinate 50"
    ],
    "chemical_salt": "Metoprolol Succinate IP 50mg ER",
    "strength": "50mg ER",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 145,
    "jan_aushadhi_rate": 24,
    "generic_salt_name": "Metoprolol Succinate IP 50mg ER",
    "generic_salt_name_hi": "Metoprolol Succinate IP 50mg ER",
    "rx_required": true,
    "precautions_hi": "साबुत निगलें; बीटा-ब्लॉकर अचानक बंद न करें।",
    "precautions_en": "Swallow whole; never stop beta-blockers suddenly.",
    "disease_purpose_hi": "ब्लड प्रेशर और हृदय गति नियंत्रण के लिए।",
    "disease_purpose_en": "Extended-release beta-blocker for hypertension and heart rate control.",
    "catalog_code": "AM-1058",
    "savings_amount": 121,
    "savings_pct": 83,
    "precautions": "साबुत निगलें; बीटा-ब्लॉकर अचानक बंद न करें।",
    "disease_purpose": "ब्लड प्रेशर और हृदय गति नियंत्रण के लिए।",
    "pmbjp_code": "PMBJP-0307",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Metoprolol Succinate IP 50mg ER"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp",
      "cardiac",
      "palpitations"
    ],
    "nlem_ceiling_price": 27
  },
  {
    "id": 59,
    "brand_name": "Cardace 5",
    "aliases": [
      "Ramipril 5"
    ],
    "chemical_salt": "Ramipril IP 5mg",
    "strength": "5mg",
    "category": "bp",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 138,
    "jan_aushadhi_rate": 19,
    "generic_salt_name": "Ramipril IP 5mg",
    "generic_salt_name_hi": "Ramipril IP 5mg",
    "rx_required": true,
    "precautions_hi": "लगातार सूखी खांसी हो तो डॉक्टर को बताएं। गर्भावस्था में प्रतिबंधित।",
    "precautions_en": "Report persistent dry cough or swelling immediately. Contraindicated in pregnancy.",
    "disease_purpose_hi": "हाई बीपी और हृदय सुरक्षा के लिए ACE इनहिबिटर।",
    "disease_purpose_en": "ACE inhibitor for high blood pressure and cardiac protection.",
    "catalog_code": "AM-1059",
    "savings_amount": 119,
    "savings_pct": 86,
    "precautions": "लगातार सूखी खांसी हो तो डॉक्टर को बताएं। गर्भावस्था में प्रतिबंधित।",
    "disease_purpose": "हाई बीपी और हृदय सुरक्षा के लिए ACE इनहिबिटर।",
    "pmbjp_code": "PMBJP-0308",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ramipril IP 5mg"
    ],
    "therapeutic_class": "Antihypertensives",
    "indications": [
      "hypertension",
      "high_bp",
      "cardiac"
    ],
    "nlem_ceiling_price": 22
  },
  {
    "id": 60,
    "brand_name": "Clopilet 75",
    "aliases": [
      "Clopidogrel 75"
    ],
    "chemical_salt": "Clopidogrel Bisulphate IP 75mg",
    "strength": "75mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 112,
    "jan_aushadhi_rate": 18,
    "generic_salt_name": "Clopidogrel Bisulphate IP 75mg",
    "generic_salt_name_hi": "Clopidogrel Bisulphate IP 75mg",
    "rx_required": true,
    "precautions_hi": "हृदय रोग विशेषज्ञ की सलाह बिना बंद न करें; किसी भी सर्जरी से पहले बताएं।",
    "precautions_en": "Do not stop without cardiologist advice; inform surgeon/dentist before procedures.",
    "disease_purpose_hi": "रक्त वाहिकाओं में थक्के रोकने हेतु डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Antiplatelet therapy to prevent arterial blood clots.",
    "catalog_code": "AM-1060",
    "savings_amount": 94,
    "savings_pct": 84,
    "precautions": "हृदय रोग विशेषज्ञ की सलाह बिना बंद न करें; किसी भी सर्जरी से पहले बताएं।",
    "disease_purpose": "रक्त वाहिकाओं में थक्के रोकने हेतु डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0405",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Clopidogrel Bisulphate IP 75mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cardiac",
      "antiplatelet",
      "heart_protection"
    ],
    "nlem_ceiling_price": 21
  },
  {
    "id": 61,
    "brand_name": "Ecosprin-AV 75/10",
    "aliases": [
      "Atorvastatin Aspirin 10/75"
    ],
    "chemical_salt": "Atorvastatin (10mg) + Aspirin (75mg)",
    "strength": "10mg + 75mg",
    "category": "cardiac",
    "form": "capsule",
    "pack_size_en": "15 Capsules / Strip",
    "pack_size_hi": "15 कैप्सूल / स्ट्रिप",
    "branded_mrp": 98,
    "jan_aushadhi_rate": 18.5,
    "generic_salt_name": "Atorvastatin (10mg) + Aspirin (75mg)",
    "generic_salt_name_hi": "Atorvastatin (10mg) + Aspirin (75mg)",
    "rx_required": true,
    "precautions_hi": "रात के भोजन के बाद लें। पेट में जलन या रक्तस्राव होने पर डॉक्टर से मिलें।",
    "precautions_en": "Take after dinner. Monitor for gastric irritation or unusual bleeding.",
    "disease_purpose_hi": "कोलेस्ट्रॉल नियंत्रण और हृदय सुरक्षा कॉम्बिनेशन।",
    "disease_purpose_en": "Combined cholesterol-lowering and antiplatelet cardiac protection.",
    "catalog_code": "AM-1061",
    "savings_amount": 79.5,
    "savings_pct": 81,
    "precautions": "रात के भोजन के बाद लें। पेट में जलन या रक्तस्राव होने पर डॉक्टर से मिलें।",
    "disease_purpose": "कोलेस्ट्रॉल नियंत्रण और हृदय सुरक्षा कॉम्बिनेशन।",
    "pmbjp_code": "PMBJP-0406",
    "source_registry": "PMBJP",
    "salt_components": [
      "Atorvastatin (10mg)",
      "Aspirin (75mg)"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cardiac",
      "cholesterol",
      "heart_protection"
    ],
    "nlem_ceiling_price": 21
  },
  {
    "id": 62,
    "brand_name": "Lasix 40",
    "aliases": [
      "Furosemide 40"
    ],
    "chemical_salt": "Furosemide IP 40mg",
    "strength": "40mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 19,
    "jan_aushadhi_rate": 6.5,
    "generic_salt_name": "Furosemide IP 40mg",
    "generic_salt_name_hi": "Furosemide IP 40mg",
    "rx_required": true,
    "precautions_hi": "सुबह लें; डॉक्टर की सलाह अनुसार इलेक्ट्रोलाइट्स व बीपी की जांच कराएं।",
    "precautions_en": "Take in morning; monitor electrolytes and blood pressure.",
    "disease_purpose_hi": "शरीर में सूजन और अतिरिक्त तरल कम करने के लिए।",
    "disease_purpose_en": "Loop diuretic for fluid retention (edema) and heart failure care.",
    "catalog_code": "AM-1062",
    "savings_amount": 12.5,
    "savings_pct": 66,
    "precautions": "सुबह लें; डॉक्टर की सलाह अनुसार इलेक्ट्रोलाइट्स व बीपी की जांच कराएं।",
    "disease_purpose": "शरीर में सूजन और अतिरिक्त तरल कम करने के लिए।",
    "pmbjp_code": "PMBJP-0407",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Furosemide IP 40mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "edema",
      "cardiac",
      "hypertension"
    ],
    "nlem_ceiling_price": 7.5
  },
  {
    "id": 63,
    "brand_name": "Sorbitrate 5",
    "aliases": [
      "Isosorbide Dinitrate 5"
    ],
    "chemical_salt": "Isosorbide Dinitrate IP 5mg",
    "strength": "5mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "50 Tablets / Strip",
    "pack_size_hi": "50 गोलियां / स्ट्रिप",
    "branded_mrp": 48,
    "jan_aushadhi_rate": 12,
    "generic_salt_name": "Isosorbide Dinitrate IP 5mg",
    "generic_salt_name_hi": "Isosorbide Dinitrate IP 5mg",
    "rx_required": true,
    "precautions_hi": "केवल हृदय रोग विशेषज्ञ की निगरानी में उपयोग करें। तेज़ सीने के दर्द में तुरंत 112 पर कॉल करें।",
    "precautions_en": "Keep under cardiologist care. Call 112 immediately for acute chest pain.",
    "disease_purpose_hi": "एंजाइना (हृदय संबंधी सीने के दर्द) के प्रबंधन में।",
    "disease_purpose_en": "Vasodilator prescribed for angina prevention and relief.",
    "catalog_code": "AM-1063",
    "savings_amount": 36,
    "savings_pct": 75,
    "precautions": "केवल हृदय रोग विशेषज्ञ की निगरानी में उपयोग करें। तेज़ सीने के दर्द में तुरंत 112 पर कॉल करें।",
    "disease_purpose": "एंजाइना (हृदय संबंधी सीने के दर्द) के प्रबंधन में।",
    "pmbjp_code": "PMBJP-0408",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Isosorbide Dinitrate IP 5mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "cardiac",
      "angina"
    ],
    "nlem_ceiling_price": 14
  },
  {
    "id": 64,
    "brand_name": "Dytor 10",
    "aliases": [
      "Torasemide 10"
    ],
    "chemical_salt": "Torasemide IP 10mg",
    "strength": "10mg",
    "category": "cardiac",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 95,
    "jan_aushadhi_rate": 16,
    "generic_salt_name": "Torasemide IP 10mg",
    "generic_salt_name_hi": "Torasemide IP 10mg",
    "rx_required": true,
    "precautions_hi": "नियमित पोटैशियम और किडनी कार्यक्षमता की जांच कराएं।",
    "precautions_en": "Monitor potassium and kidney function periodically.",
    "disease_purpose_hi": "सूजन और रक्तचाप प्रबंधन हेतु।",
    "disease_purpose_en": "Diuretic prescribed for edema and fluid overload.",
    "catalog_code": "AM-1064",
    "savings_amount": 79,
    "savings_pct": 83,
    "precautions": "नियमित पोटैशियम और किडनी कार्यक्षमता की जांच कराएं।",
    "disease_purpose": "सूजन और रक्तचाप प्रबंधन हेतु।",
    "pmbjp_code": "PMBJP-0409",
    "source_registry": "PMBJP",
    "salt_components": [
      "Torasemide IP 10mg"
    ],
    "therapeutic_class": "Cardiovascular & Lipid-Lowering",
    "indications": [
      "edema",
      "cardiac",
      "hypertension"
    ],
    "nlem_ceiling_price": 18.5
  },
  {
    "id": 65,
    "brand_name": "Glycomet 1000 SR",
    "aliases": [
      "Metformin 1000 SR"
    ],
    "chemical_salt": "Metformin Hydrochloride IP 1000mg SR",
    "strength": "1000mg SR",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 58,
    "jan_aushadhi_rate": 14,
    "generic_salt_name": "Metformin Hydrochloride IP 1000mg SR",
    "generic_salt_name_hi": "Metformin Hydrochloride IP 1000mg SR",
    "rx_required": true,
    "precautions_hi": "रात के भोजन के बाद साबुत निगलें। नियमित शुगर व किडनी जांच कराएं।",
    "precautions_en": "Swallow whole after dinner. Monitor Vitamin B12 and renal profile annually.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण के लिए।",
    "disease_purpose_en": "High-strength sustained-release Metformin for Type-2 diabetes.",
    "catalog_code": "AM-1065",
    "savings_amount": 44,
    "savings_pct": 76,
    "precautions": "रात के भोजन के बाद साबुत निगलें। नियमित शुगर व किडनी जांच कराएं।",
    "disease_purpose": "टाइप-2 डायबिटीज में ब्लड शुगर नियंत्रण के लिए।",
    "pmbjp_code": "PMBJP-0507",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Metformin Hydrochloride IP 1000mg SR"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 16
  },
  {
    "id": 66,
    "brand_name": "Glycomet-GP 1",
    "aliases": [
      "Glimepiride Metformin 1/500"
    ],
    "chemical_salt": "Metformin (500mg) + Glimepiride (1mg)",
    "strength": "500mg + 1mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 156,
    "jan_aushadhi_rate": 25,
    "generic_salt_name": "Metformin (500mg) + Glimepiride (1mg)",
    "generic_salt_name_hi": "Metformin (500mg) + Glimepiride (1mg)",
    "rx_required": true,
    "precautions_hi": "नाश्ते से ठीक पहले लें और भोजन न छोड़ें।",
    "precautions_en": "Take right before breakfast and never skip meals.",
    "disease_purpose_hi": "डायबिटीज में शुगर नियंत्रण के लिए।",
    "disease_purpose_en": "Dual oral therapy for fasting and post-meal glucose control.",
    "catalog_code": "AM-1066",
    "savings_amount": 131,
    "savings_pct": 84,
    "precautions": "नाश्ते से ठीक पहले लें और भोजन न छोड़ें।",
    "disease_purpose": "डायबिटीज में शुगर नियंत्रण के लिए।",
    "pmbjp_code": "PMBJP-0508",
    "source_registry": "PMBJP",
    "salt_components": [
      "Metformin (500mg)",
      "Glimepiride (1mg)"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 28.5
  },
  {
    "id": 67,
    "brand_name": "Voglitor 0.2",
    "aliases": [
      "Voglibose 0.2"
    ],
    "chemical_salt": "Voglibose IP 0.2mg",
    "strength": "0.2mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 98,
    "jan_aushadhi_rate": 14.5,
    "generic_salt_name": "Voglibose IP 0.2mg",
    "generic_salt_name_hi": "Voglibose IP 0.2mg",
    "rx_required": true,
    "precautions_hi": "भोजन के पहले निवाले के साथ लें।",
    "precautions_en": "Take with the very first bite of a meal.",
    "disease_purpose_hi": "भोजन के बाद बढ़ने वाली शुगर को कम करने के लिए।",
    "disease_purpose_en": "Reduces post-meal blood sugar spikes in Type-2 diabetes.",
    "catalog_code": "AM-1067",
    "savings_amount": 83.5,
    "savings_pct": 85,
    "precautions": "भोजन के पहले निवाले के साथ लें।",
    "disease_purpose": "भोजन के बाद बढ़ने वाली शुगर को कम करने के लिए।",
    "pmbjp_code": "PMBJP-0509",
    "source_registry": "PMBJP",
    "salt_components": [
      "Voglibose IP 0.2mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "postprandial_sugar"
    ],
    "nlem_ceiling_price": 16.5
  },
  {
    "id": 68,
    "brand_name": "Jardiance 10",
    "aliases": [
      "Empagliflozin 10"
    ],
    "chemical_salt": "Empagliflozin 10mg",
    "strength": "10mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 540,
    "jan_aushadhi_rate": 72,
    "generic_salt_name": "Empagliflozin 10mg",
    "generic_salt_name_hi": "Empagliflozin 10mg",
    "rx_required": true,
    "precautions_hi": "पर्याप्त पानी पिएं और स्वच्छता का ध्यान रखें।",
    "precautions_en": "Maintain hydration and genital hygiene.",
    "disease_purpose_hi": "डायबिटीज और हृदय/किडनी सुरक्षा हेतु निर्धारित।",
    "disease_purpose_en": "SGLT2 inhibitor for Type-2 diabetes and cardiac/renal benefit.",
    "catalog_code": "AM-1068",
    "savings_amount": 468,
    "savings_pct": 87,
    "precautions": "पर्याप्त पानी पिएं और स्वच्छता का ध्यान रखें।",
    "disease_purpose": "डायबिटीज और हृदय/किडनी सुरक्षा हेतु निर्धारित।",
    "pmbjp_code": "PMBJP-0510",
    "source_registry": "CDSCO",
    "salt_components": [
      "Empagliflozin 10mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "cardiac",
      "kidney_protection"
    ],
    "nlem_ceiling_price": 80
  },
  {
    "id": 69,
    "brand_name": "Teneligliptin 20",
    "aliases": [
      "Tenepride 20",
      "Dynaglipt 20"
    ],
    "chemical_salt": "Teneligliptin IP 20mg",
    "strength": "20mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 118,
    "jan_aushadhi_rate": 16,
    "generic_salt_name": "Teneligliptin IP 20mg",
    "generic_salt_name_hi": "Teneligliptin IP 20mg",
    "rx_required": true,
    "precautions_hi": "डॉक्टर के निर्देशानुसार दिन में एक बार लें।",
    "precautions_en": "Take once daily as advised by physician.",
    "disease_purpose_hi": "टाइप-2 डायबिटीज प्रबंधन के लिए।",
    "disease_purpose_en": "DPP-4 inhibitor for blood sugar control in Type-2 diabetes.",
    "catalog_code": "AM-1069",
    "savings_amount": 102,
    "savings_pct": 86,
    "precautions": "डॉक्टर के निर्देशानुसार दिन में एक बार लें।",
    "disease_purpose": "टाइप-2 डायबिटीज प्रबंधन के लिए।",
    "pmbjp_code": "PMBJP-0511",
    "source_registry": "PMBJP",
    "salt_components": [
      "Teneligliptin IP 20mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "blood_sugar"
    ],
    "nlem_ceiling_price": 18.5
  },
  {
    "id": 70,
    "brand_name": "Pioglit 15",
    "aliases": [
      "Pioglitazone 15"
    ],
    "chemical_salt": "Pioglitazone IP 15mg",
    "strength": "15mg",
    "category": "diabetes",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 48,
    "jan_aushadhi_rate": 9,
    "generic_salt_name": "Pioglitazone IP 15mg",
    "generic_salt_name_hi": "Pioglitazone IP 15mg",
    "rx_required": true,
    "precautions_hi": "हार्ट फेल्योर में न लें; पैरों में सूजन हो तो डॉक्टर को बताएं।",
    "precautions_en": "Avoid in heart failure; report sudden ankle swelling or weight gain.",
    "disease_purpose_hi": "इंसुलिन संवेदनशीलता बढ़ाने के लिए निर्धारित।",
    "disease_purpose_en": "Improves insulin sensitivity in Type-2 diabetes.",
    "catalog_code": "AM-1070",
    "savings_amount": 39,
    "savings_pct": 81,
    "precautions": "हार्ट फेल्योर में न लें; पैरों में सूजन हो तो डॉक्टर को बताएं।",
    "disease_purpose": "इंसुलिन संवेदनशीलता बढ़ाने के लिए निर्धारित।",
    "pmbjp_code": "PMBJP-0512",
    "source_registry": "PMBJP",
    "salt_components": [
      "Pioglitazone IP 15mg"
    ],
    "therapeutic_class": "Antidiabetics",
    "indications": [
      "diabetes",
      "insulin_resistance"
    ],
    "nlem_ceiling_price": 10.5
  },
  {
    "id": 71,
    "brand_name": "Mox 500",
    "aliases": [
      "Amoxicillin 500"
    ],
    "chemical_salt": "Amoxicillin Trihydrate IP 500mg",
    "strength": "500mg",
    "category": "antibiotic",
    "form": "capsule",
    "pack_size_en": "15 Capsules / Strip",
    "pack_size_hi": "15 कैप्सूल / स्ट्रिप",
    "branded_mrp": 112,
    "jan_aushadhi_rate": 28,
    "generic_salt_name": "Amoxicillin Trihydrate IP 500mg",
    "generic_salt_name_hi": "Amoxicillin Trihydrate IP 500mg",
    "rx_required": true,
    "precautions_hi": "पेनिसिलिन एलर्जी में न लें। डॉक्टर द्वारा बताया पूरा कोर्स करें।",
    "precautions_en": "Avoid if allergic to penicillin. Complete prescribed course.",
    "disease_purpose_hi": "बैक्टीरियल संक्रमण के उपचार हेतु।",
    "disease_purpose_en": "First-line penicillin antibiotic for bacterial infections.",
    "catalog_code": "AM-1071",
    "savings_amount": 84,
    "savings_pct": 75,
    "precautions": "पेनिसिलिन एलर्जी में न लें। डॉक्टर द्वारा बताया पूरा कोर्स करें।",
    "disease_purpose": "बैक्टीरियल संक्रमण के उपचार हेतु।",
    "pmbjp_code": "PMBJP-0606",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Amoxicillin Trihydrate IP 500mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "bacterial_infection",
      "throat_infection",
      "ear_infection"
    ],
    "nlem_ceiling_price": 32
  },
  {
    "id": 72,
    "brand_name": "Doxy-1 L-Dr",
    "aliases": [
      "Doxycycline 100"
    ],
    "chemical_salt": "Doxycycline Hydrochloride IP 100mg",
    "strength": "100mg",
    "category": "antibiotic",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 45,
    "jan_aushadhi_rate": 11,
    "generic_salt_name": "Doxycycline Hydrochloride IP 100mg",
    "generic_salt_name_hi": "Doxycycline Hydrochloride IP 100mg",
    "rx_required": true,
    "precautions_hi": "पूरे गिलास पानी के साथ बैठकर लें; 30 मिनट तक लेटें नहीं। गर्भावस्था में प्रतिबंधित।",
    "precautions_en": "Swallow with full glass of water while upright; avoid lying down for 30 min. Not in pregnancy.",
    "disease_purpose_hi": "श्वसन व अन्य बैक्टीरियल संक्रमण के लिए।",
    "disease_purpose_en": "Broad-spectrum tetracycline antibiotic for bacterial infections.",
    "catalog_code": "AM-1072",
    "savings_amount": 34,
    "savings_pct": 76,
    "precautions": "पूरे गिलास पानी के साथ बैठकर लें; 30 मिनट तक लेटें नहीं। गर्भावस्था में प्रतिबंधित।",
    "disease_purpose": "श्वसन व अन्य बैक्टीरियल संक्रमण के लिए।",
    "pmbjp_code": "PMBJP-0607",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Doxycycline Hydrochloride IP 100mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "bacterial_infection",
      "respiratory_infection",
      "acne"
    ],
    "nlem_ceiling_price": 13
  },
  {
    "id": 73,
    "brand_name": "Oflox 200",
    "aliases": [
      "Ofloxacin 200"
    ],
    "chemical_salt": "Ofloxacin IP 200mg",
    "strength": "200mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 68,
    "jan_aushadhi_rate": 14,
    "generic_salt_name": "Ofloxacin IP 200mg",
    "generic_salt_name_hi": "Ofloxacin IP 200mg",
    "rx_required": true,
    "precautions_hi": "केवल डॉक्टर की पर्ची पर लें। पर्याप्त पानी पिएं।",
    "precautions_en": "Prescription-only fluoroquinolone. Stay hydrated.",
    "disease_purpose_hi": "मूत्र व पेट के बैक्टीरियल संक्रमण हेतु।",
    "disease_purpose_en": "Prescribed for bacterial urinary and gastrointestinal infections.",
    "catalog_code": "AM-1073",
    "savings_amount": 54,
    "savings_pct": 79,
    "precautions": "केवल डॉक्टर की पर्ची पर लें। पर्याप्त पानी पिएं।",
    "disease_purpose": "मूत्र व पेट के बैक्टीरियल संक्रमण हेतु।",
    "pmbjp_code": "PMBJP-0608",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ofloxacin IP 200mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "uti",
      "gi_infection",
      "bacterial_infection"
    ],
    "nlem_ceiling_price": 16.5
  },
  {
    "id": 74,
    "brand_name": "Oflox-OZ",
    "aliases": [
      "Ofloxacin Ornidazole"
    ],
    "chemical_salt": "Ofloxacin (200mg) + Ornidazole (500mg)",
    "strength": "200mg + 500mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 132,
    "jan_aushadhi_rate": 24,
    "generic_salt_name": "Ofloxacin (200mg) + Ornidazole (500mg)",
    "generic_salt_name_hi": "Ofloxacin (200mg) + Ornidazole (500mg)",
    "rx_required": true,
    "precautions_hi": "दवा चलने के दौरान शराब का सेवन बिल्कुल न करें।",
    "precautions_en": "Avoid alcohol completely during and 48 hrs after course.",
    "disease_purpose_hi": "संक्रामक दस्त और पेचिश में डॉक्टर द्वारा निर्धारित।",
    "disease_purpose_en": "Dual antibacterial and antiprotozoal therapy for infectious diarrhea.",
    "catalog_code": "AM-1074",
    "savings_amount": 108,
    "savings_pct": 82,
    "precautions": "दवा चलने के दौरान शराब का सेवन बिल्कुल न करें।",
    "disease_purpose": "संक्रामक दस्त और पेचिश में डॉक्टर द्वारा निर्धारित।",
    "pmbjp_code": "PMBJP-0609",
    "source_registry": "PMBJP",
    "salt_components": [
      "Ofloxacin (200mg)",
      "Ornidazole (500mg)"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "diarrhea",
      "dysentery",
      "stomach_infection"
    ],
    "nlem_ceiling_price": 27.5
  },
  {
    "id": 75,
    "brand_name": "Nitrofurantoin 100 SR",
    "aliases": [
      "Niftas 100",
      "Martifur 100"
    ],
    "chemical_salt": "Nitrofurantoin IP 100mg SR",
    "strength": "100mg SR",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 118,
    "jan_aushadhi_rate": 22,
    "generic_salt_name": "Nitrofurantoin IP 100mg SR",
    "generic_salt_name_hi": "Nitrofurantoin IP 100mg SR",
    "rx_required": true,
    "precautions_hi": "भोजन के साथ लें। गंभीर किडनी रोग में न लें।",
    "precautions_en": "Take with food. Avoid in severe kidney impairment.",
    "disease_purpose_hi": "मूत्र मार्ग संक्रमण (UTI) के उपचार हेतु।",
    "disease_purpose_en": "Targeted urinary tract infection (UTI) antibiotic.",
    "catalog_code": "AM-1075",
    "savings_amount": 96,
    "savings_pct": 81,
    "precautions": "भोजन के साथ लें। गंभीर किडनी रोग में न लें।",
    "disease_purpose": "मूत्र मार्ग संक्रमण (UTI) के उपचार हेतु।",
    "pmbjp_code": "PMBJP-0610",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Nitrofurantoin IP 100mg SR"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "uti",
      "urinary_infection"
    ],
    "nlem_ceiling_price": 25
  },
  {
    "id": 76,
    "brand_name": "Zentel 400",
    "aliases": [
      "Albendazole 400"
    ],
    "chemical_salt": "Albendazole IP 400mg",
    "strength": "400mg",
    "category": "antibiotic",
    "form": "tablet",
    "pack_size_en": "1 Chewable Tablet",
    "pack_size_hi": "1 चबाने योग्य गोली",
    "branded_mrp": 14,
    "jan_aushadhi_rate": 3.5,
    "generic_salt_name": "Albendazole IP 400mg",
    "generic_salt_name_hi": "Albendazole IP 400mg",
    "rx_required": true,
    "precautions_hi": "निगलने से पहले अच्छी तरह चबाएं। गर्भावस्था में डॉक्टर से पूछें।",
    "precautions_en": "Chew thoroughly before swallowing. Avoid in early pregnancy.",
    "disease_purpose_hi": "पेट के कीड़ों के उपचार के लिए।",
    "disease_purpose_en": "Broad-spectrum anti-helminthic for intestinal worms.",
    "catalog_code": "AM-1076",
    "savings_amount": 10.5,
    "savings_pct": 75,
    "precautions": "निगलने से पहले अच्छी तरह चबाएं। गर्भावस्था में डॉक्टर से पूछें।",
    "disease_purpose": "पेट के कीड़ों के उपचार के लिए।",
    "pmbjp_code": "PMBJP-0611",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Albendazole IP 400mg"
    ],
    "therapeutic_class": "Anti-infectives & Antibiotics",
    "indications": [
      "deworming",
      "worm_infection"
    ],
    "nlem_ceiling_price": 4.5
  },
  {
    "id": 77,
    "brand_name": "Asthalin 100 Inhaler",
    "aliases": [
      "Salbutamol Inhaler"
    ],
    "chemical_salt": "Salbutamol Sulphate IP 100mcg/puff",
    "strength": "100mcg/puff",
    "category": "respiratory",
    "form": "inhaler",
    "pack_size_en": "200 Metered Doses Inhaler",
    "pack_size_hi": "200 डोज़ इनहेलर",
    "branded_mrp": 158,
    "jan_aushadhi_rate": 56,
    "generic_salt_name": "Salbutamol Sulphate IP 100mcg/puff",
    "generic_salt_name_hi": "Salbutamol Sulphate IP 100mcg/puff",
    "rx_required": true,
    "precautions_hi": "डॉक्टर के बताए तरीके से उपयोग करें। गंभीर सांस फूलने में राहत न मिले तो 112 पर कॉल करें।",
    "precautions_en": "Use with spacer if advised. If rescue inhaler fails in severe breathlessness, call 112.",
    "disease_purpose_hi": "दमा और सांस की नली में जकड़न से तुरंत राहत के लिए।",
    "disease_purpose_en": "Fast-acting bronchodilator reliever inhaler for asthma/bronchospasm.",
    "catalog_code": "AM-1077",
    "savings_amount": 102,
    "savings_pct": 65,
    "precautions": "डॉक्टर के बताए तरीके से उपयोग करें। गंभीर सांस फूलने में राहत न मिले तो 112 पर कॉल करें।",
    "disease_purpose": "दमा और सांस की नली में जकड़न से तुरंत राहत के लिए।",
    "pmbjp_code": "PMBJP-0705",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Salbutamol Sulphate IP 100mcg/puff"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "asthma",
      "wheezing",
      "breathlessness"
    ],
    "nlem_ceiling_price": 64
  },
  {
    "id": 78,
    "brand_name": "Budecort 200 Inhaler",
    "aliases": [
      "Budesonide Inhaler 200"
    ],
    "chemical_salt": "Budesonide IP 200mcg/puff",
    "strength": "200mcg/puff",
    "category": "respiratory",
    "form": "inhaler",
    "pack_size_en": "200 Metered Doses Inhaler",
    "pack_size_hi": "200 डोज़ इनहेलर",
    "branded_mrp": 365,
    "jan_aushadhi_rate": 112,
    "generic_salt_name": "Budesonide IP 200mcg/puff",
    "generic_salt_name_hi": "Budesonide IP 200mcg/puff",
    "rx_required": true,
    "precautions_hi": "उपयोग के बाद हमेशा पानी से कुल्ला करें।",
    "precautions_en": "Always rinse mouth with water and spit after inhaling to prevent oral thrush.",
    "disease_purpose_hi": "दमा की सूजन को नियंत्रित रखने वाला इनहेलर।",
    "disease_purpose_en": "Preventer steroid inhaler for long-term asthma airway control.",
    "catalog_code": "AM-1078",
    "savings_amount": 253,
    "savings_pct": 69,
    "precautions": "उपयोग के बाद हमेशा पानी से कुल्ला करें।",
    "disease_purpose": "दमा की सूजन को नियंत्रित रखने वाला इनहेलर।",
    "pmbjp_code": "PMBJP-0706",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Budesonide IP 200mcg/puff"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "asthma",
      "copd",
      "cough"
    ],
    "nlem_ceiling_price": 125
  },
  {
    "id": 79,
    "brand_name": "Levocet 5",
    "aliases": [
      "Levocetirizine 5"
    ],
    "chemical_salt": "Levocetirizine Hydrochloride IP 5mg",
    "strength": "5mg",
    "category": "respiratory",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 48,
    "jan_aushadhi_rate": 5.5,
    "generic_salt_name": "Levocetirizine Hydrochloride IP 5mg",
    "generic_salt_name_hi": "Levocetirizine Hydrochloride IP 5mg",
    "rx_required": false,
    "precautions_hi": "रात में सोते समय लें; सुस्ती लगे तो वाहन न चलाएं।",
    "precautions_en": "Take at bedtime; avoid driving if drowsy.",
    "disease_purpose_hi": "एलर्जी, छींक और खुजली से राहत।",
    "disease_purpose_en": "Antihistamine for allergic rhinitis, itching, and hives.",
    "catalog_code": "AM-1079",
    "savings_amount": 42.5,
    "savings_pct": 89,
    "precautions": "रात में सोते समय लें; सुस्ती लगे तो वाहन न चलाएं।",
    "disease_purpose": "एलर्जी, छींक और खुजली से राहत।",
    "pmbjp_code": "PMBJP-0707",
    "source_registry": "PMBJP",
    "salt_components": [
      "Levocetirizine Hydrochloride IP 5mg"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "allergy",
      "sneezing",
      "itching",
      "urticaria"
    ],
    "nlem_ceiling_price": 6.5
  },
  {
    "id": 80,
    "brand_name": "Sinarest New",
    "aliases": [
      "Chlorpheniramine Paracetamol Phenylephrine"
    ],
    "chemical_salt": "Paracetamol (500mg) + Phenylephrine (10mg) + Chlorpheniramine (2mg)",
    "strength": "500mg + 10mg + 2mg",
    "category": "respiratory",
    "form": "tablet",
    "pack_size_en": "10 Tablets / Strip",
    "pack_size_hi": "10 गोलियां / स्ट्रिप",
    "branded_mrp": 72,
    "jan_aushadhi_rate": 12,
    "generic_salt_name": "Paracetamol (500mg) + Phenylephrine (10mg) + Chlorpheniramine (2mg)",
    "generic_salt_name_hi": "Paracetamol (500mg) + Phenylephrine (10mg) + Chlorpheniramine (2mg)",
    "rx_required": false,
    "precautions_hi": "अनियंत्रित हाई बीपी में बिना डॉक्टर सलाह न लें। हल्की नींद आ सकती है।",
    "precautions_en": "Avoid in uncontrolled hypertension due to Phenylephrine. May cause drowsiness.",
    "disease_purpose_hi": "जुकाम, बंद नाक, छींक और बुखार में राहत।",
    "disease_purpose_en": "Multi-symptom relief from common cold, blocked nose, and fever.",
    "catalog_code": "AM-1080",
    "savings_amount": 60,
    "savings_pct": 83,
    "precautions": "अनियंत्रित हाई बीपी में बिना डॉक्टर सलाह न लें। हल्की नींद आ सकती है।",
    "disease_purpose": "जुकाम, बंद नाक, छींक और बुखार में राहत।",
    "pmbjp_code": "PMBJP-0708",
    "source_registry": "CDSCO",
    "salt_components": [
      "Paracetamol (500mg)",
      "Phenylephrine (10mg)",
      "Chlorpheniramine (2mg)"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "cold",
      "nasal_congestion",
      "fever",
      "headache"
    ],
    "nlem_ceiling_price": 14.5
  },
  {
    "id": 81,
    "brand_name": "Mucolite SR",
    "aliases": [
      "Ambroxol 75 SR"
    ],
    "chemical_salt": "Ambroxol Hydrochloride IP 75mg SR",
    "strength": "75mg SR",
    "category": "respiratory",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 94,
    "jan_aushadhi_rate": 15,
    "generic_salt_name": "Ambroxol Hydrochloride IP 75mg SR",
    "generic_salt_name_hi": "Ambroxol Hydrochloride IP 75mg SR",
    "rx_required": false,
    "precautions_hi": "गुनगुना पानी पिएं। 2 सप्ताह से अधिक खांसी रहने पर डॉक्टर से मिलें।",
    "precautions_en": "Drink warm water to help loosen mucus. Seek care if cough lasts >2 weeks.",
    "disease_purpose_hi": "बलगम को पतला कर खांसी में राहत देने के लिए।",
    "disease_purpose_en": "Mucolytic capsule that thins thick phlegm in wet cough.",
    "catalog_code": "AM-1081",
    "savings_amount": 79,
    "savings_pct": 84,
    "precautions": "गुनगुना पानी पिएं। 2 सप्ताह से अधिक खांसी रहने पर डॉक्टर से मिलें।",
    "disease_purpose": "बलगम को पतला कर खांसी में राहत देने के लिए।",
    "pmbjp_code": "PMBJP-0709",
    "source_registry": "PMBJP",
    "salt_components": [
      "Ambroxol Hydrochloride IP 75mg SR"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "wet_cough",
      "cough",
      "mucus"
    ],
    "nlem_ceiling_price": 17.5
  },
  {
    "id": 82,
    "brand_name": "Otrivin Adult Nasal Drops",
    "aliases": [
      "Xylometazoline 0.1%"
    ],
    "chemical_salt": "Xylometazoline Hydrochloride IP 0.1% w/v",
    "strength": "0.1% w/v",
    "category": "respiratory",
    "form": "drops",
    "pack_size_en": "10ml Nasal Spray/Drops",
    "pack_size_hi": "10ml नेज़ल ड्रॉप्स",
    "branded_mrp": 85,
    "jan_aushadhi_rate": 19,
    "generic_salt_name": "Xylometazoline Hydrochloride IP 0.1% w/v",
    "generic_salt_name_hi": "Xylometazoline Hydrochloride IP 0.1% w/v",
    "rx_required": false,
    "precautions_hi": "लगातार 5 दिन से अधिक उपयोग न करें।",
    "precautions_en": "Do not use continuously for more than 5 days to avoid rebound congestion.",
    "disease_purpose_hi": "बंद नाक खोलने के लिए नेज़ल ड्रॉप्स।",
    "disease_purpose_en": "Topical nasal decongestant for blocked nose.",
    "catalog_code": "AM-1082",
    "savings_amount": 66,
    "savings_pct": 78,
    "precautions": "लगातार 5 दिन से अधिक उपयोग न करें।",
    "disease_purpose": "बंद नाक खोलने के लिए नेज़ल ड्रॉप्स।",
    "pmbjp_code": "PMBJP-0710",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Xylometazoline Hydrochloride IP 0.1% w/v"
    ],
    "therapeutic_class": "Respiratory & Anti-allergic",
    "indications": [
      "nasal_congestion",
      "cold",
      "sinusitis"
    ],
    "nlem_ceiling_price": 22
  },
  {
    "id": 83,
    "brand_name": "Folvite 5",
    "aliases": [
      "Folic Acid 5mg"
    ],
    "chemical_salt": "Folic Acid IP 5mg",
    "strength": "5mg",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "45 Tablets / Strip",
    "pack_size_hi": "45 गोलियां / स्ट्रिप",
    "branded_mrp": 76,
    "jan_aushadhi_rate": 11,
    "generic_salt_name": "Folic Acid IP 5mg",
    "generic_salt_name_hi": "Folic Acid IP 5mg",
    "rx_required": false,
    "precautions_hi": "डॉक्टर के निर्देशानुसार लें।",
    "precautions_en": "Take as advised by doctor; rule out Vitamin B12 deficiency in macrocytic anemia.",
    "disease_purpose_hi": "फोलिक एसिड की कमी और एनीमिया के उपचार में।",
    "disease_purpose_en": "Prevents and treats folate deficiency anemia.",
    "catalog_code": "AM-1083",
    "savings_amount": 65,
    "savings_pct": 86,
    "precautions": "डॉक्टर के निर्देशानुसार लें।",
    "disease_purpose": "फोलिक एसिड की कमी और एनीमिया के उपचार में।",
    "pmbjp_code": "PMBJP-0806",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Folic Acid IP 5mg"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "anemia",
      "folate_deficiency",
      "pregnancy_care"
    ],
    "nlem_ceiling_price": 13
  },
  {
    "id": 84,
    "brand_name": "Evion 400",
    "aliases": [
      "Vitamin E 400"
    ],
    "chemical_salt": "Tocopheryl Acetate (Vitamin E) IP 400mg",
    "strength": "400mg",
    "category": "vitamin",
    "form": "capsule",
    "pack_size_en": "10 Capsules / Strip",
    "pack_size_hi": "10 कैप्सूल / स्ट्रिप",
    "branded_mrp": 42,
    "jan_aushadhi_rate": 14,
    "generic_salt_name": "Tocopheryl Acetate (Vitamin E) IP 400mg",
    "generic_salt_name_hi": "Tocopheryl Acetate (Vitamin E) IP 400mg",
    "rx_required": false,
    "precautions_hi": "खून पतला करने वाली दवा ले रहे हों तो डॉक्टर से पूछें।",
    "precautions_en": "Consult doctor if on blood thinners like warfarin.",
    "disease_purpose_hi": "विटामिन E की कमी और मांसपेशी स्वास्थ्य के लिए।",
    "disease_purpose_en": "Antioxidant Vitamin E supplement.",
    "catalog_code": "AM-1084",
    "savings_amount": 28,
    "savings_pct": 67,
    "precautions": "खून पतला करने वाली दवा ले रहे हों तो डॉक्टर से पूछें।",
    "disease_purpose": "विटामिन E की कमी और मांसपेशी स्वास्थ्य के लिए।",
    "pmbjp_code": "PMBJP-0807",
    "source_registry": "PMBJP",
    "salt_components": [
      "Tocopheryl Acetate (Vitamin E) IP 400mg"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "vitamin_e_deficiency",
      "muscle_cramps"
    ],
    "nlem_ceiling_price": 16
  },
  {
    "id": 85,
    "brand_name": "Limcee 500",
    "aliases": [
      "Vitamin C 500"
    ],
    "chemical_salt": "Ascorbic Acid (Vitamin C) IP 500mg",
    "strength": "500mg",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "15 Chewable Tablets",
    "pack_size_hi": "15 चबाने योग्य गोलियां",
    "branded_mrp": 25,
    "jan_aushadhi_rate": 8.5,
    "generic_salt_name": "Ascorbic Acid (Vitamin C) IP 500mg",
    "generic_salt_name_hi": "Ascorbic Acid (Vitamin C) IP 500mg",
    "rx_required": false,
    "precautions_hi": "किडनी स्टोन का इतिहास हो तो अत्यधिक मात्रा न लें।",
    "precautions_en": "Avoid excessive doses if prone to oxalate kidney stones.",
    "disease_purpose_hi": "विटामिन C की पूर्ति और रोग प्रतिरोधक क्षमता में सहायक।",
    "disease_purpose_en": "Vitamin C supplement supporting tissue repair and immunity.",
    "catalog_code": "AM-1085",
    "savings_amount": 16.5,
    "savings_pct": 66,
    "precautions": "किडनी स्टोन का इतिहास हो तो अत्यधिक मात्रा न लें।",
    "disease_purpose": "विटामिन C की पूर्ति और रोग प्रतिरोधक क्षमता में सहायक।",
    "pmbjp_code": "PMBJP-0808",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ascorbic Acid (Vitamin C) IP 500mg"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "vitamin_c_deficiency",
      "immunity"
    ],
    "nlem_ceiling_price": 10
  },
  {
    "id": 86,
    "brand_name": "Zincovit",
    "aliases": [
      "Multivitamin Zinc"
    ],
    "chemical_salt": "Multivitamins + Multiminerals + Zinc Sulphate",
    "strength": "20mg Zinc + Vitamins",
    "category": "vitamin",
    "form": "tablet",
    "pack_size_en": "15 Tablets / Strip",
    "pack_size_hi": "15 गोलियां / स्ट्रिप",
    "branded_mrp": 110,
    "jan_aushadhi_rate": 22,
    "generic_salt_name": "Multivitamins + Multiminerals + Zinc Sulphate",
    "generic_salt_name_hi": "Multivitamins + Multiminerals + Zinc Sulphate",
    "rx_required": false,
    "precautions_hi": "भोजन के बाद लें।",
    "precautions_en": "Take after meals to avoid mild nausea from zinc.",
    "disease_purpose_hi": "कमजोरी और पोषण की कमी में सहायक मल्टीविटामिन।",
    "disease_purpose_en": "Nutritional multivitamin and zinc supplement for recovery.",
    "catalog_code": "AM-1086",
    "savings_amount": 88,
    "savings_pct": 80,
    "precautions": "भोजन के बाद लें।",
    "disease_purpose": "कमजोरी और पोषण की कमी में सहायक मल्टीविटामिन।",
    "pmbjp_code": "PMBJP-0809",
    "source_registry": "PMBJP",
    "salt_components": [
      "Multivitamins",
      "Multiminerals",
      "Zinc Sulphate"
    ],
    "therapeutic_class": "Vitamins, Minerals & Hematinics",
    "indications": [
      "vitamin_deficiency",
      "weakness",
      "recovery"
    ],
    "nlem_ceiling_price": 25
  },
  {
    "id": 87,
    "brand_name": "Eltroxin 25mcg",
    "aliases": [
      "Levothyroxine 25mcg"
    ],
    "chemical_salt": "Thyroxine Sodium IP 25mcg",
    "strength": "25mcg",
    "category": "general",
    "form": "tablet",
    "pack_size_en": "100 Tablets / Bottle",
    "pack_size_hi": "100 गोलियां / बोतल",
    "branded_mrp": 120,
    "jan_aushadhi_rate": 18,
    "generic_salt_name": "Thyroxine Sodium IP 25mcg",
    "generic_salt_name_hi": "Thyroxine Sodium IP 25mcg",
    "rx_required": true,
    "precautions_hi": "सुबह खाली पेट नाश्ते से 45 मिनट पहले लें।",
    "precautions_en": "Take early morning on empty stomach 45 min before breakfast.",
    "disease_purpose_hi": "थायरॉयड हार्मोन के संतुलन हेतु।",
    "disease_purpose_en": "Low-dose thyroid hormone replacement.",
    "catalog_code": "AM-1087",
    "savings_amount": 102,
    "savings_pct": 85,
    "precautions": "सुबह खाली पेट नाश्ते से 45 मिनट पहले लें।",
    "disease_purpose": "थायरॉयड हार्मोन के संतुलन हेतु।",
    "pmbjp_code": "PMBJP-0902",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Thyroxine Sodium IP 25mcg"
    ],
    "therapeutic_class": "Endocrine & Thyroid",
    "indications": [
      "hypothyroidism",
      "thyroid"
    ],
    "nlem_ceiling_price": 21
  },
  {
    "id": 88,
    "brand_name": "Betnovate-N Cream",
    "aliases": [
      "Betamethasone Neomycin Cream"
    ],
    "chemical_salt": "Betamethasone Valerate (0.1%) + Neomycin (0.5%)",
    "strength": "20g Tube",
    "category": "general",
    "form": "cream",
    "pack_size_en": "20g Topical Cream",
    "pack_size_hi": "20g क्रीम ट्यूब",
    "branded_mrp": 62,
    "jan_aushadhi_rate": 15,
    "generic_salt_name": "Betamethasone Valerate (0.1%) + Neomycin (0.5%)",
    "generic_salt_name_hi": "Betamethasone Valerate (0.1%) + Neomycin (0.5%)",
    "rx_required": true,
    "precautions_hi": "केवल बाहरी उपयोग के लिए। बिना सलाह चेहरे या फंगल संक्रमण पर न लगाएं।",
    "precautions_en": "External use only. Do not apply on face or fungal infections without doctor advice.",
    "disease_purpose_hi": "त्वचा की सूजन और सेकेंडरी बैक्टीरियल संक्रमण में।",
    "disease_purpose_en": "Topical steroid-antibiotic cream for inflamed bacterial skin dermatitis.",
    "catalog_code": "AM-1088",
    "savings_amount": 47,
    "savings_pct": 76,
    "precautions": "केवल बाहरी उपयोग के लिए। बिना सलाह चेहरे या फंगल संक्रमण पर न लगाएं।",
    "disease_purpose": "त्वचा की सूजन और सेकेंडरी बैक्टीरियल संक्रमण में।",
    "pmbjp_code": "PMBJP-1001",
    "source_registry": "CDSCO",
    "salt_components": [
      "Betamethasone Valerate (0.1%)",
      "Neomycin (0.5%)"
    ],
    "therapeutic_class": "Dermatology & Topical Care",
    "indications": [
      "skin_allergy",
      "eczema",
      "skin_rash"
    ],
    "nlem_ceiling_price": 18
  },
  {
    "id": 89,
    "brand_name": "Candid-B Cream",
    "aliases": [
      "Clotrimazole Beclometasone Cream"
    ],
    "chemical_salt": "Clotrimazole (1% w/w) + Beclometasone (0.025% w/w)",
    "strength": "15g Tube",
    "category": "general",
    "form": "cream",
    "pack_size_en": "15g Antifungal Cream",
    "pack_size_hi": "15g एंटीफंगल क्रीम",
    "branded_mrp": 138,
    "jan_aushadhi_rate": 22,
    "generic_salt_name": "Clotrimazole (1% w/w) + Beclometasone (0.025% w/w)",
    "generic_salt_name_hi": "Clotrimazole (1% w/w) + Beclometasone (0.025% w/w)",
    "rx_required": true,
    "precautions_hi": "केवल बाहरी उपयोग के लिए; डॉक्टर की बताई अवधि तक ही लगाएं।",
    "precautions_en": "External use only; use strictly for duration advised by dermatologist.",
    "disease_purpose_hi": "दाद, खुजली और फंगल त्वचा संक्रमण के लिए।",
    "disease_purpose_en": "Antifungal and anti-inflammatory cream for fungal skin infections.",
    "catalog_code": "AM-1089",
    "savings_amount": 116,
    "savings_pct": 84,
    "precautions": "केवल बाहरी उपयोग के लिए; डॉक्टर की बताई अवधि तक ही लगाएं।",
    "disease_purpose": "दाद, खुजली और फंगल त्वचा संक्रमण के लिए।",
    "pmbjp_code": "PMBJP-1002",
    "source_registry": "PMBJP",
    "salt_components": [
      "Clotrimazole (1% w/w)",
      "Beclometasone (0.025% w/w)"
    ],
    "therapeutic_class": "Dermatology & Topical Care",
    "indications": [
      "fungal_infection",
      "skin_allergy",
      "itching"
    ],
    "nlem_ceiling_price": 25
  },
  {
    "id": 90,
    "brand_name": "Ciplox Eye/Ear Drops",
    "aliases": [
      "Ciprofloxacin Drops 0.3%"
    ],
    "chemical_salt": "Ciprofloxacin Hydrochloride IP 0.3% w/v",
    "strength": "0.3% w/v",
    "category": "general",
    "form": "drops",
    "pack_size_en": "10ml Sterile Drops",
    "pack_size_hi": "10ml ड्रॉप्स",
    "branded_mrp": 19,
    "jan_aushadhi_rate": 7.5,
    "generic_salt_name": "Ciprofloxacin Hydrochloride IP 0.3% w/v",
    "generic_salt_name_hi": "Ciprofloxacin Hydrochloride IP 0.3% w/v",
    "rx_required": true,
    "precautions_hi": "ड्रॉपर की नोक को आंख या किसी सतह से न छुएं। खोलने के 1 महीने के भीतर उपयोग करें।",
    "precautions_en": "Do not touch dropper tip to eye or surface. Use within 1 month of opening.",
    "disease_purpose_hi": "आंख और कान के बैक्टीरियल संक्रमण के उपचार हेतु।",
    "disease_purpose_en": "Antibiotic drops for bacterial conjunctivitis and ear infections.",
    "catalog_code": "AM-1090",
    "savings_amount": 11.5,
    "savings_pct": 61,
    "precautions": "ड्रॉपर की नोक को आंख या किसी सतह से न छुएं। खोलने के 1 महीने के भीतर उपयोग करें।",
    "disease_purpose": "आंख और कान के बैक्टीरियल संक्रमण के उपचार हेतु।",
    "pmbjp_code": "PMBJP-1003",
    "source_registry": "NLEM-2022",
    "salt_components": [
      "Ciprofloxacin Hydrochloride IP 0.3% w/v"
    ],
    "therapeutic_class": "Dermatology & Topical Care",
    "indications": [
      "eye_infection",
      "ear_infection",
      "conjunctivitis"
    ],
    "nlem_ceiling_price": 9
  }
];

  const MEDICINES_DATA = RAW_MEDICINES.map((m) => {
    const savings_amount = m.savings_amount !== undefined
      ? Number(m.savings_amount)
      : Number((m.branded_mrp - m.jan_aushadhi_rate).toFixed(2));
    const savings_pct = m.savings_pct !== undefined
      ? Number(m.savings_pct)
      : Math.round((1 - m.jan_aushadhi_rate / m.branded_mrp) * 100);
    return {
      ...m,
      catalog_code: m.catalog_code || ('AM-' + String(1000 + m.id)),
      savings_amount,
      savings_pct,
      precautions: m.precautions || m.precautions_hi,
      disease_purpose: m.disease_purpose || m.disease_purpose_hi
    };
  });

  function getMedicineById(id) {
    return MEDICINES_DATA.find((m) => m.id === id) || null;
  }

  function buildSampleItem(medicineId, extras) {
    const m = getMedicineById(medicineId);
    if (!m) {
      throw new Error('Missing canonical medicine id: ' + medicineId);
    }
    return {
      medicineId: m.id,
      catalog_code: m.catalog_code,
      pmbjp_code: m.pmbjp_code || '',
      source_registry: m.source_registry || 'PMBJP',
      brand: m.brand_name,
      salt: m.chemical_salt,
      pmbjp: m.generic_salt_name,
      pmbjp_hi: m.generic_salt_name_hi,
      mrp: m.branded_mrp,
      generic: m.jan_aushadhi_rate,
      savings_amount: m.savings_amount,
      savings_pct: m.savings_pct,
      form: m.form,
      pack_size_en: m.pack_size_en,
      pack_size_hi: m.pack_size_hi,
      rx_required: m.rx_required,
      dosage_hi: extras.dosage_hi,
      dosage_en: extras.dosage_en,
      dosage: extras.dosage_hi,
      confidence: extras.confidence || 'medium',
      confidencePct: extras.confidencePct || (extras.confidence === 'high' ? 94 : extras.confidence === 'low' ? 62 : 78),
      note_hi: extras.note_hi || '',
      note_en: extras.note_en || ''
    };
  }

  function computeTotals(items) {
    const brandedTotal = Number(items.reduce((s, it) => s + it.mrp, 0).toFixed(2));
    const genericTotal = Number(items.reduce((s, it) => s + it.generic, 0).toFixed(2));
    const netSavings = Number((brandedTotal - genericTotal).toFixed(2));
    const savingsPct = brandedTotal > 0 ? Math.round((netSavings / brandedTotal) * 100) : 0;
    return { brandedTotal, genericTotal, netSavings, savingsPct };
  }

  const LANDING_COMPARISON_IDS = [23, 14, 25, 26];
  const LANDING_COMPARISON = LANDING_COMPARISON_IDS.map((id) => getMedicineById(id)).filter(Boolean);

  function buildSample(spec) {
    const medicines = spec.items.map((it) => buildSampleItem(it.medicineId, it));
    return {
      id: spec.id,
      image: spec.image,
      svgPreview: spec.svgPreview || spec.image,
      mimeType: spec.mimeType || 'image/jpeg',
      conditionHint: spec.conditionHint || '',
      rawTextHint: spec.rawTextHint || '',
      label_hi: spec.label_hi,
      label_en: spec.label_en,
      patient_hi: spec.patient_hi,
      patient_en: spec.patient_en,
      patient: spec.patient_hi,
      doctor_hi: spec.doctor_hi,
      doctor_en: spec.doctor_en,
      doctor: spec.doctor_hi,
      medicines,
      totals: computeTotals(medicines)
    };
  }

  const SAMPLES_DATA = {
    sample1: buildSample({
      id: 'sample1',
      image: 'samples/sample1.jpg',
      svgPreview: 'assets/demo-rx-1.svg',
      mimeType: 'image/jpeg',
      conditionHint: 'Type 2 Diabetes & Dyslipidemia',
      rawTextHint: 'Januvia 100, Amaryl 1mg, Atorva 10, Pan 40',
      label_hi: 'सैंपल 1: डायबिटीज + कोलेस्ट्रॉल (Rx JPG)',
      label_en: 'Sample 1: Diabetes + Cholesterol (Rx JPG)',
      patient_hi: 'पंजीकृत सैंपल A (52 वर्ष, पुरुष)',
      patient_en: 'Sample Rx A (52Y, Male)',
      doctor_hi: 'क्लिनिक पर्ची सैंपल • फिजिशियन',
      doctor_en: 'Clinic Prescription Sample • Physician',
      items: [
        {
          medicineId: 23,
          dosage_hi: '1 गोली सुबह नाश्ते के बाद (1-0-0)',
          dosage_en: '1 tablet after breakfast (1-0-0)',
          confidence: 'high',
          confidencePct: 96
        },
        {
          medicineId: 21,
          dosage_hi: '1 गोली नाश्ते के साथ (1-0-0)',
          dosage_en: '1 tablet with breakfast (1-0-0)',
          confidence: 'low',
          confidencePct: 61,
          note_hi: 'अस्पष्ट हस्तलेखन — स्ट्रेंथ (1mg/2mg) पार्टनर मेडिकल स्टोर से सत्यापित कराएं।',
          note_en: 'Ambiguous handwriting — verify strength (1mg vs 2mg) with partner medical store.'
        },
        {
          medicineId: 24,
          dosage_hi: '1 गोली रात को सोने से पहले (0-0-1)',
          dosage_en: '1 tablet at bedtime (0-0-1)',
          confidence: 'medium',
          confidencePct: 82
        },
        {
          medicineId: 9,
          dosage_hi: '1 गोली सुबह खाली पेट (1-0-0)',
          dosage_en: '1 tablet empty stomach in morning (1-0-0)',
          confidence: 'high',
          confidencePct: 94
        }
      ]
    }),
    sample2: buildSample({
      id: 'sample2',
      image: 'samples/sample2.jpg',
      svgPreview: 'assets/demo-rx-2.svg',
      mimeType: 'image/jpeg',
      conditionHint: 'Hypertension & Acid Reflux',
      rawTextHint: 'Telma-H, Amlokind-AT, Razo 20',
      label_hi: 'सैंपल 2: ब्लड प्रेशर + एसिडिटी (Rx JPG)',
      label_en: 'Sample 2: Blood Pressure + Acidity (Rx JPG)',
      patient_hi: 'पंजीकृत सैंपल B (48 वर्ष, महिला)',
      patient_en: 'Sample Rx B (48Y, Female)',
      doctor_hi: 'क्लिनिक पर्ची सैंपल • मेडिसिन',
      doctor_en: 'Clinic Prescription Sample • Medicine',
      items: [
        {
          medicineId: 14,
          dosage_hi: '1 गोली सुबह नाश्ते के बाद (1-0-0)',
          dosage_en: '1 tablet after breakfast (1-0-0)',
          confidence: 'high',
          confidencePct: 94
        },
        {
          medicineId: 16,
          dosage_hi: '1 गोली शाम को तय समय पर (0-1-0)',
          dosage_en: '1 tablet every evening at fixed time (0-1-0)',
          confidence: 'medium',
          confidencePct: 80
        },
        {
          medicineId: 41,
          dosage_hi: '1 गोली सुबह खाली पेट (1-0-0)',
          dosage_en: '1 tablet empty stomach in morning (1-0-0)',
          confidence: 'high',
          confidencePct: 95
        }
      ]
    }),
    sample3: buildSample({
      id: 'sample3',
      image: 'samples/sample3.jpg',
      svgPreview: 'assets/demo-rx-3.svg',
      mimeType: 'image/jpeg',
      conditionHint: 'Upper Respiratory Infection & Fever',
      rawTextHint: 'Augmentin 625 Duo, Dolo 650, Montair LC',
      label_hi: 'सैंपल 3: संक्रमण + बुखार (Rx JPG)',
      label_en: 'Sample 3: Infection + Fever (Rx JPG)',
      patient_hi: 'पंजीकृत सैंपल C (34 वर्ष, पुरुष)',
      patient_en: 'Sample Rx C (34Y, Male)',
      doctor_hi: 'क्लिनिक पर्ची सैंपल • जनरल क्लिनिक',
      doctor_en: 'Clinic Prescription Sample • General Clinic',
      items: [
        {
          medicineId: 26,
          dosage_hi: '1 गोली सुबह-शाम भोजन के बाद (1-0-1)',
          dosage_en: '1 tablet twice daily after food (1-0-1)',
          confidence: 'low',
          confidencePct: 64,
          note_hi: 'पेनिसिलिन एलर्जी की जांच आवश्यक; मेडिकल स्टोर/फार्मासिस्ट से पुष्टि करें।',
          note_en: 'Check penicillin allergy before dispensing; confirm with partner medical store.'
        },
        {
          medicineId: 1,
          dosage_hi: '1 गोली बुखार होने पर (डॉक्टर अनुसार)',
          dosage_en: '1 tablet as needed for fever (per doctor advice)',
          confidence: 'high',
          confidencePct: 96
        },
        {
          medicineId: 32,
          dosage_hi: '1 गोली रात को सोने से पहले (0-0-1)',
          dosage_en: '1 tablet at bedtime (0-0-1)',
          confidence: 'high',
          confidencePct: 91
        }
      ]
    }),
    sample4: buildSample({
      id: 'sample4',
      image: 'samples/sample4.jpg',
      svgPreview: 'assets/demo-rx-4.svg',
      mimeType: 'image/jpeg',
      conditionHint: 'Stomach Pain, Spasm & Acidity',
      rawTextHint: 'Meftal-Spas, Pan-D, Emeset 4',
      label_hi: 'सैंपल 4: पेट दर्द + गैस + मतली (Rx JPG)',
      label_en: 'Sample 4: Stomach Pain + Acidity (Rx JPG)',
      patient_hi: 'पंजीकृत सैंपल D (38 वर्ष, महिला)',
      patient_en: 'Sample Rx D (38Y, Female)',
      doctor_hi: 'क्लिनिक पर्ची सैंपल • गैस्ट्रो केयर',
      doctor_en: 'Clinic Prescription Sample • Gastro Care',
      items: [
        {
          medicineId: 6,
          dosage_hi: '1 गोली सुबह-शाम भोजन के बाद (1-0-1)',
          dosage_en: '1 tablet twice daily after food for abdominal cramps (1-0-1)',
          confidence: 'high',
          confidencePct: 95
        },
        {
          medicineId: 8,
          dosage_hi: '1 कैप्सूल सुबह नाश्ते से पहले (1-0-0)',
          dosage_en: '1 capsule before breakfast (1-0-0)',
          confidence: 'high',
          confidencePct: 94
        },
        {
          medicineId: 12,
          dosage_hi: '1 गोली आवश्यकतानुसार मतली में (SOS)',
          dosage_en: '1 tablet SOS for nausea/vomiting',
          confidence: 'high',
          confidencePct: 92
        }
      ]
    }),
    media_1791218841325: buildSample({
      id: 'media_1791218841325',
      image: 'samples/media_1791218841325.jpg',
      svgPreview: 'assets/demo-rx-4.svg',
      mimeType: 'image/jpeg',
      conditionHint: 'Cardio-Metabolic & Allergy Care',
      rawTextHint: 'Rosuvas 10, Galvus 50, Montair-LC',
      label_hi: 'सैंपल 5: कोलेस्ट्रॉल + डायबिटीज + एलर्जी (Rx JPG)',
      label_en: 'Sample 5: Cholesterol + Diabetes + Allergy (Rx JPG)',
      patient_hi: 'पंजीकृत सैंपल E (61 वर्ष, पुरुष)',
      patient_en: 'Sample Rx E (61Y, Male)',
      doctor_hi: 'क्लिनिक पर्ची सैंपल • कार्डियो-मेटाबॉलिक',
      doctor_en: 'Clinic Prescription Sample • Cardio-Metabolic',
      items: [
        {
          medicineId: 25,
          dosage_hi: '1 गोली रात को भोजन के बाद (0-0-1)',
          dosage_en: '1 tablet after dinner (0-0-1)',
          confidence: 'high',
          confidencePct: 93
        },
        {
          medicineId: 42,
          dosage_hi: '1 गोली सुबह व शाम (1-0-1)',
          dosage_en: '1 tablet morning and evening (1-0-1)',
          confidence: 'medium',
          confidencePct: 84
        },
        {
          medicineId: 32,
          dosage_hi: '1 गोली रात को सोते समय (0-0-1)',
          dosage_en: '1 tablet at bedtime (0-0-1)',
          confidence: 'high',
          confidencePct: 94
        }
      ]
    })
  };

  const PHARMACIST_DEMO_CASES = [
    {
      id: 'RX-SAMPLE-101',
      image: 'samples/sample1.jpg',
      patientAge: '52Y / Male',
      patientAge_hi: '52 वर्ष / पुरुष',
      patientLabel_en: 'Sample Case A (Diabetes + Lipid follow-up)',
      patientLabel_hi: 'सैंपल केस A (डायबिटीज + कोलेस्ट्रॉल फॉलो-अप)',
      allergyNote_en: 'Allergies: Re-confirm verbally with patient before dispensing.',
      allergyNote_hi: 'एलर्जी: दवा देने से पहले रोगी से मौखिक पुष्टि करें।',
      status: 'pending',
      flaggedItemIds: [21],
      items: SAMPLES_DATA.sample1.medicines,
      checklist: [
        {
          id: 'chk-101-1',
          text_en: 'Verify illegible handwritten strength for Amaryl (1mg vs 2mg) against original Rx.',
          text_hi: 'मूल पर्ची पर Amaryl की अस्पष्ट स्ट्रेंथ (1mg बनाम 2mg) की पुष्टि करें।',
          checked: false
        },
        {
          id: 'chk-101-2',
          text_en: 'Confirm patient allergy history and kidney function note for Sitagliptin 100mg.',
          text_hi: 'Sitagliptin 100mg के लिए रोगी की एलर्जी और किडनी जांच स्थिति की पुष्टि करें।',
          checked: false
        },
        {
          id: 'chk-101-3',
          text_en: 'Check generic bioequivalence, exact pack count, and counsel on low blood sugar signs.',
          text_hi: 'जेनेरिक समानता, सटीक पैक गिनती जांचें और लो शुगर के लक्षणों की जानकारी दें।',
          checked: false
        }
      ]
    },
    {
      id: 'RX-SAMPLE-102',
      image: 'samples/sample3.jpg',
      patientAge: '34Y / Male',
      patientAge_hi: '34 वर्ष / पुरुष',
      patientLabel_en: 'Sample Case B (Acute Infection + Fever)',
      patientLabel_hi: 'सैंपल केस B (संक्रमण + बुखार)',
      allergyNote_en: 'Allergy Alert: Confirm NO penicillin/beta-lactam allergy before dispensing Amoxicillin.',
      allergyNote_hi: 'एलर्जी चेतावनी: Amoxicillin देने से पहले पेनिसिलिन एलर्जी न होने की पुष्टि करें।',
      status: 'pending',
      flaggedItemIds: [26],
      items: SAMPLES_DATA.sample3.medicines,
      checklist: [
        {
          id: 'chk-102-1',
          text_en: 'Confirm penicillin allergy status before approving Amoxicillin + Clavulanic Acid 625mg.',
          text_hi: 'Amoxicillin + Clavulanic Acid 625mg अनुमोदित करने से पहले पेनिसिलिन एलर्जी की जांच करें।',
          checked: false
        },
        {
          id: 'chk-102-2',
          text_en: 'Verify antibiotic course duration on original prescription (avoid incomplete course).',
          text_hi: 'मूल पर्ची पर एंटीबायोटिक कोर्स की अवधि जांचें (अधूरे कोर्स से बचें)।',
          checked: false
        },
        {
          id: 'chk-102-3',
          text_en: 'Check Paracetamol 650mg max daily limit (avoid duplicate fever medicines).',
          text_hi: 'Paracetamol 650mg की दैनिक सीमा जांचें (दोहरी दवा से बचें)।',
          checked: false
        }
      ]
    }
  ];

  const ROADMAP_DATA = {
    isIllustrative: true,
    footnote_en:
      'Illustrative planning projections based on pilot business model assumptions — NOT audited actuals or financial advice.',
    footnote_hi:
      'पायलट बिजनेस मॉडल मान्यताओं पर आधारित योजनाबद्ध अनुमान — ये ऑडिट किए गए वास्तविक आंकड़े नहीं हैं।',
    rows: [
      {
        year: 'Y1 (2026)',
        phase_en: 'Local Pilot',
        phase_hi: 'स्थानीय पायलट',
        families: '1,500',
        scans: '6,000',
        kendras: '15',
        estSavings_en: '₹18 Lakh*',
        estSavings_hi: '₹18 लाख*',
        revenue_en: '₹3.2 Lakh*',
        revenue_hi: '₹3.2 लाख*',
        focus_en: 'City partner stores, labs & doctors pilot, 100-Rx accuracy audit',
        focus_hi: 'शहर पार्टनर स्टोर, लैब और डॉक्टर पायलट व 100-पर्ची सटीकता परीक्षण'
      },
      {
        year: 'Y2 (2027)',
        phase_en: 'District Scale',
        phase_hi: 'जनपद विस्तार',
        families: '10,000',
        scans: '48,000',
        kendras: '80',
        estSavings_en: '₹1.2 Cr*',
        estSavings_hi: '₹1.2 करोड़*',
        revenue_en: '₹12 Lakh*',
        revenue_hi: '₹12 लाख*',
        focus_en: 'Store confirmation feedback loop + home pathology fulfillment',
        focus_hi: 'स्टोर पुष्टि फीडबैक लूप और होम पैथोलॉजी सेवा'
      },
      {
        year: 'Y3 (2028)',
        phase_en: 'Regional',
        phase_hi: 'क्षेत्रीय विस्तार',
        families: '50,000',
        scans: '2.5 Lakh',
        kendras: '350',
        estSavings_en: '₹6.0 Cr*',
        estSavings_hi: '₹6.0 करोड़*',
        revenue_en: '₹48 Lakh*',
        revenue_hi: '₹48 लाख*',
        focus_en: 'B2B Kendra SaaS + ABDM/ABHA readiness',
        focus_hi: 'B2B केंद्र SaaS व ABDM/ABHA तैयारी'
      },
      {
        year: 'Y4 (2029)',
        phase_en: 'Multi-State',
        phase_hi: 'बहु-राज्य',
        families: '1.8 Lakh',
        scans: '9.0 Lakh',
        kendras: '1,100',
        estSavings_en: '₹22 Cr*',
        estSavings_hi: '₹22 करोड़*',
        revenue_en: '₹1.6 Cr*',
        revenue_hi: '₹1.6 करोड़*',
        focus_en: 'CSR/NGO sponsored rural passes + regional languages',
        focus_hi: 'CSR/NGO प्रायोजित पास व क्षेत्रीय भाषाएं'
      },
      {
        year: 'Y5 (2030)',
        phase_en: 'National Vision',
        phase_hi: 'राष्ट्रीय लक्ष्य',
        families: '5.0 Lakh+',
        scans: '25 Lakh+',
        kendras: '2,500+',
        estSavings_en: '₹60 Cr*',
        estSavings_hi: '₹60 करोड़*',
        revenue_en: '₹4.2 Cr*',
        revenue_hi: '₹4.2 करोड़*',
        focus_en: 'Full care network + verified DPI integrations',
        focus_hi: 'संपूर्ण केयर नेटवर्क + प्रमाणित DPI एकीकरण'
      }
    ]
  };

  const KENDRA_INFO = {
    city_en: 'Partner Jan Aushadhi & Medical Store Network',
    city_hi: 'पार्टनर जन औषधि एवं मेडिकल स्टोर नेटवर्क',
    verifyNote_en:
      'Select your nearest partner medical store by pincode or verify official PMBI Kendra locations at janaushadhi.gov.in.',
    verifyNote_hi:
      'पिनकोड से अपने नजदीकी पार्टनर मेडिकल स्टोर को चुनें या आधिकारिक PMBI पोर्टल (janaushadhi.gov.in) पर जांचें।',
    areas: [
      { en: 'New Delhi — Lajpat Nagar II (110024)', hi: 'नई दिल्ली — लाजपत नगर II (110024)' },
      { en: 'Bengaluru — Indiranagar 100ft Rd (560038)', hi: 'बेंगलुरु — इंदिरानगर 100ft रोड (560038)' },
      { en: 'Mumbai — Andheri West (400053)', hi: 'मुंबई — अंधेरी वेस्ट (400053)' },
      { en: 'Lucknow — Gomti Nagar (226010)', hi: 'लखनऊ — गोमती नगर (226010)' }
    ]
  };

  const exportObj = {
    META,
    CATEGORIES,
    MEDICINES_DATA,
    LANDING_COMPARISON_IDS,
    LANDING_COMPARISON,
    SAMPLES_DATA,
    SAMPLE_PRESCRIPTIONS: SAMPLES_DATA,
    PHARMACIST_DEMO_CASES,
    ROADMAP_DATA,
    KENDRA_INFO,
    getMedicineById
  };

  if (typeof window !== 'undefined') {
    window.AROGYA_DATA = exportObj;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportObj;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.AROGYA_DATA = exportObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
