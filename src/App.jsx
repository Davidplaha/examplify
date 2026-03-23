import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './styles.css'

// ---------- View selection (login at /, dashboard at /demo1, vpn at /vpn, institutions at /institutions) ----------
const viewFromPath = () => {
  if (typeof window === 'undefined') return 'login'
  const path = window.location.pathname
  if (path.startsWith('/demo1')) return 'dashboard'
  if (path.startsWith('/vpn')) return 'vpn'
  if (path.startsWith('/institutions')) return 'institutions'
  return 'login'
}

const navigate = (path, setView) => {
  window.history.pushState({}, '', path)
  setView(viewFromPath())
}

// Target for Proceed action; use local path to avoid cross-origin nav issues
const DEST_URL = '/demo1/'
const PROCEED_DELAY_MS = 60000

// ---------- VPN Server Data ----------
const vpnRegions = [
  {
    code: 'us',
    country: 'United States',
    flag: '🇺🇸',
    cities: [
      { id: 'us-nyc', city: 'New York, NY', latency: 24, load: 45, best: true },
      { id: 'us-sfo', city: 'San Francisco, CA', latency: 38, load: 40 },
      { id: 'us-chi', city: 'Chicago, IL', latency: 30, load: 42 },
      { id: 'us-dfw', city: 'Dallas, TX', latency: 35, load: 38 },
      { id: 'us-mia', city: 'Miami, FL', latency: 46, load: 47 },
      { id: 'us-sea', city: 'Seattle, WA', latency: 41, load: 36 },
    ],
  },
  {
    code: 'uk',
    country: 'United Kingdom',
    flag: '🇬🇧',
    cities: [
      { id: 'uk-ldn', city: 'London', latency: 52, load: 32, best: true },
      { id: 'uk-man', city: 'Manchester', latency: 60, load: 35 },
      { id: 'uk-edi', city: 'Edinburgh', latency: 66, load: 31 },
    ],
  },
  {
    code: 'ca',
    country: 'Canada',
    flag: '🇨🇦',
    cities: [
      { id: 'ca-tor', city: 'Toronto', latency: 42, load: 51, best: true },
      { id: 'ca-van', city: 'Vancouver', latency: 55, load: 44 },
      { id: 'ca-mon', city: 'Montreal', latency: 48, load: 46 },
      { id: 'ca-cgy', city: 'Calgary', latency: 50, load: 40 },
    ],
  },
  {
    code: 'de',
    country: 'Germany',
    flag: '🇩🇪',
    cities: [
      { id: 'de-fra', city: 'Frankfurt', latency: 64, load: 28, best: true },
      { id: 'de-ber', city: 'Berlin', latency: 70, load: 30 },
      { id: 'de-muc', city: 'Munich', latency: 68, load: 33 },
    ],
  },
  {
    code: 'sg',
    country: 'Singapore',
    flag: '🇸🇬',
    cities: [{ id: 'sg-sin', city: 'Singapore', latency: 178, load: 41, best: true }],
  },
  {
    code: 'au',
    country: 'Australia',
    flag: '🇦🇺',
    cities: [
      { id: 'au-syd', city: 'Sydney', latency: 195, load: 23, best: true },
      { id: 'au-mel', city: 'Melbourne', latency: 202, load: 25 },
      { id: 'au-per', city: 'Perth', latency: 210, load: 27 },
    ],
  },
  {
    code: 'jp',
    country: 'Japan',
    flag: '🇯🇵',
    cities: [
      { id: 'jp-tyo', city: 'Tokyo', latency: 156, load: 67, best: true },
      { id: 'jp-osa', city: 'Osaka', latency: 162, load: 58 },
    ],
  },
]

const vpnServersFlat = vpnRegions.flatMap((r) =>
  r.cities.map((c) => ({
    ...c,
    country: r.country,
    flag: r.flag,
    code: r.code,
  }))
)

const protocols = [
  { id: 'wireguard', name: 'WireGuard', description: 'Fast & modern' },
  { id: 'openvpn-udp', name: 'OpenVPN UDP', description: 'Balanced' },
  { id: 'openvpn-tcp', name: 'OpenVPN TCP', description: 'Reliable' },
  { id: 'ikev2', name: 'IKEv2', description: 'Mobile-friendly' },
]

const examTypes = [
  'MCAT',
  'NAPLEX',
  'Respondus LockDown/Monitor',
  'Examplify',
  'ProctorU',
  'Pearson VUE',
  'Kryterion',
  'Moodle Quiz + Respondus',
  'Custom / Other',
]

const examTypeMeta = {
  'Examplify': {
    desc: 'Offline-secure client with encrypted exams; common in nursing/med programs.',
    notes: 'Requires Examplify install and exam download before start.',
  },
  'NAPLEX': {
    desc: 'North American Pharmacist Licensure Examination (NABP).',
    notes: '225 questions, 6-hour limit. Includes case-based scenarios, multi-select, and calculations. Calculator provided. Passing score: 75.',
  },
  'Respondus LockDown/Monitor': {
    desc: 'LockDown Browser with webcam/AI proctoring inside LMS.',
    notes: 'Students must install LDB, complete webcam check, and run a practice quiz.',
  },
  'ProctorU': {
    desc: 'Live remote proctoring with ID check, room scan, and live monitoring.',
    notes: 'Verify camera/mic; schedule time slot if required by course.',
  },
  'Pearson VUE': {
    desc: 'Test-center delivery for certs/admissions; fixed slots and IDs verified onsite.',
    notes: 'Requires scheduling via provider; arrive 30 minutes early with government ID.',
  },
  'Kryterion': {
    desc: 'OnVUE-style test-center/online delivery for certifications.',
    notes: 'System check recommended; follow vendor scheduling.',
  },
  'Moodle Quiz + Respondus': {
    desc: 'Moodle quiz enforced with Respondus LockDown + Monitor.',
    notes: 'Launch via LMS; practice quiz strongly recommended.',
  },
  'MCAT': {
    desc: 'AAMC standardized admissions exam at Pearson VUE centers.',
    notes: 'Schedule via AAMC; practice exam template provided here.',
  },
  'Custom / Other': {
    desc: 'Custom delivery or unlisted proctoring solution.',
    notes: 'Fill in details manually.',
  },
}

// ---------- Seeded RNG for per-user question variation ----------
function seededRng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff
    return (s >>> 0) / 0xffffffff
  }
}

function shuffleWithSeed(arr, seed) {
  const copy = [...arr]
  const rng = seededRng(seed)
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// ---------- Question banks by subject ----------
// Question types: 'single' (default), 'multi' (select all), 'calc' (numeric input)
const questionBanks = {
  LAW: [
    { q: 'Which of the following is required for a valid contract?', opts: ['Offer and acceptance', 'Only a written document', 'Government approval', 'Notarization'], ans: 0 },
    { q: 'What is "consideration" in contract law?', opts: ['The price of a contract', 'Something of value exchanged', 'A legal opinion', 'A court ruling'], ans: 1 },
    { q: 'Which doctrine allows a court to void an unconscionable contract?', opts: ['Estoppel', 'Unconscionability', 'Laches', 'Res judicata'], ans: 1 },
    { q: 'What is a breach of contract?', opts: ['Signing a contract', 'Failing to perform obligations', 'Negotiating terms', 'Filing a lawsuit'], ans: 1 },
    { q: 'Which remedy awards money to the injured party?', opts: ['Specific performance', 'Injunction', 'Damages', 'Rescission'], ans: 2 },
    { q: 'What does "caveat emptor" mean?', opts: ['Let the buyer beware', 'Seller takes all risk', 'Judge decides', 'No contract exists'], ans: 0 },
    { q: 'A voidable contract can be:', opts: ['Never enforced', 'Enforced or voided by one party', 'Only enforced by courts', 'Automatically void'], ans: 1 },
    { q: 'What is promissory estoppel?', opts: ['A type of contract', 'Enforcement of a promise relied upon', 'A defense to breach', 'A statute of limitations'], ans: 1 },
  ],
  NUR: [
    { q: 'What is the normal adult resting heart rate?', opts: ['40-60 bpm', '60-100 bpm', '100-120 bpm', '120-140 bpm'], ans: 1 },
    { q: 'Which vital sign should be assessed first in an emergency?', opts: ['Temperature', 'Blood pressure', 'Airway', 'Pulse oximetry'], ans: 2 },
    { q: 'What does the acronym ADPIE stand for in nursing process?', opts: ['Assessment, Diagnosis, Planning, Implementation, Evaluation', 'Admission, Discharge, Plan, Intervene, Exit', 'Analyze, Document, Plan, Implement, Examine', 'Assess, Determine, Prescribe, Inject, Evaluate'], ans: 0 },
    { q: 'Normal blood oxygen saturation (SpO2) is:', opts: ['85-90%', '90-94%', '95-100%', '100% only'], ans: 2 },
    { q: 'Which position is best for a patient in respiratory distress?', opts: ['Supine', 'Prone', 'High Fowler\'s', 'Trendelenburg'], ans: 2 },
    { q: 'What is the primary purpose of hand hygiene?', opts: ['Patient comfort', 'Infection prevention', 'Legal compliance', 'Time management'], ans: 1 },
    { q: 'Normal adult blood pressure is approximately:', opts: ['100/60 mmHg', '120/80 mmHg', '140/90 mmHg', '160/100 mmHg'], ans: 1 },
    { q: 'A nurse notices a medication error. The first action should be:', opts: ['Notify the physician', 'Document the error', 'Assess the patient', 'Call the supervisor'], ans: 2 },
  ],
  PHARM: [
    { q: 'What is the mechanism of action of aspirin?', opts: ['COX inhibition', 'ACE inhibition', 'Beta blockade', 'Calcium channel blocking'], ans: 0 },
    { q: 'Which drug class is used for hypertension?', opts: ['Antibiotics', 'ACE inhibitors', 'Antihistamines', 'Antifungals'], ans: 1 },
    { q: 'What is a common side effect of opioid analgesics?', opts: ['Hypertension', 'Constipation', 'Diarrhea', 'Increased appetite'], ans: 1 },
    { q: 'Warfarin\'s effect is monitored by:', opts: ['CBC', 'INR/PT', 'BUN', 'HbA1c'], ans: 1 },
    { q: 'Which route provides the fastest drug absorption?', opts: ['Oral', 'Sublingual', 'Intravenous', 'Transdermal'], ans: 2 },
    { q: 'Penicillin belongs to which drug class?', opts: ['Aminoglycosides', 'Beta-lactams', 'Fluoroquinolones', 'Macrolides'], ans: 1 },
    { q: 'What is the antidote for acetaminophen overdose?', opts: ['Naloxone', 'N-acetylcysteine', 'Flumazenil', 'Atropine'], ans: 1 },
    { q: 'Half-life of a drug refers to:', opts: ['Time to peak effect', 'Time for 50% elimination', 'Duration of action', 'Onset of action'], ans: 1 },
  ],
  BIO: [
    { q: 'What is the powerhouse of the cell?', opts: ['Nucleus', 'Ribosome', 'Mitochondria', 'Golgi apparatus'], ans: 2 },
    { q: 'DNA replication is described as:', opts: ['Conservative', 'Semi-conservative', 'Dispersive', 'Random'], ans: 1 },
    { q: 'Which organelle is responsible for protein synthesis?', opts: ['Lysosome', 'Ribosome', 'Vacuole', 'Centriole'], ans: 1 },
    { q: 'The process of cell division in somatic cells is called:', opts: ['Meiosis', 'Mitosis', 'Binary fission', 'Budding'], ans: 1 },
    { q: 'ATP stands for:', opts: ['Adenosine triphosphate', 'Adenine triphosphate', 'Amino triphosphate', 'Acidic triphosphate'], ans: 0 },
    { q: 'Which base pairs with adenine in DNA?', opts: ['Cytosine', 'Guanine', 'Thymine', 'Uracil'], ans: 2 },
    { q: 'Photosynthesis occurs in which organelle?', opts: ['Mitochondria', 'Chloroplast', 'Nucleus', 'ER'], ans: 1 },
    { q: 'What is the function of mRNA?', opts: ['Store genetic info', 'Carry amino acids', 'Carry genetic code to ribosomes', 'Regulate gene expression'], ans: 2 },
  ],
  CHEM: [
    { q: 'What is the molecular formula of water?', opts: ['H2O', 'CO2', 'NaCl', 'CH4'], ans: 0 },
    { q: 'Which bond involves sharing of electrons?', opts: ['Ionic', 'Covalent', 'Metallic', 'Hydrogen'], ans: 1 },
    { q: 'What is the pH of a neutral solution?', opts: ['0', '7', '14', '1'], ans: 1 },
    { q: 'An organic compound always contains:', opts: ['Oxygen', 'Nitrogen', 'Carbon', 'Sulfur'], ans: 2 },
    { q: 'What is Avogadro\'s number?', opts: ['6.022 x 10^23', '3.14 x 10^8', '1.602 x 10^-19', '9.81'], ans: 0 },
    { q: 'Which functional group defines an alcohol?', opts: ['-COOH', '-OH', '-NH2', '-CHO'], ans: 1 },
    { q: 'SN2 reactions are:', opts: ['First order', 'Second order', 'Zero order', 'Third order'], ans: 1 },
    { q: 'Benzene has how many carbon atoms?', opts: ['4', '5', '6', '8'], ans: 2 },
  ],
  GENERAL: [
    { q: 'Which planet is closest to the Sun?', opts: ['Venus', 'Mercury', 'Mars', 'Earth'], ans: 1 },
    { q: 'What is the speed of light approximately?', opts: ['3 x 10^8 m/s', '3 x 10^6 m/s', '3 x 10^10 m/s', '3 x 10^4 m/s'], ans: 0 },
    { q: 'Who developed the theory of relativity?', opts: ['Newton', 'Einstein', 'Bohr', 'Hawking'], ans: 1 },
    { q: 'What does CPU stand for?', opts: ['Central Processing Unit', 'Central Program Utility', 'Computer Personal Unit', 'Core Processing Unit'], ans: 0 },
    { q: 'Which data structure uses LIFO?', opts: ['Queue', 'Stack', 'Array', 'Tree'], ans: 1 },
    { q: 'The derivative of x^2 is:', opts: ['x', '2x', 'x^2', '2'], ans: 1 },
    { q: 'What is the integral of 1/x?', opts: ['x', 'ln|x| + C', '1/x^2', 'e^x'], ans: 1 },
    { q: 'In economics, GDP stands for:', opts: ['Gross Domestic Product', 'General Domestic Price', 'Gross Daily Production', 'General Development Plan'], ans: 0 },
  ],
  // NAPLEX Question Bank - Comprehensive pharmacy questions
  NAPLEX: [
    // Cardiology Questions
    { q: 'Which of the following is the first-line treatment for hypertension in a patient with diabetes?', opts: ['Amlodipine', 'Lisinopril', 'Metoprolol', 'Hydrochlorothiazide'], ans: 1, type: 'single', category: 'Cardiology' },
    { q: 'A patient on warfarin with an INR of 5.5 and no bleeding should have:', opts: ['Vitamin K 10mg PO', 'Hold warfarin', 'Fresh frozen plasma', 'Continue current dose'], ans: 1, type: 'single', category: 'Cardiology' },
    { q: 'Select ALL that apply: Which medications require INR monitoring?', opts: ['Warfarin', 'Apixaban', 'Rivaroxaban', 'Dabigatran'], ans: [0], type: 'multi', category: 'Cardiology' },
    { q: 'Calculate the daily dose of metoprolol if a patient takes 50mg twice daily.', answer: 100, unit: 'mg', type: 'calc', category: 'Cardiology' },
    { q: 'Which statin is least likely to cause drug interactions via CYP3A4?', opts: ['Atorvastatin', 'Simvastatin', 'Pravastatin', 'Lovastatin'], ans: 2, type: 'single', category: 'Cardiology' },
    // Infectious Disease
    { q: 'Select ALL that apply: Which antibiotics cover Pseudomonas aeruginosa?', opts: ['Piperacillin-tazobactam', 'Cefepime', 'Ceftriaxone', 'Meropenem', 'Aztreonam'], ans: [0, 1, 3, 4], type: 'multi', category: 'Infectious Disease' },
    { q: 'A patient needs vancomycin 15mg/kg for a 70kg patient. Calculate the dose.', answer: 1050, unit: 'mg', type: 'calc', category: 'Infectious Disease' },
    { q: 'First-line treatment for community-acquired pneumonia in an outpatient is:', opts: ['Azithromycin', 'Vancomycin', 'Piperacillin-tazobactam', 'Meropenem'], ans: 0, type: 'single', category: 'Infectious Disease' },
    { q: 'Which antifungal inhibits ergosterol synthesis?', opts: ['Amphotericin B', 'Fluconazole', 'Caspofungin', 'Terbinafine'], ans: 1, type: 'single', category: 'Infectious Disease' },
    { q: 'Select ALL that apply: Which are live vaccines?', opts: ['MMR', 'Varicella', 'Influenza (inactivated)', 'Shingles', 'Tdap'], ans: [0, 1, 3], type: 'multi', category: 'Infectious Disease' },
    // Diabetes
    { q: 'Metformin is contraindicated in patients with:', opts: ['eGFR < 30 mL/min', 'Hypertension', 'Hyperlipidemia', 'Asthma'], ans: 0, type: 'single', category: 'Endocrinology' },
    { q: 'Calculate the carb ratio if a patient takes 1 unit of insulin for every 15g carbohydrates.', answer: 15, unit: 'g per unit', type: 'calc', category: 'Endocrinology' },
    { q: 'Select ALL that apply: Which can cause hypoglycemia?', opts: ['Metformin', 'Glipizide', 'Insulin glargine', 'Sitagliptin', 'Glyburide'], ans: [1, 2, 4], type: 'multi', category: 'Endocrinology' },
    { q: 'Target HbA1c for most non-pregnant adults with diabetes is:', opts: ['< 6.0%', '< 7.0%', '< 8.0%', '< 9.0%'], ans: 1, type: 'single', category: 'Endocrinology' },
    // Pharmacokinetics/Calculations
    { q: 'Calculate the volume of distribution if a 500mg dose results in a concentration of 10mg/L.', answer: 50, unit: 'L', type: 'calc', category: 'Pharmacokinetics' },
    { q: 'How many mL of a 25mg/mL solution are needed for a 75mg dose?', answer: 3, unit: 'mL', type: 'calc', category: 'Pharmacokinetics' },
    { q: 'Select ALL that apply: Which affect drug metabolism?', opts: ['Age', 'Liver function', 'Genetics', 'Renal function', 'Drug interactions'], ans: [0, 1, 2, 4], type: 'multi', category: 'Pharmacokinetics' },
    { q: 'A medication has a half-life of 6 hours. Approximately how long to reach steady state?', opts: ['6 hours', '12 hours', '24 hours', '30 hours'], ans: 3, type: 'single', category: 'Pharmacokinetics' },
    // GI/Nutrition
    { q: 'PPIs should be taken:', opts: ['With food', '30 minutes before a meal', 'At bedtime', 'With an antacid'], ans: 1, type: 'single', category: 'Gastroenterology' },
    { q: 'Select ALL that apply: Which are 5-HT3 receptor antagonists?', opts: ['Ondansetron', 'Metoclopramide', 'Granisetron', 'Promethazine'], ans: [0, 2], type: 'multi', category: 'Gastroenterology' },
    { q: 'Calculate the daily protein needs for a 70kg patient requiring 1.2g/kg/day.', answer: 84, unit: 'g', type: 'calc', category: 'Gastroenterology' },
    // Psych/CNS
    { q: 'Select ALL that apply: Which are SSRIs?', opts: ['Fluoxetine', 'Venlafaxine', 'Sertraline', 'Paroxetine', 'Duloxetine'], ans: [0, 2, 3], type: 'multi', category: 'Psychiatry' },
    { q: 'Lithium toxicity is increased by:', opts: ['Dehydration', 'High sodium intake', 'Caffeine', 'NSAIDs'], ans: 0, type: 'single', category: 'Psychiatry' },
    { q: 'First-line for generalized anxiety disorder is:', opts: ['Lorazepam', 'Sertraline', 'Hydroxyzine', 'Propranolol'], ans: 1, type: 'single', category: 'Psychiatry' },
    // Oncology
    { q: 'Select ALL that apply: Which are alkylating agents?', opts: ['Cyclophosphamide', 'Methotrexate', 'Cisplatin', 'Vincristine', 'Ifosfamide'], ans: [0, 2, 4], type: 'multi', category: 'Oncology' },
    { q: 'Filgrastim (G-CSF) is used to prevent:', opts: ['Nausea', 'Neutropenia', 'Anemia', 'Thrombocytopenia'], ans: 1, type: 'single', category: 'Oncology' },
    // Pain Management
    { q: 'Select ALL that apply: Which are Schedule II controlled substances?', opts: ['Tramadol', 'Oxycodone', 'Hydrocodone', 'Codeine', 'Morphine'], ans: [1, 4], type: 'multi', category: 'Pain Management' },
    { q: 'Calculate the morphine equivalent daily dose (MEDD) for 30mg oxycodone/day.', answer: 45, unit: 'mg MED', tolerance: 2, type: 'calc', category: 'Pain Management' },
    // Pediatrics
    { q: 'Using Young\'s Rule, calculate the dose for a 6-year-old if adult dose is 500mg.', answer: 150, unit: 'mg', tolerance: 10, type: 'calc', category: 'Pediatrics' },
    { q: 'Select ALL that apply: Contraindications for NSAIDs in children?', opts: ['Age < 6 months', 'Chickenpox', 'Dehydration', 'Asthma'], ans: [0, 1], type: 'multi', category: 'Pediatrics' },
    // Pregnancy/Lactation
    { q: 'Select ALL that apply: Category X drugs (contraindicated in pregnancy):', opts: ['Warfarin', 'Methotrexate', 'Lisinopril', 'Metformin', 'Isotretinoin'], ans: [0, 1, 2, 4], type: 'multi', category: 'Women\'s Health' },
    { q: 'Safest antihypertensive in pregnancy is:', opts: ['Lisinopril', 'Labetalol', 'Losartan', 'Amlodipine'], ans: 1, type: 'single', category: 'Women\'s Health' },
  ],
}

function getSubjectFromCourse(courseCode) {
  const prefix = courseCode.replace(/[^A-Z]/g, '')
  if (questionBanks[prefix]) return prefix
  return 'GENERAL'
}

// NAPLEX Case-Based Scenarios
const naplexCases = [
  {
    id: 'case1',
    patient: {
      name: 'J.M.',
      age: 68,
      gender: 'Male',
      weight: '82 kg',
      height: '175 cm',
      allergies: ['Sulfa drugs - rash'],
    },
    chiefComplaint: 'Shortness of breath, bilateral leg swelling',
    history: 'Hypertension (15 years), Type 2 diabetes (10 years), Heart failure with reduced EF (35%) diagnosed 2 years ago',
    medications: [
      'Lisinopril 20mg daily',
      'Metformin 1000mg BID',
      'Furosemide 40mg daily',
      'Carvedilol 12.5mg BID',
      'Atorvastatin 40mg nightly',
    ],
    labs: {
      'Na': '138 mEq/L',
      'K': '4.8 mEq/L',
      'Cl': '102 mEq/L',
      'CO2': '24 mEq/L',
      'BUN': '28 mg/dL',
      'SCr': '1.4 mg/dL',
      'eGFR': '52 mL/min',
      'HbA1c': '7.8%',
      'INR': 'N/A',
    },
    vitals: {
      'BP': '156/94 mmHg',
      'HR': '88 bpm',
      'RR': '22/min',
      'Temp': '98.4°F',
      'SpO2': '92% on room air',
    },
  },
  {
    id: 'case2',
    patient: {
      name: 'A.R.',
      age: 45,
      gender: 'Female',
      weight: '68 kg',
      height: '162 cm',
      allergies: ['Penicillin - anaphylaxis'],
    },
    chiefComplaint: 'Fever, productive cough for 5 days',
    history: 'Asthma (well-controlled), No other chronic conditions',
    medications: [
      'Albuterol inhaler PRN',
      'Fluticasone/salmeterol 250/50 BID',
    ],
    labs: {
      'WBC': '14.2 x10^9/L',
      'Neutrophils': '78%',
      'Bands': '8%',
      'Lymphocytes': '10%',
      'Na': '140 mEq/L',
      'K': '3.6 mEq/L',
      'SCr': '0.9 mg/dL',
      'Glucose': '98 mg/dL',
    },
    vitals: {
      'BP': '128/76 mmHg',
      'HR': '102 bpm',
      'RR': '24/min',
      'Temp': '101.8°F',
      'SpO2': '94% on room air',
    },
    imaging: 'Chest X-ray: Right lower lobe consolidation',
  },
  {
    id: 'case3',
    patient: {
      name: 'K.T.',
      age: 72,
      gender: 'Female',
      weight: '58 kg',
      height: '160 cm',
      allergies: ['None known'],
    },
    chiefComplaint: 'New-onset atrial fibrillation',
    history: 'Hypertension, Osteoarthritis, History of GI bleed (2 years ago)',
    medications: [
      'Amlodipine 5mg daily',
      'Ibuprofen 400mg PRN',
      'Omeprazole 20mg daily',
    ],
    labs: {
      'Na': '142 mEq/L',
      'K': '4.2 mEq/L',
      'SCr': '1.1 mg/dL',
      'eGFR': '58 mL/min',
      'Hb': '11.8 g/dL',
      'INR': '1.0',
    },
    vitals: {
      'BP': '142/88 mmHg',
      'HR': '112 bpm (irregularly irregular)',
      'RR': '16/min',
      'Temp': '98.6°F',
      'SpO2': '97% on room air',
    },
    chads2vasc: 4,
    hasbled: 3,
  },
  {
    id: 'case4',
    patient: {
      name: 'M.S.',
      age: 34,
      gender: 'Male',
      weight: '75 kg',
      height: '178 cm',
      allergies: ['Codeine - nausea/vomiting'],
    },
    chiefComplaint: 'Post-operative pain following ACL repair',
    history: 'Torn ACL (sports injury), No other significant history',
    medications: [
      'Acetaminophen 500mg PRN',
    ],
    labs: {
      'Na': '140 mEq/L',
      'K': '4.0 mEq/L',
      'SCr': '1.0 mg/dL',
      'LFTs': 'Within normal limits',
    },
    vitals: {
      'BP': '132/78 mmHg',
      'HR': '78 bpm',
      'RR': '14/min',
      'Temp': '99.1°F',
      'SpO2': '98% on room air',
    },
    pain: '7/10',
  },
  {
    id: 'case5',
    patient: {
      name: 'P.D.',
      age: 28,
      gender: 'Female',
      weight: '62 kg',
      height: '165 cm',
      allergies: ['Sulfa drugs'],
    },
    chiefComplaint: 'Positive pregnancy test, needs medication review',
    history: 'Epilepsy (diagnosed age 16), currently well-controlled',
    medications: [
      'Valproic acid 500mg BID',
      'Prenatal vitamin daily',
    ],
    labs: {
      'Na': '141 mEq/L',
      'K': '4.1 mEq/L',
      'SCr': '0.8 mg/dL',
      'LFTs': 'Mildly elevated AST/ALT',
      'Valproic acid level': '68 mcg/mL (therapeutic: 50-100)',
    },
    vitals: {
      'BP': '118/72 mmHg',
      'HR': '82 bpm',
      'RR': '14/min',
      'Temp': '98.4°F',
    },
    gestationalAge: '8 weeks',
  },
]

// Case-based questions that reference the cases
const caseBasedQuestions = [
  // Case 1 - Heart Failure/Diabetes
  {
    caseId: 'case1',
    q: 'Based on J.M.\'s presentation, which medication adjustment is MOST appropriate at this time?',
    opts: [
      'Increase furosemide to 80mg daily',
      'Discontinue metformin due to elevated SCr',
      'Add spironolactone 25mg daily',
      'Switch lisinopril to losartan',
    ],
    ans: 0,
    type: 'single',
    rationale: 'J.M. shows signs of volume overload (SOB, leg swelling) with adequate kidney function. Increasing diuretic is first-line.',
  },
  {
    caseId: 'case1',
    q: 'Select ALL that apply: Which of J.M.\'s current medications require renal dose adjustment?',
    opts: ['Lisinopril', 'Metformin', 'Furosemide', 'Carvedilol', 'Atorvastatin'],
    ans: [0, 1, 2],
    type: 'multi',
  },
  {
    caseId: 'case1',
    q: 'Calculate J.M.\'s creatinine clearance using Cockcroft-Gault equation (round to nearest integer).',
    answer: 52,
    unit: 'mL/min',
    type: 'calc',
  },
  // Case 2 - Pneumonia
  {
    caseId: 'case2',
    q: 'What is the most appropriate empiric antibiotic regimen for A.R.?',
    opts: [
      'Azithromycin 500mg day 1, then 250mg daily x 4 days',
      'Amoxicillin-clavulanate 875/125mg BID x 7 days',
      'Levofloxacin 750mg daily x 5 days',
      'Vancomycin 1g IV q12h',
    ],
    ans: 2,
    type: 'single',
    rationale: 'A.R. has community-acquired pneumonia with comorbid asthma. Levofloxacin covers atypical organisms. Penicillin allergy precludes beta-lactams.',
  },
  {
    caseId: 'case2',
    q: 'Select ALL that apply: Which parameters should be monitored during A.R.\'s antibiotic therapy?',
    opts: ['Fever curve', 'Cough improvement', 'WBC count', 'QTc interval', 'Blood glucose'],
    ans: [0, 1, 2, 3],
    type: 'multi',
  },
  // Case 3 - A.Fib
  {
    caseId: 'case3',
    q: 'Based on K.T.\'s CHA2DS2-VASc score, what is the recommendation for stroke prophylaxis?',
    opts: [
      'No anticoagulation needed',
      'Aspirin 81mg daily',
      'Anticoagulation with warfarin or DOAC',
      'Antiplatelet therapy with clopidogrel',
    ],
    ans: 2,
    type: 'single',
  },
  {
    caseId: 'case3',
    q: 'Which anticoagulant would be LEAST appropriate for K.T. given her history?',
    opts: ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Warfarin'],
    ans: 3,
    type: 'single',
    rationale: 'Warfarin requires more monitoring and has more drug/food interactions. With history of GI bleed, DOACs are preferred.',
  },
  // Case 4 - Pain
  {
    caseId: 'case4',
    q: 'Which analgesic regimen is MOST appropriate for M.S.?',
    opts: [
      'Oxycodone 5mg q4h PRN',
      'Tramadol 50mg q6h PRN',
      'Ibuprofen 600mg q6h scheduled',
      'Acetaminophen 1000mg q6h + Oxycodone 5mg q4h PRN',
    ],
    ans: 3,
    type: 'single',
  },
  {
    caseId: 'case4',
    q: 'Calculate the maximum daily dose of acetaminophen for M.S.',
    answer: 4000,
    unit: 'mg',
    type: 'calc',
  },
  // Case 5 - Pregnancy
  {
    caseId: 'case5',
    q: 'What is the PRIMARY concern with P.D.\'s current valproic acid therapy?',
    opts: [
      'Risk of neural tube defects in fetus',
      'Maternal hepatotoxicity',
      'Decreased seizure control',
      'Drug interaction with prenatal vitamin',
    ],
    ans: 0,
    type: 'single',
  },
  {
    caseId: 'case5',
    q: 'Select ALL that apply: Which are appropriate alternatives for P.D.?',
    opts: ['Continue valproic acid at current dose', 'Switch to lamotrigine', 'Switch to levetiracetam', 'Add folic acid 4mg daily', 'Discontinue all antiepileptics'],
    ans: [1, 2, 3],
    type: 'multi',
  },
]

function generateQuestions(exam, userSeed = 0) {
  // Check if this is a NAPLEX exam
  const isNaplex = exam.examType === 'NAPLEX' || exam.courseCode?.includes('NAPLEX')
  
  if (isNaplex) {
    return generateNaplexQuestions(exam, userSeed)
  }
  
  const subject = getSubjectFromCourse(exam.courseCode)
  const bank = questionBanks[subject]
  const count = Math.min(exam.questionsCount || 10, bank.length)
  const seed = userSeed + (exam.id || 0) * 997
  const shuffled = shuffleWithSeed(bank, seed)
  return shuffled.slice(0, count).map((item, idx) => {
    const optSeed = seed + idx * 31
    // Only shuffle options for single/multi choice questions
    let options = item.opts
    let correctAnswer = item.ans
    
    if (item.type !== 'calc' && item.opts) {
      const shuffledOpts = shuffleWithSeed(
        item.opts.map((o, i) => ({ text: o, origIdx: i })),
        optSeed
      )
      options = shuffledOpts.map((o) => o.text)
      correctAnswer = shuffledOpts.findIndex((o) => o.origIdx === item.ans)
    }
    
    return {
      id: idx + 1,
      question: item.q,
      options: options,
      correctAnswer: correctAnswer,
      type: item.type || 'single',
      category: item.category,
      unit: item.unit,
      tolerance: item.tolerance,
      caseId: item.caseId,
    }
  })
}

function generateNaplexQuestions(exam, userSeed = 0) {
  const bank = questionBanks.NAPLEX || []
  const seed = userSeed + (exam.id || 0) * 997
  
  // Shuffle the NAPLEX bank
  const shuffledBank = shuffleWithSeed([...bank], seed)
  
  // Get case-based questions
  const shuffledCases = shuffleWithSeed([...naplexCases], seed + 1)
  const selectedCases = shuffledCases.slice(0, 3) // 3 cases per exam
  
  // Get questions for selected cases
  const caseQuestions = []
  selectedCases.forEach((caseItem) => {
    const relatedQuestions = caseBasedQuestions.filter(q => q.caseId === caseItem.id)
    const shuffledRelated = shuffleWithSeed([...relatedQuestions], seed + caseItem.id.charCodeAt(0))
    caseQuestions.push({
      case: caseItem,
      questions: shuffledRelated.slice(0, 3).map((q, idx) => ({
        ...q,
        isCaseBased: true,
        caseData: caseItem,
      })),
    })
  })
  
  // Get standalone questions
  const standaloneCount = Math.min(10, shuffledBank.length)
  const standaloneQuestions = shuffledBank.slice(0, standaloneCount).map((q) => ({
    ...q,
    isCaseBased: false,
  }))
  
  // Combine and shuffle case questions with standalone
  const allQuestions = []
  caseQuestions.forEach((cq) => {
    cq.questions.forEach((q) => allQuestions.push(q))
  })
  standaloneQuestions.forEach((q) => allQuestions.push(q))
  
  // Final shuffle
  const finalShuffled = shuffleWithSeed(allQuestions, seed + 999)
  
  return finalShuffled.slice(0, exam.questionsCount || 20).map((item, idx) => {
    const optSeed = seed + idx * 31
    let options = item.opts
    let correctAnswer = item.ans
    
    // For multi-select and single-select, shuffle options
    if (item.opts && item.type !== 'calc') {
      const shuffledOpts = shuffleWithSeed(
        item.opts.map((o, i) => ({ text: o, origIdx: i })),
        optSeed
      )
      options = shuffledOpts.map((o) => o.text)
      
      if (item.type === 'multi') {
        // For multi-select, map original indices to new positions
        correctAnswer = item.ans.map((origIdx) => 
          shuffledOpts.findIndex((o) => o.origIdx === origIdx)
        )
      } else {
        correctAnswer = shuffledOpts.findIndex((o) => o.origIdx === item.ans)
      }
    }
    
    return {
      id: idx + 1,
      question: item.q,
      options: options,
      correctAnswer: correctAnswer,
      type: item.type || 'single',
      category: item.category,
      unit: item.unit,
      tolerance: item.tolerance || 0,
      isCaseBased: item.isCaseBased,
      caseData: item.caseData,
      rationale: item.rationale,
    }
  })
}

// Helper to generate varied sample exams for a school
const makeExams = (schoolName, idx = 0) => {
  const offset = (n) => n + idx * 5
  return [
    {
      id: `${schoolName}-ex1`,
      title: `${schoolName} Secure Midterm`,
      courseCode: `BIO ${200 + idx}`,
      examType: 'Examplify',
      duration: offset(90),
      window: 'Apr 10, 2026 09:00-10:30',
    },
    {
      id: `${schoolName}-ex2`,
      title: `${schoolName} Proctored Final`,
      courseCode: `NURS ${320 + idx}`,
      examType: 'Respondus LockDown/Monitor',
      duration: offset(120),
      window: 'Apr 20, 2026 13:00-15:00',
    },
    {
      id: `${schoolName}-ex3`,
      title: `${schoolName} Remote ProctorU Exam`,
      courseCode: `PSY ${110 + idx}`,
      examType: 'ProctorU',
      duration: offset(75),
      window: 'May 2, 2026 11:00-12:15',
    },
    {
      id: `${schoolName}-ex4`,
      title: `${schoolName} Pearson VUE Certification Prep`,
      courseCode: `CERT ${401 + idx}`,
      examType: 'Pearson VUE',
      duration: offset(150),
      window: 'Jun 12, 2026 14:00-16:30',
    },
    {
      id: `${schoolName}-ex5`,
      title: `${schoolName} MCAT Practice`,
      courseCode: 'MCAT',
      examType: 'MCAT',
      duration: 450,
      window: 'Any scheduled day',
    },
    {
      id: `${schoolName}-ex6`,
      title: `${schoolName} NAPLEX Practice Exam`,
      courseCode: 'NAPLEX',
      examType: 'NAPLEX',
      duration: 360, // 6 hours
      window: 'Practice Mode - Anytime',
    },
  ]
}

const seedCountry = (code, name, realNames = []) => {
  const schools = []
  const target = 12
  const padded = [...realNames]
  for (let i = realNames.length; i < target; i++) {
    padded.push(`${name} Sample University ${i + 1}`)
  }
  padded.forEach((n, idx) => {
    schools.push({
      id: `${code}-${idx}`,
      name: n,
      region: name,
      exams: makeExams(n, idx),
    })
  })
  return { code, name, schools }
}

const countries = [
  seedCountry('us', 'USA', [
    'University of Arizona College of Nursing',
    'NYU Rory Meyers College of Nursing',
    'Indiana University School of Medicine',
    'University of South Carolina College of Nursing',
    'University of Louisville School of Medicine',
    'Baylor University Louise Herrington School of Nursing',
    'UTHealth Cizik School of Nursing',
    'University at Buffalo School of Nursing',
    'University of Toledo College of Nursing',
    'Harvard University',
    'Stanford University',
    'MIT',
    'Duke University School of Nursing',
    'Johns Hopkins School of Nursing',
  ]),
  seedCountry('uk', 'United Kingdom', [
    'University of Oxford',
    'University of Cambridge',
    'Imperial College London',
    'UCL',
    'King’s College London',
    'University of Edinburgh',
    'University of Manchester',
    'University of Glasgow',
  ]),
  seedCountry('ca', 'Canada', [
    'University of Toronto',
    'UBC',
    'McGill University',
    'University of Waterloo',
    'University of Alberta',
    'University of Saskatchewan College of Nursing',
  ]),
  seedCountry('de', 'Germany', [
    'Technical University of Munich',
    'LMU Munich',
    'Heidelberg University',
    'RWTH Aachen',
    'Karlsruhe Institute of Technology',
    'Humboldt University of Berlin',
  ]),
  seedCountry('sg', 'Singapore', ['National University of Singapore', 'Nanyang Technological University']),
  seedCountry('au', 'Australia', ['University of Melbourne', 'University of Sydney', 'ANU']),
]

// ---------- VPN Page Component ----------
function VPNPage({ onNavigate = () => { }, onBack = () => { } }) {
  // Auth state (prefilled)
  const [username, setUsername] = useState('hacker01')
  const [password, setPassword] = useState('Y0unGs123')
  const [showPassword, setShowPassword] = useState(false)
  const [authTouched, setAuthTouched] = useState({ username: false, password: false })
  const [authSubmitted, setAuthSubmitted] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(true)

  // VPN state
  const [selectedServer, setSelectedServer] = useState(vpnServersFlat[0])
  const [expandedRegion, setExpandedRegion] = useState(vpnRegions[0].code)
  const [selectedProtocol, setSelectedProtocol] = useState(protocols[0])
  const [connectionStatus, setConnectionStatus] = useState('disconnected') // disconnected, connecting, connected, error
  const [autoConnect, setAutoConnect] = useState(false)
  const [killSwitch, setKillSwitch] = useState(true)
  const [splitTunneling, setSplitTunneling] = useState(false)
  const [dnsLeakProtection, setDnsLeakProtection] = useState(true)
  const [toast, setToast] = useState({ message: '', type: 'success', visible: false })
  const [showLogs, setShowLogs] = useState(false)
  const [connectionLogs, setConnectionLogs] = useState([])

  const connectTimerRef = useRef(null)

  // Validation
  const authErrors = useMemo(() => {
    const errors = {}
    if (!username.trim()) errors.username = 'Username is required'
    if (!password) errors.password = 'Password is required'
    if (username && username !== 'hacker01') errors.username = 'Use hacker01'
    if (password && password !== 'Y0unGs123') errors.password = 'Use Y0unGs123'
    return errors
  }, [username, password])

  const [redirecting, setRedirecting] = useState(false)
  const [redirectProgress, setRedirectProgress] = useState(0)

  const shouldShowAuthError = (field) => (authTouched[field] || authSubmitted) && authErrors[field]

  // Show toast
  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, visible: true })
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 3500)
  }, [])

  // Add log entry
  const addLog = useCallback((message) => {
    const timestamp = new Date().toLocaleTimeString()
    setConnectionLogs((prev) => [...prev.slice(-49), { timestamp, message }])
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (connectTimerRef.current) clearTimeout(connectTimerRef.current)
    }
  }, [])

  // Handle redirect progress
  useEffect(() => {
    if (!redirecting) return
    const start = Date.now()
    const interval = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, Math.round((elapsed / PROCEED_DELAY_MS) * 100))
      setRedirectProgress(pct)
      if (elapsed >= PROCEED_DELAY_MS) {
        clearInterval(interval)
        onNavigate('/institutions')
      }
    }, 300)
    return () => clearInterval(interval)
  }, [redirecting, onNavigate])

  // Handle auth submit
  const handleAuthSubmit = (e) => {
    e.preventDefault()
    setAuthSubmitted(true)
    if (Object.keys(authErrors).length) return
    setAuthLoading(true)
    setTimeout(() => {
      setAuthLoading(false)
      setIsAuthenticated(true)
      showToast('Signed in successfully', 'success')
      addLog('User authenticated successfully')
    }, 800)
  }

  // Handle VPN connect/disconnect
  const handleConnect = () => {
    if (connectionStatus === 'connected') {
      // Disconnect
      setConnectionStatus('disconnected')
      showToast('Disconnected from VPN', 'info')
      addLog(`Disconnected from ${selectedServer.city}, ${selectedServer.country}`)
      return
    }

    if (connectionStatus === 'connecting') {
      // Cancel connection
      if (connectTimerRef.current) clearTimeout(connectTimerRef.current)
      setConnectionStatus('disconnected')
      addLog('Connection cancelled by user')
      return
    }

    // Start connecting
    setConnectionStatus('connecting')
    addLog(`Initiating connection to ${selectedServer.city}, ${selectedServer.country}...`)
    addLog(`Protocol: ${selectedProtocol.name}`)

    connectTimerRef.current = setTimeout(() => {
      // 90% success rate simulation
      if (Math.random() > 0.1) {
        setConnectionStatus('connected')
        showToast(`Connected to ${selectedServer.city}, ${selectedServer.country} (${selectedServer.latency}ms)`, 'success')
        addLog(`Successfully connected to ${selectedServer.city}, ${selectedServer.country}`)
        addLog(`Latency: ${selectedServer.latency}ms`)
        addLog('Secure tunnel established')
        // start redirect sequence instead of immediate nav
        setRedirecting(true)
        setRedirectProgress(0)
      } else {
        setConnectionStatus('error')
        showToast('Connection failed—retry?', 'error')
        addLog('Connection failed: Server timeout')
        setTimeout(() => setConnectionStatus('disconnected'), 2000)
      }
    }, 2000)
  }

  // Handle Enter key in VPN panel
  const handleVPNKeyDown = (e) => {
    if (e.key === 'Enter' && connectionStatus !== 'connecting') {
      handleConnect()
    }
  }

  // Status chip color/text
  const getStatusInfo = () => {
    switch (connectionStatus) {
      case 'connected':
        return { text: `Connected to ${selectedServer.country} (${selectedServer.latency}ms)`, className: 'connected' }
      case 'connecting':
        return { text: 'Connecting…', className: 'connecting' }
      case 'error':
        return { text: 'Connection failed—retry?', className: 'error' }
      default:
        return { text: 'Disconnected', className: 'disconnected' }
    }
  }

  const statusInfo = getStatusInfo()
  const getQuality = (lat) => {
    if (lat < 50) return { label: 'Excellent', className: 'quality-excellent' }
    if (lat < 100) return { label: 'Good', className: 'quality-good' }
    if (lat < 170) return { label: 'Fair', className: 'quality-fair' }
    return { label: 'High latency', className: 'quality-poor' }
  }

  const quality = getQuality(selectedServer.latency)
  const clientIp = '203.0.113.42'
  const exitCity = `${selectedServer.city}, ${selectedServer.country}`

  return (
    <div className="vpn-page">
      <div className="vpn-bg" aria-hidden="true" />
      <div className="vpn-overlay" aria-hidden="true" />
      <div className="vpn-world-map" aria-hidden="true" />

      <main className="vpn-container">
        <header className="vpn-header">
          <button className="back-btn" onClick={onBack}>&larr; Back</button>
          <div className="vpn-brand">
            <span className="vpn-brand-icon">🔐</span>
            <span>Secure VPN Access</span>
          </div>
          <p className="vpn-subtext">Choose a server and connect securely in seconds.</p>
        </header>

        <div className="vpn-stats">
          <div className="vpn-stat-card">
            <div className="vpn-stat-label">Current IP</div>
            <div className="vpn-stat-value">{clientIp}</div>
            <div className="vpn-stat-sub">Exit: {exitCity}</div>
          </div>
          <div className="vpn-stat-card">
            <div className="vpn-stat-label">Latency</div>
            <div className="vpn-stat-value">{selectedServer.latency} ms</div>
            <div className={`vpn-pill ${quality.className}`}>{quality.label}</div>
          </div>
          <div className="vpn-stat-card">
            <div className="vpn-stat-label">Protocol</div>
            <div className="vpn-stat-value">{selectedProtocol.name}</div>
            <div className="vpn-stat-sub">{selectedProtocol.description}</div>
          </div>
        </div>

        <div className="vpn-panels">
          {/* Auth Card */}
          <section className="vpn-card vpn-auth-card">
            <h2 className="vpn-card-title">Authentication</h2>
            <form onSubmit={handleAuthSubmit} noValidate>
              <div className="vpn-field">
                <label htmlFor="vpn-username">Username</label>
                <div className={`vpn-input-wrapper ${shouldShowAuthError('username') ? 'vpn-input-error' : ''}`}>
                  <input
                    id="vpn-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onBlur={() => setAuthTouched((p) => ({ ...p, username: true }))}
                    aria-invalid={shouldShowAuthError('username')}
                    aria-describedby={shouldShowAuthError('username') ? 'vpn-username-error' : undefined}
                    autoComplete="username"
                  />
                </div>
                {shouldShowAuthError('username') && (
                  <p className="vpn-error-text" id="vpn-username-error">{authErrors.username}</p>
                )}
              </div>

              <div className="vpn-field">
                <label htmlFor="vpn-password">Password</label>
                <div className={`vpn-input-wrapper ${shouldShowAuthError('password') ? 'vpn-input-error' : ''}`}>
                  <input
                    id="vpn-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setAuthTouched((p) => ({ ...p, password: true }))}
                    aria-invalid={shouldShowAuthError('password')}
                    aria-describedby={shouldShowAuthError('password') ? 'vpn-password-error' : undefined}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="vpn-toggle-pw"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {shouldShowAuthError('password') && (
                  <p className="vpn-error-text" id="vpn-password-error">{authErrors.password}</p>
                )}
              </div>

              <button
                type="submit"
                className="vpn-btn vpn-btn-auth"
                disabled={authLoading || isAuthenticated}
                aria-busy={authLoading}
              >
                {authLoading && <span className="vpn-spinner" aria-hidden="true" />}
                {authLoading ? 'Signing in…' : isAuthenticated ? '✓ Authenticated' : 'Sign in'}
              </button>
            </form>
          </section>

          {/* VPN Setup Panel */}
          <section className="vpn-card vpn-setup-card" onKeyDown={handleVPNKeyDown} tabIndex={-1}>
            <h2 className="vpn-card-title">VPN Setup</h2>

            {/* Server List */}
            <div className="vpn-section">
              <label className="vpn-section-label">Select Server</label>
              <div className="vpn-server-list" role="listbox" aria-label="VPN servers">
                {vpnRegions.map((region) => (
                  <div key={region.code} className="vpn-region">
                    <button
                      type="button"
                      className={`vpn-region-header ${expandedRegion === region.code ? 'open' : ''}`}
                      onClick={() => setExpandedRegion((prev) => (prev === region.code ? null : region.code))}
                    >
                      <span className="vpn-server-flag">{region.flag}</span>
                      <span className="vpn-server-name">{region.country}</span>
                      <span className="vpn-region-count">{region.cities.length}</span>
                    </button>
                    {expandedRegion === region.code && (
                      <div className="vpn-city-list">
                        {region.cities.map((server) => (
                          <button
                            key={server.id}
                            type="button"
                            role="option"
                            aria-selected={selectedServer.id === server.id}
                            className={`vpn-server-item ${selectedServer.id === server.id ? 'selected' : ''}`}
                            onClick={() =>
                              setSelectedServer({ ...server, country: region.country, flag: region.flag, code: region.code })
                            }
                          >
                            <span className="vpn-server-name">
                              {server.city} <span className="vpn-server-country">• {region.country}</span>
                            </span>
                            {server.best && <span className="vpn-server-best">Best</span>}
                            <span className="vpn-server-stats">
                              <span className="vpn-latency">{server.latency}ms</span>
                              <span className="vpn-load">{server.load}%</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Protocol Dropdown */}
            <div className="vpn-section">
              <label htmlFor="vpn-protocol" className="vpn-section-label">Protocol</label>
              <select
                id="vpn-protocol"
                className="vpn-select"
                value={selectedProtocol.id}
                onChange={(e) => setSelectedProtocol(protocols.find((p) => p.id === e.target.value))}
              >
                {protocols.map((protocol) => (
                  <option key={protocol.id} value={protocol.id}>
                    {protocol.name} — {protocol.description}
                  </option>
                ))}
              </select>
            </div>

            {/* Toggle Options */}
            <div className="vpn-section vpn-toggles">
              <div className="vpn-toggle-row">
                <label htmlFor="toggle-auto" className="vpn-toggle-label">
                  Auto-connect on launch
                </label>
                <button
                  id="toggle-auto"
                  type="button"
                  role="switch"
                  aria-checked={autoConnect}
                  className={`vpn-switch ${autoConnect ? 'on' : ''}`}
                  onClick={() => setAutoConnect((v) => !v)}
                >
                  <span className="vpn-switch-thumb" />
                </button>
              </div>

              <div className="vpn-toggle-row">
                <label htmlFor="toggle-kill" className="vpn-toggle-label">
                  Kill switch
                </label>
                <button
                  id="toggle-kill"
                  type="button"
                  role="switch"
                  aria-checked={killSwitch}
                  className={`vpn-switch ${killSwitch ? 'on' : ''}`}
                  onClick={() => setKillSwitch((v) => !v)}
                >
                  <span className="vpn-switch-thumb" />
                </button>
              </div>

              <div className="vpn-toggle-row">
                <label htmlFor="toggle-split" className="vpn-toggle-label">
                  Split tunneling
                </label>
                <button
                  id="toggle-split"
                  type="button"
                  role="switch"
                  aria-checked={splitTunneling}
                  className={`vpn-switch ${splitTunneling ? 'on' : ''}`}
                  onClick={() => setSplitTunneling((v) => !v)}
                >
                  <span className="vpn-switch-thumb" />
                </button>
              </div>

              <div className="vpn-toggle-row">
                <label htmlFor="toggle-dns" className="vpn-toggle-label">
                  DNS leak protection
                </label>
                <button
                  id="toggle-dns"
                  type="button"
                  role="switch"
                  aria-checked={dnsLeakProtection}
                  className={`vpn-switch ${dnsLeakProtection ? 'on' : ''}`}
                  onClick={() => setDnsLeakProtection((v) => !v)}
                >
                  <span className="vpn-switch-thumb" />
                </button>
              </div>
            </div>

            {/* Connection Status */}
            <div className="vpn-status-section">
              <span className={`vpn-status-chip ${statusInfo.className}`}>
                {connectionStatus === 'connecting' && <span className="vpn-spinner-sm" />}
                {connectionStatus === 'connected' && <span className="vpn-status-icon">●</span>}
                {statusInfo.text}
              </span>
            </div>

            {/* Connect Button */}
            <button
              type="button"
              className={`vpn-btn vpn-btn-connect ${connectionStatus === 'connected' ? 'disconnect' : ''}`}
              onClick={handleConnect}
              disabled={!isAuthenticated}
              aria-busy={connectionStatus === 'connecting'}
            >
              {connectionStatus === 'connecting' && <span className="vpn-spinner" aria-hidden="true" />}
              {connectionStatus === 'connecting' ? 'Connecting…' : connectionStatus === 'connected' ? 'Disconnect' : 'Connect'}
            </button>

            {/* View Logs Link */}
            <button
              type="button"
              className="vpn-logs-link"
              onClick={() => setShowLogs((v) => !v)}
              aria-expanded={showLogs}
            >
              {showLogs ? 'Hide connection logs' : 'View connection logs'}
            </button>

            {/* Connection Logs */}
            {showLogs && (
              <div className="vpn-logs" role="log" aria-live="polite">
                {connectionLogs.length === 0 ? (
                  <p className="vpn-logs-empty">No logs yet.</p>
                ) : (
                  connectionLogs.map((log, i) => (
                    <div key={i} className="vpn-log-entry">
                      <span className="vpn-log-time">[{log.timestamp}]</span>
                      <span className="vpn-log-msg">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Toast */}
      {toast.visible && (
        <div className={`vpn-toast vpn-toast-${toast.type}`} role="alert" aria-live="assertive">
          {toast.type === 'success' && <span className="vpn-toast-icon">✓</span>}
          {toast.type === 'error' && <span className="vpn-toast-icon">✕</span>}
          {toast.type === 'info' && <span className="vpn-toast-icon">ℹ</span>}
          {toast.message}
        </div>
      )}

      {/* Redirect Overlay */}
      {redirecting && (
        <div className="vpn-progress-overlay">
          <div className="vpn-progress-card">
            <div className="vpn-progress-title">Securing Connection…</div>
            <div className="vpn-progress-sub">
              Establishing encrypted tunnel to {selectedServer.city}
            </div>
            <div className="vpn-progress-bar">
              <div
                className="vpn-progress-fill"
                style={{ width: `${redirectProgress}%` }}
              />
            </div>
            <div className="vpn-progress-text">{redirectProgress}%</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Institutions & Exam selection page ----------
function InstitutionsPage({ onNavigate = () => { }, onSetExams = () => { } }) {
  const [selectedCountry, setSelectedCountry] = useState(countries[0].code)
  const [selectedSchoolId, setSelectedSchoolId] = useState(countries[0].schools[0].id)
  const [selectedExamId, setSelectedExamId] = useState(countries[0].schools[0].exams[0].id)
  const [customMode, setCustomMode] = useState(false)
  const [search, setSearch] = useState('')
  const [redirecting, setRedirecting] = useState(false)
  const [redirectProgress, setRedirectProgress] = useState(0)
  const [formValues, setFormValues] = useState({
    schoolName: countries[0].schools[0].name,
    examName: countries[0].schools[0].exams[0].title,
    examType: countries[0].schools[0].exams[0].examType,
    courseCode: countries[0].schools[0].exams[0].courseCode,
    duration: countries[0].schools[0].exams[0].duration,
    window: countries[0].schools[0].exams[0].window,
    notes: '',
  })

  const schoolsForCountry = useMemo(() => {
    const country = countries.find((c) => c.code === selectedCountry)
    if (!country) return []
    let list = country.schools
    if (formValues.examType === 'Respondus LockDown/Monitor') {
      list = list.filter((s) => s.exams.some((e) => e.examType === 'Respondus LockDown/Monitor'))
    }
    if (formValues.examType === 'Examplify') {
      list = list.filter((s) => s.exams.some((e) => e.examType === 'Examplify'))
    }
    if (search) {
      list = list.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
    }
    return list
  }, [selectedCountry, search, formValues.examType])

  const activeSchool = customMode
    ? null
    : schoolsForCountry.find((s) => s.id === selectedSchoolId) || schoolsForCountry[0] || null
  const examsForSchoolRaw = activeSchool?.exams || []
  const examsForSchool =
    formValues.examType === 'Respondus LockDown/Monitor'
      ? examsForSchoolRaw.filter((e) => e.examType === 'Respondus LockDown/Monitor')
      : formValues.examType === 'Examplify'
        ? examsForSchoolRaw.filter((e) => e.examType === 'Examplify')
        : formValues.examType === 'ProctorU'
          ? examsForSchoolRaw.filter((e) => e.examType === 'ProctorU')
          : formValues.examType === 'Pearson VUE'
            ? examsForSchoolRaw.filter((e) => e.examType === 'Pearson VUE')
            : formValues.examType === 'Kryterion'
              ? examsForSchoolRaw.filter((e) => e.examType === 'Kryterion')
              : formValues.examType === 'Moodle Quiz + Respondus'
                ? examsForSchoolRaw.filter((e) => e.examType === 'Moodle Quiz + Respondus')
                : examsForSchoolRaw
  const activeExam =
    examsForSchool.find((e) => e.id === selectedExamId) ||
    examsForSchool.find((e) => e.examType === formValues.examType) ||
    examsForSchool[0] ||
    null

  // When school changes, auto-select first exam and populate form
  useEffect(() => {
    if (customMode) return
    if (examsForSchool.length > 0) {
      const firstId = examsForSchool[0].id
      if (selectedExamId !== firstId && !examsForSchool.find((e) => e.id === selectedExamId)) {
        setSelectedExamId(firstId)
      }
    } else {
      setSelectedExamId(null)
    }
  }, [selectedSchoolId, selectedCountry, examsForSchool, customMode]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (customMode) return
    if (activeSchool && activeExam) {
      setSelectedExamId(activeExam.id)
      setFormValues({
        schoolName: activeSchool.name,
        examName: activeExam.title,
        examType: activeExam.examType,
        courseCode: activeExam.courseCode,
        duration: activeExam.duration,
        window: activeExam.window,
        notes: '',
      })
    } else if (activeSchool && examsForSchool.length) {
      const first = examsForSchool[0]
      setSelectedExamId(first.id)
      setFormValues((prev) => ({
        ...prev,
        schoolName: activeSchool.name,
        examName: first.title,
        examType: first.examType,
        courseCode: first.courseCode,
        duration: first.duration,
        window: first.window,
      }))
    }
  }, [activeSchool, activeExam, customMode, examsForSchool])

  const handleCustomToggle = () => {
    setCustomMode(true)
    setSelectedExamId(null)
    setFormValues({
      schoolName: '',
      examName: '',
      examType: examTypes[0],
      courseCode: '',
      duration: 90,
      window: '',
      notes: '',
    })
  }

  const handleFormChange = (field, value) => {
    if (field === 'examType' && value === 'MCAT') {
      setCustomMode(true)
      setSelectedSchoolId(null)
      setSelectedExamId(null)
      setFormValues({
        schoolName: 'Pearson VUE Test Center',
        examName: 'MCAT Full-Length Practice',
        examType: 'MCAT',
        courseCode: 'MCAT',
        duration: 450,
        window: 'Any scheduled day (schedule via AAMC)',
        notes: 'MCAT is delivered at Pearson VUE centers. Use your AAMC account to pick a date/time.',
      })
      return
    }
    if (field === 'examType' && value === 'NAPLEX') {
      setCustomMode(true)
      setSelectedSchoolId(null)
      setSelectedExamId(null)
      setFormValues({
        schoolName: 'NABP Testing Center',
        examName: 'NAPLEX Practice Exam',
        examType: 'NAPLEX',
        courseCode: 'NAPLEX',
        duration: 360,
        window: 'Practice Mode - Unlimited attempts',
        notes: 'NAPLEX: 225 questions, 6-hour limit. Features case-based scenarios, multi-select, and calculation questions. Passing score: 75. Calculator provided.',
      })
      return
    }
    if (field === 'examType' && value === 'Respondus LockDown/Monitor') {
      setCustomMode(false)
      // find first school with Respondus exam across all countries
      const countryWithRespondus = countries.find((c) =>
        c.schools.some((s) => s.exams.some((e) => e.examType === 'Respondus LockDown/Monitor'))
      )
      if (countryWithRespondus) {
        const school = countryWithRespondus.schools.find((s) =>
          s.exams.some((e) => e.examType === 'Respondus LockDown/Monitor')
        )
        const exam = school?.exams.find((e) => e.examType === 'Respondus LockDown/Monitor')
        if (school && exam) {
          setSelectedCountry(countryWithRespondus.code)
          setSelectedSchoolId(school.id)
          setSelectedExamId(exam.id)
          setFormValues({
            schoolName: school.name,
            examName: exam.title,
            examType: exam.examType,
            courseCode: exam.courseCode,
            duration: exam.duration,
            window: exam.window,
            notes: 'Requires Respondus LockDown Browser and webcam check. Run a practice quiz first.',
          })
          return
        }
      }
    }
    if (field === 'examType' && value === 'Examplify') {
      setCustomMode(false)
    }
    if (field === 'examType' && value === 'ProctorU') {
      setCustomMode(false)
      const countryWithProctorU = countries.find((c) =>
        c.schools.some((s) => s.exams.some((e) => e.examType === 'ProctorU'))
      )
      if (countryWithProctorU) {
        const school = countryWithProctorU.schools.find((s) =>
          s.exams.some((e) => e.examType === 'ProctorU')
        )
        const exam = school?.exams.find((e) => e.examType === 'ProctorU')
        if (school && exam) {
          setSelectedCountry(countryWithProctorU.code)
          setSelectedSchoolId(school.id)
          setSelectedExamId(exam.id)
          setFormValues({
            schoolName: school.name,
            examName: exam.title,
            examType: exam.examType,
            courseCode: exam.courseCode,
            duration: exam.duration,
            window: exam.window,
            notes: 'Requires live remote proctor via ProctorU; verify camera/mic and ID before start.',
          })
          return
        }
      }
    }
    if (field === 'examType' && value === 'Pearson VUE') {
      setCustomMode(false)
      // Pearson VUE exams stay with current school; if none, fall back to first Pearson school
      const countryWithPV = countries.find((c) =>
        c.schools.some((s) => s.exams.some((e) => e.examType === 'Pearson VUE'))
      )
      if (countryWithPV) {
        const school = countryWithPV.schools.find((s) =>
          s.exams.some((e) => e.examType === 'Pearson VUE')
        )
        const exam = school?.exams.find((e) => e.examType === 'Pearson VUE')
        if (school && exam) {
          setSelectedCountry(countryWithPV.code)
          setSelectedSchoolId(school.id)
          setSelectedExamId(exam.id)
          setFormValues({
            schoolName: school.name,
            examName: exam.title,
            examType: exam.examType,
            courseCode: exam.courseCode,
            duration: exam.duration,
            window: exam.window,
            notes: 'Pearson VUE test-center delivery; schedule slot and bring government ID.',
          })
          return
        }
      }
    }
    if (field === 'examType' && value === 'Kryterion') {
      setCustomMode(false)
    }
    if (field === 'examType' && value === 'Moodle Quiz + Respondus') {
      setCustomMode(false)
    }
    setFormValues((prev) => ({ ...prev, [field]: value }))
  }

  const handleProceed = () => {
    if (redirecting) return
    if (customMode) {
      const mapped = [
        {
          id: `custom-${Date.now()}`,
          courseCode: formValues.courseCode || 'CUST-101',
          title: formValues.examName || 'Custom Exam',
          durationMinutes: formValues.duration || 90,
          questionsCount: 50,
          startWindow: formValues.window || 'Scheduled',
          fileSizeMB: 12,
          status: 'ready',
          examType: formValues.examType || 'Examplify',
          school: formValues.schoolName || 'Custom School',
        },
      ]
      onSetExams(mapped)
      try {
        localStorage.setItem('examdecryptor:selectedExams', JSON.stringify(mapped))
      } catch (e) { }
    } else if (activeSchool) {
      const mapped = (examsForSchool.length ? examsForSchool : makeExams(activeSchool.name)).map((exam, idx) => ({
        id: `${exam.id}-${idx}`,
        courseCode: exam.courseCode,
        title: exam.title,
        durationMinutes: exam.duration,
        questionsCount: 60 + idx * 5,
        startWindow: exam.window,
        fileSizeMB: 10 + idx * 2,
        status: idx === 0 ? 'ready' : idx === 1 ? 'downloaded' : 'completed',
        examType: exam.examType,
        school: activeSchool.name,
      }))
      onSetExams(mapped)
      try {
        localStorage.setItem('examdecryptor:selectedExams', JSON.stringify(mapped))
      } catch (e) { }
    }
    // also persist for navigation
    if (!customMode && activeSchool) {
      try {
        localStorage.setItem('examdecryptor:selectedExams', JSON.stringify(examsForSchool.length ? examsForSchool.map((exam, idx) => ({
          id: `${exam.id}-${idx}`,
          courseCode: exam.courseCode,
          title: exam.title,
          durationMinutes: exam.duration,
          questionsCount: 60 + idx * 5,
          startWindow: exam.window,
          fileSizeMB: 10 + idx * 2,
          status: idx === 0 ? 'ready' : idx === 1 ? 'downloaded' : 'completed',
          examType: exam.examType,
          school: activeSchool.name,
        })) : []))
      } catch (e) { }
    }
    setRedirecting(true)
    setRedirectProgress(0)
  }

  // handle proceed loading bar
  useEffect(() => {
    if (!redirecting) return
    const start = Date.now()
    const interval = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, Math.round((elapsed / PROCEED_DELAY_MS) * 100))
      setRedirectProgress(pct)
      if (elapsed >= PROCEED_DELAY_MS) {
        clearInterval(interval)
        window.location.href = DEST_URL
      }
    }, 300)
    return () => clearInterval(interval)
  }, [redirecting])

  return (
    <div className="inst-page">
      <div className="vpn-bg" aria-hidden="true" />
      <div className="vpn-overlay" aria-hidden="true" />
      <div className="vpn-world-map" aria-hidden="true" />

      <main className="inst-container">
        <header className="inst-header">
          <div>
            <p className="eyebrow">VPN Connected</p>
            <h1>Select Institution & Exam</h1>
            <p className="inst-subtext">
              Choose a country, pick a school, then select an exam to auto-fill. Add a custom school if you don’t see yours.
            </p>
          </div>
          <button className="btn btn-secondary" onClick={() => onNavigate('/vpn')}>
            Back to VPN
          </button>
        </header>

        <div className="inst-panels">
          {formValues.examType !== 'MCAT' ? (
            <section className="inst-card">
              <div className="inst-card-header">
                <div>
                  <h2>Countries</h2>
                  <p className="inst-muted">Select a region to load its schools.</p>
                </div>
                <input
                  className="inst-input"
                  placeholder="Search schools"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="inst-country-tabs">
                {countries.map((c) => (
                  <button
                    key={c.code}
                    className={`inst-country-tab ${selectedCountry === c.code ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCountry(c.code)
                      setSelectedSchoolId(c.schools[0]?.id || null)
                      setSelectedExamId(null)
                      setCustomMode(false)
                      setSearch('')
                    }}
                  >
                    {c.name} ({c.schools.length})
                  </button>
                ))}
              </div>

              {!customMode && schoolsForCountry.length === 0 && (
                <div className="inst-empty">
                  <p>No school found.</p>
                  <button className="btn btn-primary" onClick={handleCustomToggle}>
                    Add custom school
                  </button>
                </div>
              )}

              {!customMode && schoolsForCountry.length > 0 && (
                <div className="inst-school-list">
                  {schoolsForCountry.map((school) => (
                    <button
                      key={school.id}
                      className={`inst-school-item ${selectedSchoolId === school.id ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedSchoolId(school.id)
                        setSelectedExamId(school.exams[0]?.id || null)
                        setCustomMode(false)
                      }}
                    >
                      <div className="inst-school-name">{school.name}</div>
                      <div className="inst-school-region">{school.region}</div>
                    </button>
                  ))}
                </div>
              )}

              <div className="inst-card-header">
                <h3>Exams</h3>
                <span className="inst-muted">{examsForSchool.length} available</span>
              </div>
              {formValues.examType === 'Respondus LockDown/Monitor' && (
                <div className="inst-banner">
                  <strong>Respondus LockDown Browser + Monitor required</strong>
                  <div className="inst-muted">
                    Only Respondus-enabled exams are shown. Students must install LockDown Browser and complete a webcam check; add a practice quiz.
                  </div>
                </div>
              )}
              {!customMode && examsForSchool.length > 0 && (
                <div className="inst-exam-list">
                  {examsForSchool.map((exam) => (
                    <button
                      key={exam.id}
                      className={`inst-exam-item ${selectedExamId === exam.id ? 'selected' : ''}`}
                      onClick={() => setSelectedExamId(exam.id)}
                    >
                      <div className="inst-exam-title">{exam.title}</div>
                      <div className="inst-exam-meta">
                        <span>{exam.courseCode}</span>
                        <span className="inst-pill">{exam.examType}</span>
                        <span>{exam.duration} mins</span>
                      </div>
                      <div className="inst-muted">{exam.window}</div>
                    </button>
                  ))}
                </div>
              )}

              <div className="inst-empty inst-custom-row">
                <div>
                  <strong>Don’t see your school?</strong>
                  <div className="inst-muted">Add a custom entry with your own exam.</div>
                </div>
                <button className="btn btn-secondary" onClick={handleCustomToggle}>
                  Add custom school
                </button>
              </div>
            </section>
          ) : (
            <section className="inst-card">
              <h2>MCAT (Pearson VUE)</h2>
              <p className="inst-muted">
                MCAT is scheduled via AAMC and delivered at Pearson VUE test centers. School selection is disabled for MCAT.
              </p>
              <div className="inst-banner">
                <strong>MCAT practice template loaded</strong>
                <div className="inst-muted">
                  Use “Proceed to Exam Decryptor” to view the MCAT practice package. Adjust window/date if needed.
                </div>
              </div>
            </section>
          )}

          <section className="inst-card">
            <div className="inst-card-header">
              <div>
                <h2>Exam Form</h2>
                <p className="inst-muted">Auto-fills when you pick an exam; editable for custom entries.</p>
              </div>
            </div>

            <div className="inst-form-grid">
              <label className="inst-field">
                <span>School name</span>
                <input
                  className="inst-input"
                  value={formValues.schoolName}
                  onChange={(e) => handleFormChange('schoolName', e.target.value)}
                  placeholder="Enter school name"
                />
              </label>

              <label className="inst-field">
                <span>Exam / Course</span>
                <input
                  className="inst-input"
                  value={formValues.examName}
                  onChange={(e) => handleFormChange('examName', e.target.value)}
                  placeholder="e.g., BIO 201 Midterm"
                />
              </label>

              <label className="inst-field">
                <span>Exam type</span>
                <select
                  className="inst-input inst-select"
                  value={formValues.examType}
                  onChange={(e) => handleFormChange('examType', e.target.value)}
                >
                  {examTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <div className="inst-muted" style={{ marginTop: 4 }}>
                  {examTypeMeta[formValues.examType]?.desc || ''} — {examTypeMeta[formValues.examType]?.notes || ''}
                </div>
              </label>

              <label className="inst-field">
                <span>Course code</span>
                <input
                  className="inst-input"
                  value={formValues.courseCode}
                  onChange={(e) => handleFormChange('courseCode', e.target.value)}
                  placeholder="e.g., BIO 201"
                />
              </label>

              <label className="inst-field">
                <span>Duration (minutes)</span>
                <input
                  type="number"
                  min="1"
                  className="inst-input"
                  value={formValues.duration}
                  onChange={(e) => handleFormChange('duration', Number(e.target.value))}
                />
              </label>

              <label className="inst-field">
                <span>Window / Date</span>
                <input
                  className="inst-input"
                  value={formValues.window}
                  onChange={(e) => handleFormChange('window', e.target.value)}
                  placeholder="e.g., Apr 10, 2026 09:00-11:00"
                />
              </label>

              <label className="inst-field inst-field-full">
                <span>Notes</span>
                <textarea
                  className="inst-input inst-textarea"
                  rows="3"
                  value={formValues.notes}
                  onChange={(e) => handleFormChange('notes', e.target.value)}
                  placeholder="Custom instructions, accommodations, proctoring notes…"
                />
              </label>
            </div>

            {formValues.examType === 'MCAT' && (
              <div className="inst-empty" style={{ marginTop: 8 }}>
                <strong>MCAT delivery</strong>
                <div className="inst-muted">
                  MCAT is scheduled through AAMC and delivered at Pearson VUE test centers. This form is prefilled for a practice session.
                </div>
              </div>
            )}

            <div className="inst-actions">
              <div className="inst-summary">
                <div>{formValues.schoolName || 'No school selected'}</div>
                <div className="inst-muted">
                  {formValues.examName ? `${formValues.examName} • ${formValues.examType}` : 'Pick or enter an exam'}
                </div>
              </div>
              <button className="btn btn-primary" onClick={handleProceed} disabled={redirecting}>
                {redirecting ? 'Connecting to servers…' : 'Proceed to Exam Decryptor'}
              </button>
            </div>
          </section>
        </div>
      </main>

      {redirecting && (
        <div className="inst-progress-overlay">
          <div className="inst-progress-card">
            <div className="inst-progress-title">Connecting to servers…</div>
            <div className="inst-progress-sub">
              Preparing secure tunnel and syncing exams (up to 60 seconds)
            </div>
            <div className="inst-progress-bar">
              <div className="inst-progress-fill" style={{ width: `${redirectProgress}%` }} />
            </div>
            <div className="inst-progress-text">{redirectProgress}%</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Login page ----------
const validateLogin = (username, password) => {
  const errors = {}
  if (!username.trim()) errors.username = 'Username is required'
  if (!password) errors.password = 'Password is required'
  else if (password.length < 6)
    errors.password = 'Password must be at least 6 characters'
  return errors
}

function LoginPage({ onSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({ username: false, password: false })
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')

  const errors = useMemo(
    () => validateLogin(username, password),
    [username, password]
  )

  const shouldShowError = (field) => (touched[field] || submitted) && errors[field]

  const handleSubmit = (e) => {
    e.preventDefault()
    setSubmitted(true)
    setStatus('')
    if (Object.keys(errors).length) return
    setLoading(true)
    setTimeout(() => {
      setLoading(false)
      setStatus('Signed in! Redirecting…')
      setTimeout(() => onSuccess(), 600)
    }, 800)
  }

  return (
    <div className="page login-page">
      <div className="background" aria-hidden="true" />
      <div className="gradient" aria-hidden="true" />

      <main className="login-wrapper">
        <div className="brand">
          <span className="brand-mark">📋</span>
          Exam Decryptor
        </div>

        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <header className="card-header">
            <div className="eyebrow">Secure Access</div>
            <h1>Sign in</h1>
            <p>Use your institutional credentials to continue.</p>
          </header>

          <div className="field">
            <label htmlFor="username">Username</label>
            <div
              className={`input-wrapper ${shouldShowError('username') ? 'input-error' : ''
                }`}
            >
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, username: true }))}
                aria-invalid={shouldShowError('username')}
                aria-describedby={shouldShowError('username') ? 'username-error' : undefined}
              />
            </div>
            {shouldShowError('username') && (
              <p className="error-text" id="username-error">
                {errors.username}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div
              className={`input-wrapper ${shouldShowError('password') ? 'input-error' : ''
                }`}
            >
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                aria-invalid={shouldShowError('password')}
                aria-describedby={shouldShowError('password') ? 'password-error' : undefined}
                minLength={6}
              />
              <button
                type="button"
                className="toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {shouldShowError('password') && (
              <p className="error-text" id="password-error">
                {errors.password}
              </p>
            )}
          </div>

          <div className="form-meta">
            <a className="link" href="#forgot">
              Forgot password?
            </a>
          </div>

          <button
            className="primary"
            type="submit"
            disabled={loading}
            aria-busy={loading}
          >
            {loading && <span className="spinner" aria-hidden="true" />}
            {loading ? 'Signing in…' : 'Sign in'}
          </button>

          {status && (
            <div className="status" role="status" aria-live="polite">
              {status}
            </div>
          )}
        </form>
      </main>
    </div>
  )
}

// ---------- Dashboard page (Exam Decryptor) ----------

const initialExams = [
  { id: 1, courseCode: 'LAW 201', title: 'Contracts Midterm', durationMinutes: 120, questionsCount: 75, startWindow: 'Jan 28, 2026 9:00 AM - 11:00 AM', fileSizeMB: 12.4, status: 'ready' },
  { id: 2, courseCode: 'NUR 311', title: 'Med-Surg Final', durationMinutes: 180, questionsCount: 150, startWindow: 'Jan 29, 2026 1:00 PM - 5:00 PM', fileSizeMB: 24.8, status: 'ready' },
  { id: 3, courseCode: 'PHARM 204', title: 'Pharmacology Quiz 2', durationMinutes: 45, questionsCount: 40, startWindow: 'Jan 30, 2026 10:00 AM - 10:45 AM', fileSizeMB: 5.2, status: 'ready' },
  { id: 4, courseCode: 'ENG 102', title: 'Composition Final', durationMinutes: 90, questionsCount: 3, startWindow: 'Feb 1, 2026 2:00 PM - 4:00 PM', fileSizeMB: 8.1, status: 'ready' },
  { id: 5, courseCode: 'BIO 301', title: 'Cellular Biology Exam', durationMinutes: 120, questionsCount: 100, startWindow: 'Feb 2, 2026 9:00 AM - 12:00 PM', fileSizeMB: 18.3, status: 'downloaded' },
  { id: 6, courseCode: 'CHEM 202', title: 'Organic Chemistry Midterm', durationMinutes: 90, questionsCount: 60, startWindow: 'Feb 3, 2026 3:00 PM - 5:00 PM', fileSizeMB: 14.7, status: 'ready' },
  { id: 7, courseCode: 'PSY 101', title: 'Intro Psychology Final', durationMinutes: 75, questionsCount: 80, startWindow: 'Feb 4, 2026 10:00 AM - 12:00 PM', fileSizeMB: 9.5, status: 'completed' },
  { id: 8, courseCode: 'MATH 301', title: 'Calculus III Exam', durationMinutes: 120, questionsCount: 25, startWindow: 'Feb 5, 2026 1:00 PM - 3:30 PM', fileSizeMB: 6.8, status: 'ready' },
  { id: 9, courseCode: 'HIST 210', title: 'American History Midterm', durationMinutes: 90, questionsCount: 50, startWindow: 'Feb 6, 2026 9:00 AM - 11:00 AM', fileSizeMB: 11.2, status: 'downloaded' },
  { id: 10, courseCode: 'CS 340', title: 'Data Structures Final', durationMinutes: 150, questionsCount: 45, startWindow: 'Feb 7, 2026 2:00 PM - 5:00 PM', fileSizeMB: 15.9, status: 'ready' },
  { id: 11, courseCode: 'ECON 201', title: 'Microeconomics Quiz 3', durationMinutes: 30, questionsCount: 25, startWindow: 'Feb 8, 2026 11:00 AM - 11:30 AM', fileSizeMB: 3.4, status: 'completed' },
  { id: 12, courseCode: 'PHIL 105', title: 'Ethics & Society Exam', durationMinutes: 60, questionsCount: 35, startWindow: 'Feb 9, 2026 4:00 PM - 5:30 PM', fileSizeMB: 7.6, status: 'ready' },
  { id: 13, courseCode: 'MED 401', title: 'Clinical Skills Assessment', durationMinutes: 240, questionsCount: 200, startWindow: 'Feb 10, 2026 8:00 AM - 1:00 PM', fileSizeMB: 42.1, status: 'ready' },
  { id: 14, courseCode: 'ACCT 220', title: 'Financial Accounting Final', durationMinutes: 120, questionsCount: 70, startWindow: 'Feb 11, 2026 1:00 PM - 3:30 PM', fileSizeMB: 10.3, status: 'ready' },
]

const statusLabels = {
  ready: 'Available',
  downloading: 'Downloading…',
  downloaded: 'Downloaded',
  completed: 'Completed',
}

const downloadMessages = ['Preparing exam file…', 'Downloading…', 'Verifying…', 'Finalizing…']

function DashboardPage({ injectedExams = null, onLogout = () => { }, onBack = () => { } }) {
  const [exams, setExams] = useState(injectedExams && injectedExams.length ? injectedExams : initialExams)
  const [selectedExamId, setSelectedExamId] = useState(null)
  const [downloadProgress, setDownloadProgress] = useState({})
  const [activeDownloadId, setActiveDownloadId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState({ message: '', visible: false })
  const [modalOpen, setModalOpen] = useState(false)
  const [downloadMessageIndex, setDownloadMessageIndex] = useState(0)

  // Quiz-taking state
  const [quizActive, setQuizActive] = useState(false)
  const [quizQuestions, setQuizQuestions] = useState([])
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0)
  const [userAnswers, setUserAnswers] = useState({})
  const [quizFinished, setQuizFinished] = useState(false)
  const [quizScore, setQuizScore] = useState(null)
  // NAPLEX-specific quiz features
  const [flaggedQuestions, setFlaggedQuestions] = useState(new Set())
  const [timeRemaining, setTimeRemaining] = useState(null) // in seconds
  const [showCalculator, setShowCalculator] = useState(false)
  const [calcInput, setCalcInput] = useState('')
  const [showCasePanel, setShowCasePanel] = useState(true)
  const [linearMode, setLinearMode] = useState(false) // true = can't go back (NAPLEX style)

  // Per-user seed for question variation (based on session)
  const userSeed = useMemo(() => {
    try {
      const stored = localStorage.getItem('examdecryptor:userSeed')
      if (stored) return parseInt(stored, 10)
      const seed = Math.floor(Math.random() * 100000)
      localStorage.setItem('examdecryptor:userSeed', String(seed))
      return seed
    } catch {
      return Date.now() % 100000
    }
  }, [])

  const downloadTimerRef = useRef(null)
  const messageTimerRef = useRef(null)

  const selectedExam = exams.find((e) => e.id === selectedExamId) || null

  useEffect(() => {
    if (injectedExams && injectedExams.length) {
      setExams(injectedExams)
      setSelectedExamId(injectedExams[0]?.id || null)
    }
  }, [injectedExams])

  const filteredExams = exams.filter((exam) => {
    const q = searchQuery.toLowerCase()
    return exam.courseCode.toLowerCase().includes(q) || exam.title.toLowerCase().includes(q)
  })

  const groupedExams = {
    ready: filteredExams.filter((e) => e.status === 'ready'),
    downloading: filteredExams.filter((e) => e.status === 'downloading'),
    downloaded: filteredExams.filter((e) => e.status === 'downloaded'),
    completed: filteredExams.filter((e) => e.status === 'completed'),
  }

  const showToast = useCallback((message) => {
    setToast({ message, visible: true })
    setTimeout(() => setToast({ message: '', visible: false }), 2500)
  }, [])

  const clearDownloadTimers = useCallback(() => {
    if (downloadTimerRef.current) {
      clearInterval(downloadTimerRef.current)
      downloadTimerRef.current = null
    }
    if (messageTimerRef.current) {
      clearInterval(messageTimerRef.current)
      messageTimerRef.current = null
    }
  }, [])

  useEffect(() => () => clearDownloadTimers(), [clearDownloadTimers])

  const handleExamClick = (exam) => {
    setSelectedExamId(exam.id)

    if (exam.status === 'ready') {
      if (activeDownloadId !== null && activeDownloadId !== exam.id) {
        clearDownloadTimers()
        setExams((prev) =>
          prev.map((e) => (e.id === activeDownloadId ? { ...e, status: 'ready' } : e))
        )
        setDownloadProgress((prev) => {
          const next = { ...prev }
          delete next[activeDownloadId]
          return next
        })
      }
      startDownload(exam.id)
    }
  }

  const startDownload = (examId) => {
    clearDownloadTimers()
    setActiveDownloadId(examId)
    setDownloadProgress((prev) => ({ ...prev, [examId]: 0 }))
    setDownloadMessageIndex(0)

    setExams((prev) => prev.map((e) => (e.id === examId ? { ...e, status: 'downloading' } : e)))

    let progress = 0
    downloadTimerRef.current = setInterval(() => {
      progress += Math.random() * 8 + 2
      if (progress >= 100) {
        progress = 100
        clearDownloadTimers()
        setDownloadProgress((prev) => ({ ...prev, [examId]: 100 }))
        setExams((prev) => prev.map((e) => (e.id === examId ? { ...e, status: 'downloaded' } : e)))
        setActiveDownloadId(null)
        setTimeout(() => {
          setDownloadProgress((prev) => {
            const next = { ...prev }
            delete next[examId]
            return next
          })
        }, 300)
      } else {
        setDownloadProgress((prev) => ({ ...prev, [examId]: progress }))
      }
    }, 50)

    messageTimerRef.current = setInterval(() => {
      setDownloadMessageIndex((prev) => (prev + 1) % downloadMessages.length)
    }, 400)
  }

  const handleDownloadExam = (exam) => {
    // mark as downloaded immediately for consistent UI
    setExams((prev) =>
      prev.map((e) =>
        e.id === exam.id ? { ...e, status: 'downloaded' } : e
      )
    )

    const content = `
================================================================================
                        EXAMPLIFY EXAM PACKAGE
================================================================================

Course:     ${exam.courseCode}: ${exam.title}
Duration:   ${exam.durationMinutes} minutes
Questions:  ${exam.questionsCount}
File Size:  ${exam.fileSizeMB} MB

--------------------------------------------------------------------------------

This is a placeholder exam package file generated by the Examplify Demo Decryptor.

In a real ExamSoft/Examplify environment, this package would contain:
- Encrypted exam content
- Question data
- Media assets
- Configuration files
- Integrity verification data

================================================================================
                           DEMO FILE - NOT A REAL EXAM
================================================================================
`

    const blob = new Blob([content], { type: 'application/zip' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const shortTitle = exam.title.replace(/\s+/g, '_').substring(0, 20)
    const courseCode = exam.courseCode.replace(/\s+/g, '')
    link.href = url
    link.download = `Examplify_${courseCode}_${shortTitle}.zip`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    showToast('Exam file downloaded successfully')
  }

  const handleStartExam = () => setModalOpen(true)

  const handleConfirmStartExam = () => {
    if (!selectedExam) return
    const questions = generateQuestions(selectedExam, userSeed)
    setQuizQuestions(questions)
    setCurrentQuestionIdx(0)
    setUserAnswers({})
    setQuizFinished(false)
    setQuizScore(null)
    setFlaggedQuestions(new Set())
    setShowCalculator(false)
    setCalcInput('')
    setShowCasePanel(true)
    
    // Set timer for NAPLEX exams (6 hours = 21600 seconds)
    const isNaplex = selectedExam.examType === 'NAPLEX'
    setLinearMode(isNaplex) // NAPLEX uses linear progression (can't go back)
    if (isNaplex) {
      setTimeRemaining(21600) // 6 hours in seconds
    } else {
      setTimeRemaining((selectedExam.durationMinutes || 90) * 60)
    }
    
    setQuizActive(true)
    setModalOpen(false)
  }

  // Timer effect
  useEffect(() => {
    if (!quizActive || quizFinished || timeRemaining === null) return
    
    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          handleFinishQuiz()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    
    return () => clearInterval(timer)
  }, [quizActive, quizFinished, timeRemaining])

  const formatTime = (seconds) => {
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleSelectAnswer = (questionId, optionIdx, questionType) => {
    if (quizFinished) return
    
    if (questionType === 'multi') {
      // Multi-select: toggle selection
      setUserAnswers((prev) => {
        const current = prev[questionId] || []
        if (current.includes(optionIdx)) {
          return { ...prev, [questionId]: current.filter((i) => i !== optionIdx) }
        } else {
          return { ...prev, [questionId]: [...current, optionIdx] }
        }
      })
    } else {
      // Single choice
      setUserAnswers((prev) => ({ ...prev, [questionId]: optionIdx }))
    }
  }

  const handleCalcAnswer = (questionId, value) => {
    if (quizFinished) return
    const numValue = parseFloat(value)
    setUserAnswers((prev) => ({ ...prev, [questionId]: isNaN(numValue) ? '' : numValue }))
  }

  const toggleFlagQuestion = (questionId) => {
    setFlaggedQuestions((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(questionId)) {
        newSet.delete(questionId)
      } else {
        newSet.add(questionId)
      }
      return newSet
    })
  }

  // Calculator functions
  const calcPress = (key) => {
    if (key === 'C') {
      setCalcInput('')
    } else if (key === '=') {
      try {
        // eslint-disable-next-line no-eval
        const result = eval(calcInput.replace(/[^0-9+\-*/.]/g, ''))
        setCalcInput(String(result))
      } catch {
        setCalcInput('Error')
      }
    } else if (key === '←') {
      setCalcInput((prev) => prev.slice(0, -1))
    } else {
      setCalcInput((prev) => prev + key)
    }
  }

  const handleNextQuestion = () => {
    if (currentQuestionIdx < quizQuestions.length - 1) {
      setCurrentQuestionIdx((prev) => prev + 1)
    }
  }

  const handlePrevQuestion = () => {
    if (currentQuestionIdx > 0) {
      setCurrentQuestionIdx((prev) => prev - 1)
    }
  }

  const handleFinishQuiz = () => {
    if (quizQuestions.length === 0) return
    let correct = 0
    quizQuestions.forEach((q) => {
      const userAns = userAnswers[q.id]
      if (q.type === 'multi') {
        // Multi-select: all correct must be selected, no incorrect
        const correctSet = new Set(q.correctAnswer)
        const userSet = new Set(userAns || [])
        const intersection = [...correctSet].filter((x) => userSet.has(x))
        if (intersection.length === correctSet.size && userSet.size === correctSet.size) {
          correct++
        }
      } else if (q.type === 'calc') {
        // Calculation: within tolerance
        const tolerance = q.tolerance || 0
        if (userAns !== undefined && Math.abs(userAns - q.correctAnswer) <= tolerance) {
          correct++
        }
      } else {
        // Single choice
        if (userAns === q.correctAnswer) correct++
      }
    })
    const score = Math.round((correct / quizQuestions.length) * 100)
    setQuizScore({ correct, total: quizQuestions.length, percentage: score })
    setQuizFinished(true)
    if (selectedExamId) {
      setExams((prev) => prev.map((e) => (e.id === selectedExamId ? { ...e, status: 'completed' } : e)))
    }
  }

  const handleExitQuiz = () => {
    setQuizActive(false)
    setQuizQuestions([])
    setCurrentQuestionIdx(0)
    setUserAnswers({})
    setQuizFinished(false)
    setQuizScore(null)
    setFlaggedQuestions(new Set())
    setTimeRemaining(null)
    setShowCalculator(false)
    setCalcInput('')
    setShowCasePanel(true)
    setLinearMode(false)
  }

  const handleRefresh = () => showToast('List refreshed')

  const renderExamSection = (title, examsList, statusKey) => {
    if (examsList.length === 0) return null
    return (
      <div className="exam-section" key={statusKey}>
        <div className="section-header">{title}</div>
        {examsList.map((exam) => (
          <div
            key={exam.id}
            className={`exam-row ${selectedExamId === exam.id ? 'selected' : ''}`}
            onClick={() => handleExamClick(exam)}
          >
            <div className="exam-row-content">
              <div className="exam-row-title">
                {exam.courseCode}: {exam.title}
              </div>
              <div className="exam-row-status">{statusLabels[exam.status]}</div>
            </div>
            <div className="exam-row-icon">
              {exam.status === 'ready' && <span className="status-dot ready" />}
              {exam.status === 'downloading' && <span className="status-dot downloading" />}
              {exam.status === 'downloaded' && <span className="status-dot downloaded" />}
              {exam.status === 'completed' && <span className="status-dot completed" />}
            </div>
            {exam.status === 'downloading' &&
              downloadProgress[exam.id] !== undefined && (
                <div className="exam-row-progress">
                  <div
                    className="exam-row-progress-fill"
                    style={{ width: `${downloadProgress[exam.id]}%` }}
                  />
                </div>
              )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="exam-app">
      <div className="exam-bg" aria-hidden="true" />
      <div className="exam-overlay" aria-hidden="true" />
      <header className="header">
        <div className="header-title">
          <button className="back-btn header-back" onClick={onBack}>&larr;</button>
          <span className="header-icon">📋</span>
          Exam Decryptor
        </div>
        <div className="header-right">
          <span className="header-user">Student Portal</span>
          <button className="logout-btn" onClick={onLogout}>Logout</button>
        </div>
      </header>

      <div className="main-layout">
        <aside className="sidebar">
          <div className="sidebar-header">
            <h2>My Exams</h2>
          </div>

          <div className="search-container">
            <input
              type="text"
              className="search-input"
              placeholder="Search your exam list"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="exam-list">
            {renderExamSection('READY FOR DOWNLOAD', groupedExams.ready, 'ready')}
            {renderExamSection('DOWNLOADING', groupedExams.downloading, 'downloading')}
            {renderExamSection('DOWNLOADED', groupedExams.downloaded, 'downloaded')}
            {renderExamSection('COMPLETED', groupedExams.completed, 'completed')}
            {filteredExams.length === 0 && <div className="no-exams">No exams found</div>}
          </div>

          <div className="sidebar-footer">
            <button className="refresh-btn" onClick={handleRefresh}>
              ↻ Refresh Exam List
            </button>
          </div>
        </aside>

        <main className="content">
          {quizActive ? (
            <div className="quiz-container">
              {/* Enhanced Quiz Header with Timer */}
              <div className="quiz-header">
                <div className="quiz-header-left">
                  <button className="back-btn quiz-back" onClick={handleExitQuiz}>&larr; Exit</button>
                  <h2>{selectedExam?.courseCode}: {selectedExam?.title}</h2>
                </div>
                <div className="quiz-header-right">
                  {/* Timer Display */}
                  {timeRemaining !== null && (
                    <div className={`quiz-timer ${timeRemaining < 300 ? 'timer-warning' : ''}`}>
                      ⏱️ {formatTime(timeRemaining)}
                    </div>
                  )}
                  {/* Calculator Toggle */}
                  <button 
                    className={`quiz-tool-btn ${showCalculator ? 'active' : ''}`}
                    onClick={() => setShowCalculator(!showCalculator)}
                    title="Calculator"
                  >
                    🧮 Calc
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="quiz-progress-section">
                <div className="quiz-progress-info">
                  Question {currentQuestionIdx + 1} of {quizQuestions.length}
                  {' | '}Answered: {Object.keys(userAnswers).length}/{quizQuestions.length}
                  {linearMode && <span className="linear-badge">LINEAR MODE</span>}
                </div>
                <div className="quiz-progress-bar">
                  <div
                    className="quiz-progress-fill"
                    style={{ width: `${((currentQuestionIdx + 1) / quizQuestions.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Calculator Panel */}
              {showCalculator && (
                <div className="calculator-panel">
                  <div className="calc-display">{calcInput || '0'}</div>
                  <div className="calc-buttons">
                    {['C', '←', '/', '*', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '=', '0', '.'].map((btn) => (
                      <button 
                        key={btn} 
                        className={`calc-btn ${btn === '=' ? 'calc-equals' : ''}`}
                        onClick={() => calcPress(btn)}
                      >
                        {btn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Question Content */}
              {!quizFinished && quizQuestions[currentQuestionIdx] && (
                <div className="quiz-content-wrapper">
                  {/* Case-Based Scenario Panel */}
                  {quizQuestions[currentQuestionIdx].isCaseBased && quizQuestions[currentQuestionIdx].caseData && (
                    <div className={`case-panel ${showCasePanel ? 'expanded' : 'collapsed'}`}>
                      <div className="case-header" onClick={() => setShowCasePanel(!showCasePanel)}>
                        <span>📋 Patient Case</span>
                        <span>{showCasePanel ? '▼' : '▶'}</span>
                      </div>
                      {showCasePanel && (
                        <div className="case-content">
                          {(() => {
                            const caseData = quizQuestions[currentQuestionIdx].caseData
                            return (
                              <>
                                <div className="case-section">
                                  <h4>Patient Information</h4>
                                  <div className="case-patient">
                                    <span><strong>{caseData.patient.name}</strong></span>
                                    <span>{caseData.patient.age} yo {caseData.patient.gender}</span>
                                    <span>{caseData.patient.weight}, {caseData.patient.height}</span>
                                    <span className="case-allergy">⚠️ Allergies: {caseData.patient.allergies.join(', ')}</span>
                                  </div>
                                </div>
                                <div className="case-section">
                                  <h4>Chief Complaint</h4>
                                  <p>{caseData.chiefComplaint}</p>
                                </div>
                                <div className="case-section">
                                  <h4>History</h4>
                                  <p>{caseData.history}</p>
                                </div>
                                {caseData.medications && (
                                  <div className="case-section">
                                    <h4>Current Medications</h4>
                                    <ul>
                                      {caseData.medications.map((med, i) => <li key={i}>{med}</li>)}
                                    </ul>
                                  </div>
                                )}
                                {caseData.labs && (
                                  <div className="case-section">
                                    <h4>Laboratory Values</h4>
                                    <div className="case-labs">
                                      {Object.entries(caseData.labs).map(([key, val]) => (
                                        <span key={key} className="case-lab-value">{key}: {val}</span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {caseData.vitals && (
                                  <div className="case-section">
                                    <h4>Vital Signs</h4>
                                    <div className="case-labs">
                                      {Object.entries(caseData.vitals).map(([key, val]) => (
                                        <span key={key} className="case-lab-value">{key}: {val}</span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Question Card */}
                  <div className="quiz-question-card">
                    <div className="quiz-question-header">
                      <div className="quiz-question-number">
                        Question {quizQuestions[currentQuestionIdx].id}
                        {quizQuestions[currentQuestionIdx].category && (
                          <span className="question-category">{quizQuestions[currentQuestionIdx].category}</span>
                        )}
                        {quizQuestions[currentQuestionIdx].type === 'multi' && (
                          <span className="question-type-badge">SELECT ALL THAT APPLY</span>
                        )}
                        {quizQuestions[currentQuestionIdx].type === 'calc' && (
                          <span className="question-type-badge calc">CALCULATION</span>
                        )}
                      </div>
                      <button 
                        className={`flag-btn ${flaggedQuestions.has(quizQuestions[currentQuestionIdx].id) ? 'flagged' : ''}`}
                        onClick={() => toggleFlagQuestion(quizQuestions[currentQuestionIdx].id)}
                        title={flaggedQuestions.has(quizQuestions[currentQuestionIdx].id) ? 'Unflag question' : 'Flag for review'}
                      >
                        {flaggedQuestions.has(quizQuestions[currentQuestionIdx].id) ? '🚩' : '⚐'}
                      </button>
                    </div>
                    
                    <div className="quiz-question-text">
                      {quizQuestions[currentQuestionIdx].question}
                    </div>

                    {/* Single Choice Questions */}
                    {quizQuestions[currentQuestionIdx].type !== 'multi' && quizQuestions[currentQuestionIdx].type !== 'calc' && (
                      <div className="quiz-options">
                        {quizQuestions[currentQuestionIdx].options.map((opt, idx) => (
                          <button
                            key={idx}
                            className={`quiz-option ${userAnswers[quizQuestions[currentQuestionIdx].id] === idx ? 'selected' : ''}`}
                            onClick={() => handleSelectAnswer(quizQuestions[currentQuestionIdx].id, idx)}
                          >
                            <span className="quiz-option-letter">{String.fromCharCode(65 + idx)}</span>
                            <span className="quiz-option-text">{opt}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Multi-Select Questions */}
                    {quizQuestions[currentQuestionIdx].type === 'multi' && (
                      <div className="quiz-options multi-select">
                        <div className="multi-hint">Select all that apply:</div>
                        {quizQuestions[currentQuestionIdx].options.map((opt, idx) => {
                          const isSelected = (userAnswers[quizQuestions[currentQuestionIdx].id] || []).includes(idx)
                          return (
                            <button
                              key={idx}
                              className={`quiz-option multi ${isSelected ? 'selected' : ''}`}
                              onClick={() => handleSelectAnswer(quizQuestions[currentQuestionIdx].id, idx, 'multi')}
                            >
                              <span className="quiz-checkbox">{isSelected ? '☑' : '☐'}</span>
                              <span className="quiz-option-text">{opt}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {/* Calculation Questions */}
                    {quizQuestions[currentQuestionIdx].type === 'calc' && (
                      <div className="calc-question">
                        <div className="calc-input-wrapper">
                          <input
                            type="number"
                            className="calc-answer-input"
                            placeholder="Enter your answer"
                            value={userAnswers[quizQuestions[currentQuestionIdx].id] || ''}
                            onChange={(e) => handleCalcAnswer(quizQuestions[currentQuestionIdx].id, e.target.value)}
                          />
                          <span className="calc-unit">{quizQuestions[currentQuestionIdx].unit || ''}</span>
                        </div>
                        <p className="calc-hint">Use the calculator if needed. Enter a numerical answer.</p>
                      </div>
                    )}

                    {/* Navigation */}
                    <div className="quiz-nav">
                      <button
                        className="btn btn-secondary"
                        onClick={handlePrevQuestion}
                        disabled={currentQuestionIdx === 0 || linearMode}
                        title={linearMode ? 'Linear mode: cannot go back' : 'Previous question'}
                      >
                        &larr; Back
                      </button>
                      {currentQuestionIdx < quizQuestions.length - 1 ? (
                        <button className="btn btn-primary" onClick={handleNextQuestion}>
                          Next &rarr;
                        </button>
                      ) : (
                        <button
                          className="btn btn-primary btn-finish"
                          onClick={handleFinishQuiz}
                        >
                          Finish Exam
                        </button>
                      )}
                    </div>

                    {/* Question Navigator with Flagged Status */}
                    <div className="quiz-question-nav">
                      {quizQuestions.map((q, idx) => (
                        <button
                          key={q.id}
                          className={`quiz-dot 
                            ${idx === currentQuestionIdx ? 'active' : ''} 
                            ${userAnswers[q.id] !== undefined ? 'answered' : ''}
                            ${flaggedQuestions.has(q.id) ? 'flagged' : ''}`}
                          onClick={() => !linearMode && setCurrentQuestionIdx(idx)}
                          title={`Question ${idx + 1}${flaggedQuestions.has(q.id) ? ' (flagged)' : ''}`}
                          disabled={linearMode}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Quiz Results */}
              {quizFinished && quizScore && (
                <div className="quiz-results">
                  <div className="quiz-results-icon">{quizScore.percentage >= 75 ? '🎉' : '📊'}</div>
                  <h2>Exam Complete</h2>
                  {selectedExam?.examType === 'NAPLEX' && (
                    <div className="naplex-pass-info">
                      NAPLEX passing score: 75
                    </div>
                  )}
                  <div className="quiz-score">
                    <div className="quiz-score-number">{quizScore.percentage}%</div>
                    <div className="quiz-score-detail">
                      {quizScore.correct} out of {quizScore.total} correct
                    </div>
                    <div className={`quiz-score-label ${quizScore.percentage >= (selectedExam?.examType === 'NAPLEX' ? 75 : 70) ? 'pass' : 'fail'}`}>
                      {quizScore.percentage >= (selectedExam?.examType === 'NAPLEX' ? 75 : 70) ? 'PASSED' : 'NEEDS IMPROVEMENT'}
                    </div>
                  </div>
                  <div className="quiz-results-review">
                    {quizQuestions.map((q, idx) => {
                      const userAns = userAnswers[q.id]
                      let isCorrect = false
                      if (q.type === 'multi') {
                        const correctSet = new Set(q.correctAnswer)
                        const userSet = new Set(userAns || [])
                        isCorrect = [...correctSet].every(x => userSet.has(x)) && userSet.size === correctSet.size
                      } else if (q.type === 'calc') {
                        isCorrect = Math.abs((userAns || 0) - q.correctAnswer) <= (q.tolerance || 0)
                      } else {
                        isCorrect = userAns === q.correctAnswer
                      }
                      return (
                        <div key={q.id} className={`quiz-review-item ${isCorrect ? 'correct' : 'incorrect'}`}>
                          <div className="quiz-review-q">
                            <span className="quiz-review-num">{idx + 1}.</span>
                            {q.category && <span className="review-category">[{q.category}]</span>}
                            {q.question}
                          </div>
                          <div className="quiz-review-answer">
                            {q.type === 'calc' ? (
                              <>Your answer: {userAns !== undefined ? userAns : 'Not answered'} {q.unit}</>
                            ) : q.type === 'multi' ? (
                              <>Your answers: {(userAns || []).map(i => String.fromCharCode(65 + i)).join(', ') || 'None'}</>
                            ) : (
                              <>Your answer: {userAns !== undefined ? q.options[userAns] : 'Not answered'}</>
                            )}
                            {!isCorrect && (
                              <span className="quiz-review-correct">
                                {q.type === 'calc' ? 
                                  ` (Correct: ${q.correctAnswer} ${q.unit})` : 
                                  q.type === 'multi' ?
                                  ` (Correct: ${q.correctAnswer.map(i => String.fromCharCode(65 + i)).join(', ')})` :
                                  ` (Correct: ${q.options[q.correctAnswer]})`
                                }
                              </span>
                            )}
                          </div>
                          {q.rationale && (
                            <div className="quiz-rationale">
                              <strong>Rationale:</strong> {q.rationale}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="quiz-nav">
                    <button className="btn btn-primary" onClick={handleExitQuiz}>
                      Back to Exams
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : selectedExam ? (
            <div className="exam-card">
              <div className="exam-card-header">
                <h1>
                  {selectedExam.courseCode}: {selectedExam.title}
                </h1>
                {selectedExam.status === 'downloaded' && (
                  <span className="status-badge downloaded">Exam File Downloaded</span>
                )}
                {selectedExam.status === 'completed' && (
                  <span className="status-badge completed">Exam Completed</span>
                )}
                {selectedExam.status === 'ready' && (
                  <span className="status-badge ready">Ready for Download</span>
                )}
                {selectedExam.status === 'downloading' && (
                  <span className="status-badge downloading">Downloading</span>
                )}
              </div>

              <div className="exam-details">
                <div className="detail-row">
                  <span className="detail-label">Duration:</span>
                  <span className="detail-value">{selectedExam.durationMinutes} minutes</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Questions:</span>
                  <span className="detail-value">{selectedExam.questionsCount}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">File Size:</span>
                  <span className="detail-value">{selectedExam.fileSizeMB} MB</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Start Window:</span>
                  <span className="detail-value">{selectedExam.startWindow}</span>
                </div>
              </div>

              {selectedExam.status === 'downloading' && (
                <div className="download-section">
                  <div className="download-message">
                    {downloadMessages[downloadMessageIndex]}
                  </div>
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{ width: `${downloadProgress[selectedExam.id] || 0}%` }}
                    />
                  </div>
                  <div className="progress-text">
                    {Math.round(downloadProgress[selectedExam.id] || 0)}%
                  </div>
                </div>
              )}

              <div className="exam-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => handleDownloadExam(selectedExam)}
                  disabled={selectedExam.status === 'downloading'}
                >
                  {selectedExam.status === 'downloaded' ? 'Download Exam' : 'Download Exam Now'}
                </button>
                {selectedExam.status === 'downloaded' && (
                  <button className="btn btn-secondary" onClick={handleStartExam}>
                    Start Exam
                  </button>
                )}
                {selectedExam.status === 'ready' && (
                  <p className="action-hint">Ready for download. Click the button to get the package.</p>
                )}
                {selectedExam.status === 'completed' && (
                  <p className="action-hint completed-hint">
                    This exam has been completed. Review your results in your student portal.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="no-selection">
              <div className="no-selection-icon">📝</div>
              <h2>Select an Exam</h2>
              <p>Choose an exam from the sidebar to view details and actions.</p>
            </div>
          )}
        </main>
      </div>

      {toast.visible && <div className="toast">{toast.message}</div>}

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">Start Exam</div>
            <div className="modal-body">
              <p>You are about to begin <strong>{selectedExam?.courseCode}: {selectedExam?.title}</strong>.</p>
              <p>The exam contains {selectedExam?.questionsCount} questions. Questions and answer order are randomized for each student.</p>
              
              {selectedExam?.examType === 'NAPLEX' && (
                <div className="naplex-modal-info">
                  <h4>🧪 NAPLEX Features:</h4>
                  <ul>
                    <li><strong>6-hour time limit</strong> (360 minutes)</li>
                    <li><strong>Linear progression</strong> - you cannot go back to previous questions</li>
                    <li><strong>Case-based scenarios</strong> with patient profiles and lab values</li>
                    <li><strong>Multiple question types:</strong>
                      <ul>
                        <li>Single best answer (multiple choice)</li>
                        <li>Select all that apply</li>
                        <li>Pharmaceutical calculations (with on-screen calculator)</li>
                      </ul>
                    </li>
                    <li><strong>Question flagging</strong> available for review</li>
                    <li><strong>Passing score: 75</strong></li>
                  </ul>
                </div>
              )}
              
              <p>Click "Begin Exam" to start.</p>
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleConfirmStartExam}>
                Begin Exam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Root app ----------

export default function App() {
  const [view, setView] = useState(viewFromPath())
  const [overrideExams, setOverrideExams] = useState(null)

  useEffect(() => {
    const handler = () => setView(viewFromPath())
    window.addEventListener('popstate', handler)
    return () => window.removeEventListener('popstate', handler)
  }, [])

  useEffect(() => {
    try {
      const raw = localStorage.getItem('examdecryptor:selectedExams')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length) setOverrideExams(parsed)
      }
    } catch (e) {
      // ignore parse errors
    }
  }, [])

  const goTo = (path) => navigate(path, setView)

  const handleLogout = () => {
    try {
      localStorage.removeItem('examdecryptor:selectedExams')
    } catch (e) { }
    goTo('/')
  }

  if (view === 'dashboard') {
    return <DashboardPage injectedExams={overrideExams || undefined} onLogout={handleLogout} onBack={() => goTo('/institutions')} />
  }
  if (view === 'vpn') {
    return <VPNPage onNavigate={goTo} onBack={() => goTo('/')} />
  }
  if (view === 'institutions') {
    return <InstitutionsPage onNavigate={goTo} onSetExams={setOverrideExams} />
  }
  return <LoginPage onSuccess={() => goTo('/vpn')} />
}
