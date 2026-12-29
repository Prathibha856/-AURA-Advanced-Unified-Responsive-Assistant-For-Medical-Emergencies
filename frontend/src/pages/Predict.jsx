import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import predictionService from '../services/predictionService';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Droplet,
  FlaskConical,
  Heart,
  Loader2,
  Pill,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Thermometer,
  X,
} from 'lucide-react';

// Fallback canonical symptom catalog matching ai-services/modules/symptom_disease/models/symptom_disease_features.json
const FALLBACK_SYMPTOM_CATALOG = [
  { key: 'itching', label: 'Itching' },
  { key: 'skin_rash', label: 'Skin Rash' },
  { key: 'nodal_skin_eruptions', label: 'Nodal Skin Eruptions' },
  { key: 'continuous_sneezing', label: 'Continuous Sneezing' },
  { key: 'shivering', label: 'Shivering' },
  { key: 'chills', label: 'Chills' },
  { key: 'joint_pain', label: 'Joint Pain' },
  { key: 'stomach_pain', label: 'Stomach Pain' },
  { key: 'acidity', label: 'Acidity' },
  { key: 'ulcers_on_tongue', label: 'Ulcers On Tongue' },
  { key: 'muscle_wasting', label: 'Muscle Wasting' },
  { key: 'vomiting', label: 'Vomiting' },
  { key: 'burning_micturition', label: 'Burning Micturition' },
  { key: 'spotting_ urination', label: 'Spotting Urination' },
  { key: 'fatigue', label: 'Fatigue' },
  { key: 'weight_gain', label: 'Weight Gain' },
  { key: 'anxiety', label: 'Anxiety' },
  { key: 'cold_hands_and_feets', label: 'Cold Hands And Feets' },
  { key: 'mood_swings', label: 'Mood Swings' },
  { key: 'weight_loss', label: 'Weight Loss' },
  { key: 'restlessness', label: 'Restlessness' },
  { key: 'lethargy', label: 'Lethargy' },
  { key: 'patches_in_throat', label: 'Patches In Throat' },
  { key: 'irregular_sugar_level', label: 'Irregular Sugar Level' },
  { key: 'cough', label: 'Cough' },
  { key: 'high_fever', label: 'High Fever' },
  { key: 'sunken_eyes', label: 'Sunken Eyes' },
  { key: 'breathlessness', label: 'Breathlessness' },
  { key: 'sweating', label: 'Sweating' },
  { key: 'dehydration', label: 'Dehydration' },
  { key: 'indigestion', label: 'Indigestion' },
  { key: 'headache', label: 'Headache' },
  { key: 'yellowish_skin', label: 'Yellowish Skin' },
  { key: 'dark_urine', label: 'Dark Urine' },
  { key: 'nausea', label: 'Nausea' },
  { key: 'loss_of_appetite', label: 'Loss Of Appetite' },
  { key: 'pain_behind_the_eyes', label: 'Pain Behind The Eyes' },
  { key: 'back_pain', label: 'Back Pain' },
  { key: 'constipation', label: 'Constipation' },
  { key: 'abdominal_pain', label: 'Abdominal Pain' },
  { key: 'diarrhoea', label: 'Diarrhoea' },
  { key: 'mild_fever', label: 'Mild Fever' },
  { key: 'yellow_urine', label: 'Yellow Urine' },
  { key: 'yellowing_of_eyes', label: 'Yellowing Of Eyes' },
  { key: 'acute_liver_failure', label: 'Acute Liver Failure' },
  { key: 'fluid_overload', label: 'Fluid Overload' },
  { key: 'swelling_of_stomach', label: 'Swelling Of Stomach' },
  { key: 'swelled_lymph_nodes', label: 'Swelled Lymph Nodes' },
  { key: 'malaise', label: 'Malaise' },
  { key: 'blurred_and_distorted_vision', label: 'Blurred And Distorted Vision' },
  { key: 'phlegm', label: 'Phlegm' },
  { key: 'throat_irritation', label: 'Throat Irritation' },
  { key: 'redness_of_eyes', label: 'Redness Of Eyes' },
  { key: 'sinus_pressure', label: 'Sinus Pressure' },
  { key: 'runny_nose', label: 'Runny Nose' },
  { key: 'congestion', label: 'Congestion' },
  { key: 'chest_pain', label: 'Chest Pain' },
  { key: 'weakness_in_limbs', label: 'Weakness In Limbs' },
  { key: 'fast_heart_rate', label: 'Fast Heart Rate' },
  { key: 'pain_during_bowel_movements', label: 'Pain During Bowel Movements' },
  { key: 'pain_in_anal_region', label: 'Pain In Anal Region' },
  { key: 'bloody_stool', label: 'Bloody Stool' },
  { key: 'irritation_in_anus', label: 'Irritation In Anus' },
  { key: 'neck_pain', label: 'Neck Pain' },
  { key: 'dizziness', label: 'Dizziness' },
  { key: 'cramps', label: 'Cramps' },
  { key: 'bruising', label: 'Bruising' },
  { key: 'obesity', label: 'Obesity' },
  { key: 'swollen_legs', label: 'Swollen Legs' },
  { key: 'swollen_blood_vessels', label: 'Swollen Blood Vessels' },
  { key: 'puffy_face_and_eyes', label: 'Puffy Face And Eyes' },
  { key: 'enlarged_thyroid', label: 'Enlarged Thyroid' },
  { key: 'brittle_nails', label: 'Brittle Nails' },
  { key: 'swollen_extremeties', label: 'Swollen Extremeties' },
  { key: 'excessive_hunger', label: 'Excessive Hunger' },
  { key: 'extra_marital_contacts', label: 'Extra Marital Contacts' },
  { key: 'drying_and_tingling_lips', label: 'Drying And Tingling Lips' },
  { key: 'slurred_speech', label: 'Slurred Speech' },
  { key: 'knee_pain', label: 'Knee Pain' },
  { key: 'hip_joint_pain', label: 'Hip Joint Pain' },
  { key: 'muscle_weakness', label: 'Muscle Weakness' },
  { key: 'stiff_neck', label: 'Stiff Neck' },
  { key: 'swelling_joints', label: 'Swelling Joints' },
  { key: 'movement_stiffness', label: 'Movement Stiffness' },
  { key: 'spinning_movements', label: 'Spinning Movements' },
  { key: 'loss_of_balance', label: 'Loss Of Balance' },
  { key: 'unsteadiness', label: 'Unsteadiness' },
  { key: 'weakness_of_one_body_side', label: 'Weakness Of One Body Side' },
  { key: 'loss_of_smell', label: 'Loss Of Smell' },
  { key: 'bladder_discomfort', label: 'Bladder Discomfort' },
  { key: 'foul_smell_of urine', label: 'Foul Smell Of Urine' },
  { key: 'continuous_feel_of_urine', label: 'Continuous Feel Of Urine' },
  { key: 'passage_of_gases', label: 'Passage Of Gases' },
  { key: 'internal_itching', label: 'Internal Itching' },
  { key: 'toxic_look_(typhos)', label: 'Toxic Look (Typhos)' },
  { key: 'depression', label: 'Depression' },
  { key: 'irritability', label: 'Irritability' },
  { key: 'muscle_pain', label: 'Muscle Pain' },
  { key: 'altered_sensorium', label: 'Altered Sensorium' },
  { key: 'red_spots_over_body', label: 'Red Spots Over Body' },
  { key: 'belly_pain', label: 'Belly Pain' },
  { key: 'abnormal_menstruation', label: 'Abnormal Menstruation' },
  { key: 'dischromic _patches', label: 'Dischromic Patches' },
  { key: 'watering_from_eyes', label: 'Watering From Eyes' },
  { key: 'increased_appetite', label: 'Increased Appetite' },
  { key: 'polyuria', label: 'Polyuria' },
  { key: 'family_history', label: 'Family History' },
  { key: 'mucoid_sputum', label: 'Mucoid Sputum' },
  { key: 'rusty_sputum', label: 'Rusty Sputum' },
  { key: 'lack_of_concentration', label: 'Lack Of Concentration' },
  { key: 'visual_disturbances', label: 'Visual Disturbances' },
  { key: 'receiving_blood_transfusion', label: 'Receiving Blood Transfusion' },
  { key: 'receiving_unsterile_injections', label: 'Receiving Unsterile Injections' },
  { key: 'coma', label: 'Coma' },
  { key: 'stomach_bleeding', label: 'Stomach Bleeding' },
  { key: 'distention_of_abdomen', label: 'Distention Of Abdomen' },
  { key: 'history_of_alcohol_consumption', label: 'History Of Alcohol Consumption' },
  { key: 'blood_in_sputum', label: 'Blood In Sputum' },
  { key: 'prominent_veins_on_calf', label: 'Prominent Veins On Calf' },
  { key: 'palpitations', label: 'Palpitations' },
  { key: 'painful_walking', label: 'Painful Walking' },
  { key: 'pus_filled_pimples', label: 'Pus Filled Pimples' },
  { key: 'blackheads', label: 'Blackheads' },
  { key: 'scurring', label: 'Scurring' },
  { key: 'skin_peeling', label: 'Skin Peeling' },
  { key: 'silver_like_dusting', label: 'Silver Like Dusting' },
  { key: 'small_dents_in_nails', label: 'Small Dents In Nails' },
  { key: 'inflammatory_nails', label: 'Inflammatory Nails' },
  { key: 'blister', label: 'Blister' },
  { key: 'red_sore_around_nose', label: 'Red Sore Around Nose' },
  { key: 'yellow_crust_ooze', label: 'Yellow Crust Ooze' },
];

const SYMPTOM_PRESETS = [
  {
    id: 'fungal',
    label: 'Skin & Rash',
    symptoms: ['itching', 'skin_rash', 'nodal_skin_eruptions', 'dischromic _patches'],
  },
  {
    id: 'flu',
    label: 'Fever & Respiratory',
    symptoms: ['high_fever', 'cough', 'chills', 'throat_irritation', 'runny_nose'],
  },
  {
    id: 'jaundice',
    label: 'Jaundice / Hepatic',
    symptoms: ['yellowish_skin', 'dark_urine', 'yellowing_of_eyes', 'loss_of_appetite', 'fatigue'],
  },
  {
    id: 'migraine',
    label: 'Headache & Neuro',
    symptoms: ['headache', 'nausea', 'visual_disturbances', 'blurred_and_distorted_vision', 'irritability'],
  },
];

// Dedicated clinical disease modules matching trained backend .pkl artifacts
const CLINICAL_MODULES = {
  diabetes_pima: {
    id: 'diabetes_pima',
    tabLabel: 'Diabetes',
    title: 'Type 2 Diabetes Risk Prediction',
    subtitle: 'Enter patient metabolic and blood glucose clinical parameters (Pima Indian clinical cohort).',
    icon: Droplet,
    fields: [
      { key: 'Glucose', label: 'Plasma Glucose', unit: 'mg/dL', type: 'number', min: 40, max: 400, step: '1' },
      { key: 'BloodPressure', label: 'Diastolic Blood Pressure', unit: 'mm Hg', type: 'number', min: 30, max: 180, step: '1' },
      { key: 'BMI', label: 'Body Mass Index (BMI)', unit: 'kg/m²', type: 'number', min: 10, max: 70, step: '0.1' },
      { key: 'Insulin', label: '2-Hour Serum Insulin', unit: 'mu U/ml', type: 'number', min: 0, max: 900, step: '1' },
      { key: 'SkinThickness', label: 'Triceps Skin Fold Thickness', unit: 'mm', type: 'number', min: 0, max: 100, step: '1' },
      { key: 'Pregnancies', label: 'Pregnancies', unit: 'count', type: 'number', min: 0, max: 20, step: '1' },
      { key: 'DiabetesPedigreeFunction', label: 'Diabetes Pedigree Function', unit: 'score', type: 'number', min: 0, max: 3, step: '0.01' },
      { key: 'Age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, step: '1' },
    ],
    presets: [
      {
        label: 'Healthy Baseline',
        tone: 'slate',
        values: { Pregnancies: 1, Glucose: 85, BloodPressure: 66, SkinThickness: 20, Insulin: 60, BMI: 22.5, DiabetesPedigreeFunction: 0.25, Age: 24 },
      },
      {
        label: 'High-Risk Sample',
        tone: 'rose',
        values: { Pregnancies: 6, Glucose: 185, BloodPressure: 85, SkinThickness: 35, Insulin: 200, BMI: 38.0, DiabetesPedigreeFunction: 0.85, Age: 55 },
      },
    ],
  },
  heart: {
    id: 'heart',
    tabLabel: 'Heart Disease',
    title: 'Cardiovascular Heart Disease Risk',
    subtitle: 'Enter resting blood pressure, serum cholesterol, ECG, and exercise heart rate indicators.',
    icon: Heart,
    fields: [
      { key: 'age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, step: '1' },
      {
        key: 'sex',
        label: 'Biological Sex',
        type: 'select',
        options: [
          { value: 1, label: 'Male' },
          { value: 0, label: 'Female' },
        ],
      },
      { key: 'trestbps', label: 'Resting Blood Pressure', unit: 'mm Hg', type: 'number', min: 70, max: 240, step: '1' },
      { key: 'chol', label: 'Serum Cholesterol', unit: 'mg/dL', type: 'number', min: 80, max: 600, step: '1' },
      {
        key: 'fbs',
        label: 'Fasting Blood Sugar > 120 mg/dL',
        type: 'select',
        options: [
          { value: 0, label: 'No (<= 120 mg/dL)' },
          { value: 1, label: 'Yes (> 120 mg/dL)' },
        ],
      },
      {
        key: 'restecg',
        label: 'Resting ECG Result',
        type: 'select',
        options: [
          { value: 0, label: '0 — Normal' },
          { value: 1, label: '1 — ST-T Wave Abnormality' },
          { value: 2, label: '2 — Left Ventricular Hypertrophy' },
        ],
      },
      { key: 'thalach', label: 'Max Heart Rate Achieved', unit: 'bpm', type: 'number', min: 60, max: 220, step: '1' },
    ],
    presets: [
      {
        label: 'Low-Risk Profile',
        tone: 'slate',
        values: { age: 52, sex: 1, trestbps: 125, chol: 212, fbs: 0, restecg: 1, thalach: 168 },
      },
      {
        label: 'Elevated Cardiac Risk',
        tone: 'rose',
        values: { age: 58, sex: 0, trestbps: 100, chol: 248, fbs: 0, restecg: 0, thalach: 122 },
      },
    ],
  },
  liver: {
    id: 'liver',
    tabLabel: 'Liver Disease',
    title: 'Liver Function & Hepatic Risk Prediction',
    subtitle: 'Enter Liver Function Test (LFT) bilirubin, transaminases, alkaline phosphatase, and serum protein markers.',
    icon: FlaskConical,
    fields: [
      { key: 'Age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, step: '1' },
      { key: 'Total_Bilirubin', label: 'Total Bilirubin', unit: 'mg/dL', type: 'number', min: 0.1, max: 80, step: '0.1' },
      { key: 'Direct_Bilirubin', label: 'Direct Bilirubin', unit: 'mg/dL', type: 'number', min: 0.1, max: 40, step: '0.1' },
      { key: 'Alkaline_Phosphotase', label: 'Alkaline Phosphatase (ALP)', unit: 'IU/L', type: 'number', min: 20, max: 2500, step: '1' },
      { key: 'Alamine_Aminotransferase', label: 'ALT / SGPT', unit: 'IU/L', type: 'number', min: 1, max: 2000, step: '1' },
      { key: 'Aspartate_Aminotransferase', label: 'AST / SGOT', unit: 'IU/L', type: 'number', min: 1, max: 3000, step: '1' },
      { key: 'Total_Protiens', label: 'Total Proteins', unit: 'g/dL', type: 'number', min: 2, max: 12, step: '0.1' },
      { key: 'Albumin', label: 'Serum Albumin', unit: 'g/dL', type: 'number', min: 0.5, max: 8, step: '0.1' },
      { key: 'Albumin_and_Globulin_Ratio', label: 'Albumin / Globulin Ratio', unit: 'ratio', type: 'number', min: 0.1, max: 4, step: '0.05' },
    ],
    presets: [
      {
        label: 'Normal LFT Baseline',
        tone: 'slate',
        values: { Age: 64, Total_Bilirubin: 0.9, Direct_Bilirubin: 0.3, Alkaline_Phosphotase: 310, Alamine_Aminotransferase: 61, Aspartate_Aminotransferase: 58, Total_Protiens: 7.0, Albumin: 3.4, Albumin_and_Globulin_Ratio: 0.9 },
      },
      {
        label: 'Elevated Hepatic Enzymes',
        tone: 'rose',
        values: { Age: 58, Total_Bilirubin: 10.9, Direct_Bilirubin: 5.5, Alkaline_Phosphotase: 699, Alamine_Aminotransferase: 110, Aspartate_Aminotransferase: 145, Total_Protiens: 6.0, Albumin: 2.6, Albumin_and_Globulin_Ratio: 0.7 },
      },
    ],
  },
  ckd: {
    id: 'ckd',
    tabLabel: 'Kidney (CKD)',
    title: 'Chronic Kidney Disease (CKD) Risk',
    subtitle: 'Enter renal urine markers, electrolytes, blood pressure, and blood count values.',
    icon: Activity,
    fields: [
      { key: 'age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, step: '1' },
      { key: 'bp', label: 'Blood Pressure (Diastolic)', unit: 'mm Hg', type: 'number', min: 40, max: 200, step: '1' },
      {
        key: 'sg',
        label: 'Urine Specific Gravity',
        type: 'select',
        options: [
          { value: 1.005, label: '1.005 (Low)' },
          { value: 1.010, label: '1.010' },
          { value: 1.015, label: '1.015' },
          { value: 1.020, label: '1.020 (Normal)' },
          { value: 1.025, label: '1.025 (Concentrated)' },
        ],
      },
      {
        key: 'al',
        label: 'Urine Albumin Grade',
        type: 'select',
        options: [
          { value: 0, label: '0 — Normal' },
          { value: 1, label: '1 — Trace' },
          { value: 2, label: '2 — Mild' },
          { value: 3, label: '3 — Moderate' },
          { value: 4, label: '4 — High' },
          { value: 5, label: '5 — Severe' },
        ],
      },
      {
        key: 'su',
        label: 'Urine Sugar Grade',
        type: 'select',
        options: [
          { value: 0, label: '0 — Normal' },
          { value: 1, label: '1 — Trace' },
          { value: 2, label: '2 — Mild' },
          { value: 3, label: '3 — Moderate' },
          { value: 4, label: '4 — High' },
          { value: 5, label: '5 — Severe' },
        ],
      },
      { key: 'sod', label: 'Serum Sodium', unit: 'mEq/L', type: 'number', min: 90, max: 180, step: '1' },
      { key: 'pot', label: 'Serum Potassium', unit: 'mEq/L', type: 'number', min: 2.0, max: 10.0, step: '0.1' },
      { key: 'hemo', label: 'Hemoglobin', unit: 'g/dL', type: 'number', min: 3, max: 22, step: '0.1' },
      { key: 'pcv', label: 'Packed Cell Volume (PCV)', unit: '%', type: 'number', min: 10, max: 65, step: '1' },
    ],
    presets: [
      {
        label: 'Healthy Renal Panel',
        tone: 'slate',
        values: { age: 34, bp: 70, sg: 1.020, al: 0, su: 0, sod: 140, pot: 4.2, hemo: 14.8, pcv: 44 },
      },
      {
        label: 'CKD Risk Sample',
        tone: 'rose',
        values: { age: 62, bp: 90, sg: 1.010, al: 3, su: 2, sod: 125, pot: 5.6, hemo: 9.2, pcv: 29 },
      },
    ],
  },
  thyroid: {
    id: 'thyroid',
    tabLabel: 'Thyroid',
    title: 'Thyroid Dysfunction Classification (4-Class)',
    subtitle: 'Enter thyroid hormone panel indicators to classify Normal, Hypothyroid, Hyperthyroid, or Subclinical dysfunction.',
    icon: Thermometer,
    fields: [
      { key: 'TT4', label: 'Free Thyroxine Index / TT4', unit: 'nmol/L', type: 'number', min: 5, max: 400, step: '0.5' },
      { key: 'query_hyperthyroid', label: 'TSH / Hyperthyroid Marker', unit: 'mIU/L', type: 'number', min: 0, max: 300, step: '0.01' },
      { key: 'goitre', label: 'T3 / Goitre Indicator', unit: 'nmol/L', type: 'number', min: 0, max: 20, step: '0.1' },
      { key: 'hypopituitary', label: 'Total T4 / Pituitary Level', unit: 'nmol/L', type: 'number', min: 5, max: 400, step: '0.5' },
    ],
    presets: [
      {
        label: 'Euthyroid (Normal)',
        tone: 'slate',
        values: { TT4: 109.0, query_hyperthyroid: 1.3, goitre: 2.5, hypopituitary: 125.0 },
      },
      {
        label: 'Hyperthyroid Sample',
        tone: 'rose',
        values: { TT4: 180.0, query_hyperthyroid: 0.005, goitre: 2.6, hypopituitary: 160.0 },
      },
      {
        label: 'Subclinical Sample',
        tone: 'amber',
        values: { TT4: 72.0, query_hyperthyroid: 143.0, goitre: 0.7, hypopituitary: 73.0 },
      },
    ],
  },
  vitamin_deficiency: {
    id: 'vitamin_deficiency',
    tabLabel: 'Vitamin Deficiency',
    title: 'Vitamin & Nutritional Deficiency Screen',
    subtitle: 'Combine nutritional lab levels and clinical deficiency symptoms across Anemia, Night Blindness, Rickets/Osteomalacia, and Scurvy.',
    icon: Pill,
    fields: [
      { key: 'age', label: 'Age', unit: 'years', type: 'number', min: 1, max: 120, step: '1' },
      { key: 'bmi', label: 'Body Mass Index (BMI)', unit: 'kg/m²', type: 'number', min: 10, max: 65, step: '0.1' },
      { key: 'hemoglobin_g_dl', label: 'Hemoglobin', unit: 'g/dL', type: 'number', min: 3, max: 22, step: '0.1' },
      { key: 'serum_vitamin_d_ng_ml', label: 'Serum Vitamin D', unit: 'ng/mL', type: 'number', min: 1, max: 150, step: '0.5' },
      { key: 'serum_vitamin_b12_pg_ml', label: 'Serum Vitamin B12', unit: 'pg/mL', type: 'number', min: 20, max: 1500, step: '1' },
      { key: 'serum_folate_ng_ml', label: 'Serum Folate', unit: 'ng/mL', type: 'number', min: 1, max: 50, step: '0.5' },
      { key: 'vitamin_a_percent_rda', label: 'Vitamin A Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'vitamin_c_percent_rda', label: 'Vitamin C Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'vitamin_d_percent_rda', label: 'Vitamin D Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'vitamin_e_percent_rda', label: 'Vitamin E Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'vitamin_b12_percent_rda', label: 'Vitamin B12 Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'folate_percent_rda', label: 'Folate Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'calcium_percent_rda', label: 'Calcium Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
      { key: 'iron_percent_rda', label: 'Iron Intake', unit: '% RDA', type: 'number', min: 0, max: 300, step: '1' },
    ],
    symptomFlags: [
      { key: 'has_fatigue', label: 'Chronic Fatigue' },
      { key: 'has_pale_skin', label: 'Pale Skin / Pallor' },
      { key: 'has_night_blindness', label: 'Night Blindness' },
      { key: 'has_bleeding_gums', label: 'Bleeding Gums' },
      { key: 'has_bone_pain', label: 'Bone Pain' },
      { key: 'has_muscle_weakness', label: 'Muscle Weakness' },
      { key: 'has_numbness_tingling', label: 'Numbness / Tingling' },
      { key: 'has_memory_problems', label: 'Memory Problems' },
      { key: 'has_dry_skin', label: 'Dry Skin' },
    ],
    presets: [
      {
        label: 'Balanced Nutrition',
        tone: 'slate',
        values: {
          age: 30, bmi: 22.5, hemoglobin_g_dl: 14.2, serum_vitamin_d_ng_ml: 38, serum_vitamin_b12_pg_ml: 450, serum_folate_ng_ml: 14,
          vitamin_a_percent_rda: 110, vitamin_c_percent_rda: 120, vitamin_d_percent_rda: 110, vitamin_e_percent_rda: 105,
          vitamin_b12_percent_rda: 115, folate_percent_rda: 120, calcium_percent_rda: 105, iron_percent_rda: 105,
          has_night_blindness: 0, has_fatigue: 0, has_bleeding_gums: 0, has_bone_pain: 0, has_muscle_weakness: 0,
          has_numbness_tingling: 0, has_memory_problems: 0, has_pale_skin: 0, has_dry_skin: 0,
        },
      },
      {
        label: 'Deficiency Risk Sample',
        tone: 'rose',
        values: {
          age: 45, bmi: 26.0, hemoglobin_g_dl: 11.2, serum_vitamin_d_ng_ml: 9.0, serum_vitamin_b12_pg_ml: 180, serum_folate_ng_ml: 5.0,
          vitamin_a_percent_rda: 85, vitamin_c_percent_rda: 60, vitamin_d_percent_rda: 25, vitamin_e_percent_rda: 80,
          vitamin_b12_percent_rda: 50, folate_percent_rda: 55, calcium_percent_rda: 45, iron_percent_rda: 65,
          has_night_blindness: 0, has_fatigue: 1, has_bleeding_gums: 0, has_bone_pain: 1, has_muscle_weakness: 1,
          has_numbness_tingling: 0, has_memory_problems: 0, has_pale_skin: 1, has_dry_skin: 0,
        },
      },
    ],
  },
};

const TAB_ORDER = [
  { id: 'symptoms', label: 'Disease Prediction (Symptoms)', icon: Stethoscope },
  { id: 'diabetes_pima', label: 'Diabetes', icon: Droplet },
  { id: 'heart', label: 'Heart Disease', icon: Heart },
  { id: 'liver', label: 'Liver Disease', icon: FlaskConical },
  { id: 'ckd', label: 'Kidney (CKD)', icon: Activity },
  { id: 'thyroid', label: 'Thyroid', icon: Thermometer },
  { id: 'vitamin_deficiency', label: 'Vitamin Deficiency', icon: Pill },
];

function buildInitialModuleForms() {
  const state = {};
  Object.entries(CLINICAL_MODULES).forEach(([key, mod]) => {
    state[key] = { ...mod.presets[0].values };
  });
  return state;
}

function getRiskStyles(percentage, isNormalBaseline = false) {
  if (isNormalBaseline && percentage < 30) {
    return {
      label: 'Low Risk',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-600',
      icon: CheckCircle2,
    };
  }
  if (percentage >= 65) {
    return {
      label: 'High Risk',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      barClass: 'bg-rose-500',
      textClass: 'text-rose-600',
      icon: AlertTriangle,
    };
  }
  if (percentage >= 30) {
    return {
      label: 'Moderate Risk',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-600',
      icon: AlertCircle,
    };
  }
  return {
    label: 'Low Risk',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-600',
    icon: CheckCircle2,
  };
}

export default function Predict() {
  const [activeTab, setActiveTab] = useState('symptoms');

  // Symptom dropdown state
  const [symptomCatalog, setSymptomCatalog] = useState(FALLBACK_SYMPTOM_CATALOG);
  const [selectedSymptoms, setSelectedSymptoms] = useState(['itching', 'skin_rash', 'nodal_skin_eruptions']);
  const [symptomSearch, setSymptomSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Per-disease form values & results
  const [moduleForms, setModuleForms] = useState(buildInitialModuleForms);
  const [symptomResult, setSymptomResult] = useState(null);
  const [moduleResults, setModuleResults] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  // Load live symptom catalog when authenticated; silently keep fallback catalog otherwise
  useEffect(() => {
    let active = true;
    predictionService
      .getSymptomCatalog()
      .then((res) => {
        if (active && res && Array.isArray(res.symptoms) && res.symptoms.length > 0) {
          setSymptomCatalog(res.symptoms);
        }
      })
      .catch(() => {
        // Fallback catalog already covers all 131 canonical symptoms
      });
    return () => {
      active = false;
    };
  }, []);

  // Close symptom dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const symptomLabelMap = useMemo(() => {
    const map = {};
    symptomCatalog.forEach((s) => {
      map[s.key] = s.label;
    });
    return map;
  }, [symptomCatalog]);

  const filteredSymptoms = useMemo(() => {
    const q = symptomSearch.trim().toLowerCase();
    if (!q) return symptomCatalog;
    return symptomCatalog.filter(
      (s) => s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)
    );
  }, [symptomCatalog, symptomSearch]);

  const toggleSymptom = (key) => {
    setSelectedSymptoms((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
    setServerError('');
  };

  const handleFieldChange = (moduleId, fieldKey, value) => {
    setModuleForms((prev) => ({
      ...prev,
      [moduleId]: {
        ...prev[moduleId],
        [fieldKey]: value === '' ? '' : Number(value),
      },
    }));
    setServerError('');
  };

  const handleFlagToggle = (moduleId, flagKey) => {
    setModuleForms((prev) => ({
      ...prev,
      [moduleId]: {
        ...prev[moduleId],
        [flagKey]: prev[moduleId][flagKey] ? 0 : 1,
      },
    }));
    setServerError('');
  };

  const applyModulePreset = (moduleId, presetValues) => {
    setModuleForms((prev) => ({
      ...prev,
      [moduleId]: { ...presetValues },
    }));
    setServerError('');
  };

  const handleResetActive = () => {
    setServerError('');
    if (activeTab === 'symptoms') {
      setSelectedSymptoms([]);
      setSymptomResult(null);
      setSymptomSearch('');
    } else {
      const mod = CLINICAL_MODULES[activeTab];
      setModuleForms((prev) => ({
        ...prev,
        [activeTab]: { ...mod.presets[0].values },
      }));
      setModuleResults((prev) => {
        const next = { ...prev };
        delete next[activeTab];
        return next;
      });
    }
  };

  const handleRunSymptomPrediction = async (e) => {
    e.preventDefault();
    if (selectedSymptoms.length === 0) {
      setServerError('Please select at least one symptom from the dropdown menu.');
      return;
    }

    setIsSubmitting(true);
    setServerError('');
    try {
      const res = await predictionService.predictSymptoms(selectedSymptoms, 5);
      setSymptomResult(res);
      setDropdownOpen(false);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setServerError('Authentication Required: Please sign in through the AURA Access Portal to run clinical predictions.');
      } else if (err.status === 503) {
        setServerError('AI Prediction Service Offline: The ML microservice on port 8001 is unreachable.');
      } else {
        setServerError(err.message || 'Unable to run symptom-based disease prediction.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRunModulePrediction = async (e) => {
    e.preventDefault();
    const mod = CLINICAL_MODULES[activeTab];
    const values = moduleForms[activeTab];

    for (const field of mod.fields) {
      if (values[field.key] === '' || values[field.key] === null || Number.isNaN(Number(values[field.key]))) {
        setServerError(`Please enter a valid numeric value for "${field.label}".`);
        return;
      }
    }

    const numericInputs = {};
    Object.entries(values).forEach(([k, v]) => {
      numericInputs[k] = Number(v);
    });

    setIsSubmitting(true);
    setServerError('');
    try {
      const res = await predictionService.predict(activeTab, numericInputs);
      setModuleResults((prev) => ({ ...prev, [activeTab]: res }));
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setServerError('Authentication Required: Please sign in through the AURA Access Portal to run clinical predictions.');
      } else if (err.status === 503) {
        setServerError('AI Prediction Service Offline: The ML microservice on port 8001 is unreachable.');
      } else {
        setServerError(err.message || `Failed to run ${mod.tabLabel} prediction.`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeModule = activeTab !== 'symptoms' ? CLINICAL_MODULES[activeTab] : null;
  const activeModuleResult = activeTab !== 'symptoms' ? moduleResults[activeTab] : null;

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-800 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* Header Banner */}
        <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/80 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 bg-indigo-50/60 rounded-full blur-3xl pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                <Stethoscope className="w-3.5 h-3.5 text-indigo-600" />
                <span>AURA Clinical Decision Support</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                AI Disease Prediction & Clinical Risk Portal
              </h1>
              <p className="text-sm text-slate-500 max-w-3xl leading-relaxed">
                Select symptoms directly in the <strong className="text-slate-700">Disease Prediction</strong> tab for ML-based symptom screening with probabilities, descriptions, and precautions—or switch to a dedicated clinical model tab to enter disease-specific laboratory records.
              </p>
            </div>
          </div>
        </div>

        {/* Disease Menu Tabs */}
        <div className="bg-white rounded-2xl p-2 border border-slate-200/80 shadow-sm overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {TAB_ORDER.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setServerError('');
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Server / Validation Error Banner */}
        {serverError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">{serverError}</p>
              {serverError.includes('Authentication') && (
                <Link
                  to="/access"
                  className="inline-flex items-center gap-1 mt-2 font-bold text-rose-800 underline hover:text-rose-900"
                >
                  Go to Login Portal <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* TAB 1: SYMPTOM-BASED DISEASE PREDICTION */}
        {activeTab === 'symptoms' && (
          <div className="space-y-6">
            <form
              onSubmit={handleRunSymptomPrediction}
              className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Symptom-Based Disease Prediction
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Add patient symptoms from the dropdown menu ({symptomCatalog.length} clinical symptoms across 41 conditions).
                  </p>
                </div>

                {/* Symptom Demo Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-400">Sample Presets:</span>
                  {SYMPTOM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedSymptoms(preset.symptoms);
                        setServerError('');
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 text-xs font-medium text-slate-700 transition-all cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Searchable Multi-Select Symptom Dropdown */}
              <div ref={dropdownRef} className="relative">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Select Patient Symptoms ({selectedSymptoms.length} selected)
                </label>

                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 hover:border-indigo-300 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 text-sm text-slate-600">
                    <Search className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>
                      {selectedSymptoms.length > 0
                        ? 'Click to search and add or remove symptoms...'
                        : 'Open dropdown to select patient symptoms...'}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {dropdownOpen && (
                  <div className="absolute z-30 mt-2 w-full bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                    <div className="p-3 border-b border-slate-100 bg-slate-50/80 flex items-center gap-2">
                      <Search className="w-4 h-4 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={symptomSearch}
                        onChange={(e) => setSymptomSearch(e.target.value)}
                        placeholder="Type a symptom name (e.g., fever, cough, rash, headache, itching)..."
                        className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
                        autoFocus
                      />
                      {symptomSearch && (
                        <button
                          type="button"
                          onClick={() => setSymptomSearch('')}
                          className="text-xs text-slate-400 hover:text-slate-600"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-50 p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {filteredSymptoms.length > 0 ? (
                        filteredSymptoms.map((sym) => {
                          const isSelected = selectedSymptoms.includes(sym.key);
                          return (
                            <button
                              key={sym.key}
                              type="button"
                              onClick={() => toggleSymptom(sym.key)}
                              className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-left transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                              }`}
                            >
                              <span className="truncate">{sym.label}</span>
                              {isSelected && <Check className="w-4 h-4 text-indigo-600 shrink-0 ml-2" />}
                            </button>
                          );
                        })
                      ) : (
                        <div className="col-span-full py-6 text-center text-xs text-slate-400">
                          No matching symptoms found for "{symptomSearch}".
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>{selectedSymptoms.length} symptoms selected</span>
                      <button
                        type="button"
                        onClick={() => setDropdownOpen(false)}
                        className="font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}

                {/* Selected Symptom Chips */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedSymptoms.length > 0 ? (
                    selectedSymptoms.map((key) => (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        <span>{symptomLabelMap[key] || key.replace(/_/g, ' ')}</span>
                        <button
                          type="button"
                          onClick={() => toggleSymptom(key)}
                          aria-label={`Remove ${symptomLabelMap[key] || key}`}
                          className="rounded-full p-0.5 hover:bg-indigo-200/70 text-indigo-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      No symptoms selected yet. Open the dropdown above or click a sample preset.
                    </p>
                  )}
                </div>
              </div>

              {/* Action Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleResetActive}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-sm font-medium transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>Clear Symptoms</span>
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || selectedSymptoms.length === 0}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-200 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Running Symptom ML Model...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-indigo-200" />
                      <span>Predict Disease from Symptoms</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Symptom Prediction Results */}
            {symptomResult && symptomResult.top_prediction && (
              <div className="space-y-6">
                {/* Top Match Highlight Card */}
                {(() => {
                  const top = symptomResult.top_prediction;
                  const pct = Math.round(top.probability);
                  const style = getRiskStyles(pct);
                  const Icon = style.icon;
                  return (
                    <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/90 shadow-sm space-y-6">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${style.badgeClass}`}>
                              <Icon className="w-3.5 h-3.5" />
                              <span>{top.risk_level} Likelihood</span>
                            </span>
                            <span className="text-xs font-medium text-slate-400">
                              Based on {symptomResult.symptom_count} selected symptom{symptomResult.symptom_count === 1 ? '' : 's'}
                            </span>
                          </div>
                          <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900">
                            {top.disease}
                          </h3>
                        </div>

                        <div className="text-left md:text-right shrink-0">
                          <span className={`text-3xl md:text-4xl font-black ${style.textClass}`}>
                            {top.probability.toFixed(1)}%
                          </span>
                          <span className="block text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                            ML Probability
                          </span>
                        </div>
                      </div>

                      <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${style.barClass}`}
                          style={{ width: `${Math.max(pct, 4)}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70 space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Clinical Description
                          </h4>
                          <p className="text-sm text-slate-600 leading-relaxed">
                            {top.description}
                          </p>
                        </div>

                        <div className="bg-emerald-50/50 rounded-2xl p-5 border border-emerald-200/70 space-y-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                              Recommended Precautions
                            </h4>
                          </div>
                          <ul className="space-y-1.5 text-sm text-slate-700">
                            {top.precautions?.map((prec, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                                <span>{prec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Differential Matches */}
                {symptomResult.predictions && symptomResult.predictions.length > 1 && (
                  <div className="space-y-3">
                    <h3 className="text-base font-bold text-slate-900">
                      Other Possible Conditions (Top ML Differentials)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {symptomResult.predictions.slice(1).map((item, idx) => {
                        const pct = Math.round(item.probability);
                        const style = getRiskStyles(pct);
                        return (
                          <div
                            key={item.disease || idx}
                            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <span className="text-[11px] font-semibold text-slate-400">
                                  #{idx + 2} Differential
                                </span>
                                <h4 className="text-base font-bold text-slate-900">{item.disease}</h4>
                              </div>
                              <span className={`text-lg font-extrabold ${style.textClass}`}>
                                {item.probability.toFixed(1)}%
                              </span>
                            </div>

                            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${style.barClass}`}
                                style={{ width: `${Math.max(pct, 3)}%` }}
                              />
                            </div>

                            <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                              {item.description}
                            </p>

                            {item.precautions && item.precautions.length > 0 && (
                              <div className="pt-2 border-t border-slate-100">
                                <span className="text-[11px] font-bold text-slate-700 block mb-1">
                                  Precautions:
                                </span>
                                <p className="text-xs text-slate-500">
                                  {item.precautions.join(' • ')}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl p-4 bg-slate-100/80 border border-slate-200 text-xs text-slate-500 leading-relaxed flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>{symptomResult.disclaimer}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TABS 2-7: SPECIFIC CLINICAL / LAB DISEASE MODELS */}
        {activeModule && (
          <div className="space-y-6">
            <form
              onSubmit={handleRunModulePrediction}
              className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 space-y-6"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    {activeModule.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    {activeModule.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-400">Quick Presets:</span>
                  {activeModule.presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyModulePreset(activeTab, preset.values)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                        preset.tone === 'rose'
                          ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-rose-700'
                          : preset.tone === 'amber'
                          ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-100/80 text-amber-700'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Numeric / Select Clinical Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {activeModule.fields.map((field) => {
                  const val = moduleForms[activeTab]?.[field.key] ?? '';
                  return (
                    <div key={field.key}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {field.label}{' '}
                        {field.unit && (
                          <span className="text-slate-400 font-normal">({field.unit})</span>
                        )}
                      </label>
                      {field.type === 'select' ? (
                        <select
                          value={val}
                          onChange={(e) => handleFieldChange(activeTab, field.key, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                        >
                          {field.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="number"
                          min={field.min}
                          max={field.max}
                          step={field.step || 'any'}
                          required
                          value={val}
                          onChange={(e) => handleFieldChange(activeTab, field.key, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Optional Symptom Checkboxes (Vitamin Deficiency model) */}
              {activeModule.symptomFlags && (
                <div className="pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                    Observed Clinical Symptoms
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeModule.symptomFlags.map((flag) => {
                      const checked = Boolean(moduleForms[activeTab]?.[flag.key]);
                      return (
                        <label
                          key={flag.key}
                          className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                            checked
                              ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm'
                              : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleFlagToggle(activeTab, flag.key)}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          <span className="text-sm font-semibold select-none">{flag.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleResetActive}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-sm font-medium transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>Reset Values</span>
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-200 disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Running {activeModule.tabLabel} Model...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-indigo-200" />
                      <span>Run {activeModule.tabLabel} Prediction</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Clinical Model Result Card */}
            {activeModuleResult && (
              <div className="space-y-4">
                {(() => {
                  const riskPct = Math.round(activeModuleResult.risk_percentage ?? 0);
                  const isNormalOutcome =
                    activeModuleResult.prediction === 'Normal' ||
                    activeModuleResult.prediction === 'Healthy' ||
                    activeModuleResult.prediction === 'Negative';
                  const style = getRiskStyles(riskPct, isNormalOutcome);
                  const Icon = style.icon;

                  return (
                    <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/90 shadow-sm space-y-6">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${style.badgeClass}`}>
                              <Icon className="w-3.5 h-3.5" />
                              <span>{style.label}</span>
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                              Outcome: {activeModuleResult.prediction}
                            </span>
                          </div>
                          <h3 className="text-2xl font-extrabold text-slate-900">
                            {activeModule.title}
                          </h3>
                        </div>

                        <div className="text-left md:text-right shrink-0">
                          <span className={`text-3xl md:text-4xl font-black ${style.textClass}`}>
                            {Number(activeModuleResult.risk_percentage ?? 0).toFixed(1)}%
                          </span>
                          <span className="block text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                            Risk Probability
                          </span>
                          {activeModuleResult.confidence_percentage != null && (
                            <span className="block text-xs text-slate-500 mt-0.5">
                              Model Confidence: {Number(activeModuleResult.confidence_percentage).toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Risk Bar */}
                      <div className="space-y-1.5">
                        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${style.barClass}`}
                            style={{ width: `${Math.max(riskPct, 4)}%` }}
                          />
                        </div>
                      </div>

                      {/* Class Probabilities Breakdown */}
                      {activeModuleResult.class_probabilities && (
                        <div className="bg-slate-50/70 rounded-2xl p-4 border border-slate-200/70 space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Class Probability Distribution
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {Object.entries(activeModuleResult.class_probabilities).map(([cls, prob]) => (
                              <div
                                key={cls}
                                className="bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 flex items-center justify-between text-xs"
                              >
                                <span className="font-semibold text-slate-700">{cls}</span>
                                <span className="font-bold text-indigo-600">{Number(prob).toFixed(1)}%</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Description & Precautions */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-200/70 space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Clinical Description
                          </h4>
                          <p className="text-sm text-slate-600 leading-relaxed">
                            {activeModuleResult.description}
                          </p>
                        </div>

                        <div className="bg-emerald-50/50 rounded-2xl p-5 border border-emerald-200/70 space-y-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                              Recommended Precautions
                            </h4>
                          </div>
                          <ul className="space-y-1.5 text-sm text-slate-700">
                            {activeModuleResult.precautions?.map((prec, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                                <span>{prec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-2xl p-4 bg-slate-100/80 border border-slate-200 text-xs text-slate-500 leading-relaxed flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>{activeModuleResult.disclaimer}</span>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
