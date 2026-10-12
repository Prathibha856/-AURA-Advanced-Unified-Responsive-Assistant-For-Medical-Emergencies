import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import predictionService from '../services/predictionService';
import { SYMPTOM_CATEGORIES } from '../data/mockData';
import {
  Activity,
  Search,
  Check,
  X,
  Sparkles,
  ShieldAlert,
  Sliders,
  ChevronRight,
  Info,
  Clock,
  User,
  HeartPulse,
  RotateCcw,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  FlaskConical,
  Heart,
  Droplet
} from 'lucide-react';

function Predict() {
  const navigate = useNavigate();

  // Mode: 'diabetes' (Real ML), 'heart' (Real ML), 'symptoms' (General Triage)
  const [assessmentType, setAssessmentType] = useState('diabetes');

  // Backend connection status
  const [apiConnected, setApiConnected] = useState(null);
  const [checkingApi, setCheckingApi] = useState(true);

  // General Symptoms State
  const [symptomsList, setSymptomsList] = useState([]);
  const [loadingSymptoms, setLoadingSymptoms] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [ageRange, setAgeRange] = useState('18-30');
  const [biologicalSex, setBiologicalSex] = useState('Female');
  const [duration, setDuration] = useState('1-3 days');
  const [severity, setSeverity] = useState('Moderate');

  // Real ML: Diabetes (Pima) Form State
  const [diabetesForm, setDiabetesForm] = useState({
    Pregnancies: 1,
    Glucose: 120,
    BloodPressure: 70,
    SkinThickness: 20,
    Insulin: 79,
    BMI: 25.5,
    DiabetesPedigreeFunction: 0.35,
    Age: 33,
  });

  // Real ML: Heart Disease Form State
  const [heartForm, setHeartForm] = useState({
    age: 55,
    sex: 1, // 1 = Male, 0 = Female
    trestbps: 130,
    chol: 240,
    fbs: 0, // 0 = False, 1 = True
    restecg: 1, // 0 = Normal, 1 = ST-T wave, 2 = LVH
    thalach: 150,
  });

  // Loading, Errors, and Result State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [serverError, setServerError] = useState('');
  const [realResult, setRealResult] = useState(null);

  // Check API Health on Mount
  useEffect(() => {
    async function checkHealth() {
      try {
        setCheckingApi(true);
        const res = await predictionService.checkApiHealth();
        if (res && res.status === 'UP') {
          setApiConnected(true);
        } else {
          setApiConnected(false);
        }
      } catch {
        setApiConnected(false);
      } finally {
        setCheckingApi(false);
      }
    }
    checkHealth();
  }, []);

  // Fetch symptom master list for symptoms tab
  useEffect(() => {
    async function fetchSymptoms() {
      try {
        const data = await predictionService.getSymptoms();
        setSymptomsList(data);
      } catch (err) {
        console.error('Failed to load symptoms list', err);
      } finally {
        setLoadingSymptoms(false);
      }
    }
    fetchSymptoms();
  }, []);

  // Toggle Symptom
  const toggleSymptom = (symptomName) => {
    if (selectedSymptoms.includes(symptomName)) {
      setSelectedSymptoms(selectedSymptoms.filter((s) => s !== symptomName));
    } else {
      setSelectedSymptoms([...selectedSymptoms, symptomName]);
    }
  };

  const handleClearAll = () => {
    setSelectedSymptoms([]);
  };

  const filteredSymptoms = symptomsList.filter((s) => {
    const matchesQuery =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || s.category === selectedCategory;
    return matchesQuery && matchesCategory;
  });

  // Quick Preset Handlers
  const handleLoadDiabetesPreset = (presetType) => {
    setValidationError('');
    setServerError('');
    setRealResult(null);
    if (presetType === 'low-risk') {
      setDiabetesForm({
        Pregnancies: 1,
        Glucose: 85,
        BloodPressure: 66,
        SkinThickness: 20,
        Insulin: 60,
        BMI: 22.5,
        DiabetesPedigreeFunction: 0.25,
        Age: 24,
      });
    } else {
      setDiabetesForm({
        Pregnancies: 6,
        Glucose: 185,
        BloodPressure: 85,
        SkinThickness: 35,
        Insulin: 200,
        BMI: 38.0,
        DiabetesPedigreeFunction: 0.85,
        Age: 55,
      });
    }
  };

  const handleLoadHeartPreset = (presetType) => {
    setValidationError('');
    setServerError('');
    setRealResult(null);
    if (presetType === 'low-risk') {
      setHeartForm({
        age: 42,
        sex: 0,
        trestbps: 110,
        chol: 180,
        fbs: 0,
        restecg: 0,
        thalach: 175,
      });
    } else {
      setHeartForm({
        age: 62,
        sex: 1,
        trestbps: 155,
        chol: 290,
        fbs: 1,
        restecg: 1,
        thalach: 120,
      });
    }
  };

  // Submit Real ML Prediction
  const handleSubmitPrediction = async () => {
    setValidationError('');
    setServerError('');
    setRealResult(null);

    // Validation
    if (assessmentType === 'diabetes') {
      if (
        diabetesForm.Glucose === '' ||
        diabetesForm.BloodPressure === '' ||
        diabetesForm.BMI === '' ||
        diabetesForm.Age === ''
      ) {
        setValidationError('Please fill in all clinical parameters for Diabetes Risk Assessment.');
        return;
      }
      if (diabetesForm.Glucose < 30 || diabetesForm.Glucose > 400) {
        setValidationError('Glucose must be between 30 and 400 mg/dL.');
        return;
      }
      if (diabetesForm.BMI < 10 || diabetesForm.BMI > 70) {
        setValidationError('BMI must be between 10.0 and 70.0.');
        return;
      }
    } else if (assessmentType === 'heart') {
      if (heartForm.age === '' || heartForm.trestbps === '' || heartForm.chol === '' || heartForm.thalach === '') {
        setValidationError('Please fill in all clinical parameters for Heart Disease Risk Assessment.');
        return;
      }
      if (heartForm.trestbps < 60 || heartForm.trestbps > 250) {
        setValidationError('Resting Blood Pressure must be between 60 and 250 mm Hg.');
        return;
      }
    } else if (assessmentType === 'symptoms') {
      if (selectedSymptoms.length === 0) {
        setValidationError('Please select at least one symptom from the library below.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (assessmentType === 'diabetes') {
        const result = await predictionService.predictDiabetesPima(diabetesForm);
        setRealResult(result);
      } else if (assessmentType === 'heart') {
        const result = await predictionService.predictHeart(heartForm);
        setRealResult(result);
      } else if (assessmentType === 'symptoms') {
        const result = await predictionService.analyzeSymptoms({
          symptoms: selectedSymptoms,
          ageRange,
          sex: biologicalSex,
          duration,
          severity,
        });
        navigate(`/prediction/result/${result.id}`);
      }
    } catch (err) {
      console.error('Prediction API Error:', err);
      setServerError(
        err.message || 'Unable to connect to the AURA Disease Risk Prediction Service via backend.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 pb-16 max-w-7xl mx-auto">
      {/* ========================================================================= */}
      {/* 1. HEADER & MEDICAL DISCLAIMER */}
      {/* ========================================================================= */}
      <section className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative space-y-4 max-w-4xl">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 bg-blue-500/20 border border-blue-400/30 px-3 py-1 rounded-full text-xs font-bold text-blue-300 uppercase tracking-wider">
              <Activity size={14} className="text-blue-400" />
              <span>AURA Machine Learning Clinical Risk Assessment</span>
            </div>

            {/* Live API Status Badge */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                checkingApi
                  ? 'bg-slate-700/60 text-slate-300'
                  : apiConnected
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                  : 'bg-amber-500/20 border border-amber-400/40 text-amber-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  checkingApi ? 'bg-slate-400' : apiConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>
                {checkingApi
                  ? 'Checking AI Service...'
                  : apiConnected
                  ? 'AI Prediction Service Connected'
                  : 'AI Prediction Service Offline'}
              </span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            AI Clinical Disease Risk Prediction
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed font-medium">
            Estimate clinical risk probabilities using trained anti-leakage Machine Learning ensembles (Soft Voting
            RF + XGBoost + SVC) calibrated on standardized clinical datasets.
          </p>

          {/* Medical Disclaimer Banner */}
          <div className="mt-4 bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-2xl flex items-start gap-3 text-xs text-blue-100">
            <ShieldAlert size={20} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-extrabold text-amber-300 uppercase tracking-wider block">
                Official Clinical Decision Support Disclaimer
              </span>
              <p className="leading-relaxed">
                AURA statistical risk models are intended for triage and clinical decision support only. Predictions{' '}
                <strong>DO NOT constitute a confirmed medical diagnosis</strong> or replace qualified clinical
                evaluation. In an acute medical emergency, contact emergency medical services immediately.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 2. ASSESSMENT MODEL TABS */}
      {/* ========================================================================= */}
      <div className="flex flex-wrap gap-3 bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs">
        <button
          onClick={() => {
            setAssessmentType('diabetes');
            setRealResult(null);
            setValidationError('');
            setServerError('');
          }}
          className={`flex-1 min-w-[220px] py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
            assessmentType === 'diabetes'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Droplet size={18} />
          <span>Type 2 Diabetes Risk (Pima ML)</span>
        </button>

        <button
          onClick={() => {
            setAssessmentType('heart');
            setRealResult(null);
            setValidationError('');
            setServerError('');
          }}
          className={`flex-1 min-w-[220px] py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
            assessmentType === 'heart'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Heart size={18} />
          <span>Heart Disease Risk (Cleveland ML)</span>
        </button>

        <button
          onClick={() => {
            setAssessmentType('symptoms');
            setRealResult(null);
            setValidationError('');
            setServerError('');
          }}
          className={`flex-1 min-w-[220px] py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
            assessmentType === 'symptoms'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Activity size={18} />
          <span>General Symptom Review (Triage)</span>
        </button>
      </div>

      {/* Error Banners */}
      {validationError && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm">
          <AlertCircle size={20} className="text-amber-600 shrink-0" />
          <span className="font-semibold">{validationError}</span>
        </div>
      )}

      {serverError && (
        <div className="bg-red-50 border border-red-300 text-red-900 px-4 py-3 rounded-2xl flex items-center gap-3 text-sm">
          <AlertCircle size={20} className="text-red-600 shrink-0" />
          <div className="space-y-0.5">
            <span className="font-bold block">Backend Request Error</span>
            <p className="text-xs text-red-700">{serverError}</p>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. REAL PREDICTION RESULT CARD (DISPLAYED WHEN MODEL RETURNS) */}
      {/* ========================================================================= */}
      {realResult && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-blue-500 shadow-xl space-y-6 animate-in zoom-in-95 duration-200">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="space-y-1">
              <span className="text-xs font-black uppercase tracking-wider text-blue-600">
                AURA ML Prediction Result
              </span>
              <h2 className="text-2xl font-black text-slate-900">
                {realResult.model === 'diabetes_pima'
                  ? 'Type 2 Diabetes Risk Estimation'
                  : realResult.model === 'heart'
                  ? 'Cardiovascular Heart Disease Risk Estimation'
                  : 'Clinical Risk Assessment'}
              </h2>
            </div>

            <div
              className={`px-4 py-2 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center gap-2 ${
                realResult.prediction === 'Positive'
                  ? 'bg-red-100 text-red-700 border border-red-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}
            >
              {realResult.prediction === 'Positive' ? (
                <>
                  <AlertCircle size={18} />
                  <span>Elevated Risk Detected ({realResult.prediction})</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} />
                  <span>Standard / Low Risk ({realResult.prediction})</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Probability Score */}
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 text-center space-y-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Model Clinical Risk Score
              </span>
              <div className="text-4xl font-black text-slate-900">
                {realResult.risk_percentage ?? 0}%
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Computed by Soft Voting Ensemble (RF + XGB + SVC)
              </p>
            </div>

            {/* Class Probabilities Breakdown */}
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Class Probability Distribution
              </span>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slate-600">Negative (Class 0):</span>
                  <span className="text-slate-900">{realResult.class_probabilities?.['0'] ?? 0}%</span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full"
                    style={{ width: `${realResult.class_probabilities?.['0'] ?? 0}%` }}
                  />
                </div>

                <div className="flex justify-between text-xs font-bold pt-1">
                  <span className="text-slate-600">Positive (Class 1):</span>
                  <span className="text-slate-900">{realResult.class_probabilities?.['1'] ?? 0}%</span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-red-500 h-full rounded-full"
                    style={{ width: `${realResult.class_probabilities?.['1'] ?? 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Clinical Recommendation */}
            <div className="bg-blue-50/60 rounded-2xl p-5 border border-blue-200 space-y-2">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                <FlaskConical size={14} />
                <span>Next Clinical Steps</span>
              </span>
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                {realResult.prediction === 'Positive'
                  ? 'Model outputs indicate higher statistical alignment with risk markers. We recommend scheduling a confirmatory diagnostic evaluation (HbA1c or cardiac workup) with your physician.'
                  : 'Statistical profile aligns with low-risk reference cohorts. Maintain standard preventive wellness protocols and regular health check-ups.'}
              </p>
            </div>
          </div>

          <div className="p-4 bg-slate-100 rounded-2xl flex items-start gap-3 text-xs text-slate-600">
            <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
            <p>
              <strong>Backend Verified:</strong> {realResult.disclaimer}
            </p>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. TAB 1: DIABETES RISK FORM (REAL ML MODEL: PIMA COHORT) */}
      {/* ========================================================================= */}
      {assessmentType === 'diabetes' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <Droplet className="text-blue-600" size={22} />
                <span>Type 2 Diabetes Risk Prediction Form</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Required clinical biomarkers for FastAPI endpoint:{' '}
                <code className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded font-mono">
                  POST /thyroid/predict/diabetes_pima
                </code>
              </p>
            </div>

            {/* Quick Test Presets */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-bold hidden sm:inline">Quick Test:</span>
              <button
                type="button"
                onClick={() => handleLoadDiabetesPreset('low-risk')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Normal Profile
              </button>
              <button
                type="button"
                onClick={() => handleLoadDiabetesPreset('high-risk')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-700 hover:border-red-300 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Elevated Risk Profile
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Glucose */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Plasma Glucose (mg/dL) *</span>
                <span className="text-[10px] text-slate-400">70 - 200</span>
              </label>
              <input
                type="number"
                value={diabetesForm.Glucose}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, Glucose: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Blood Pressure */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Diastolic BP (mm Hg) *</span>
                <span className="text-[10px] text-slate-400">60 - 120</span>
              </label>
              <input
                type="number"
                value={diabetesForm.BloodPressure}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, BloodPressure: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* BMI */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Body Mass Index (BMI) *</span>
                <span className="text-[10px] text-slate-400">18.5 - 45.0</span>
              </label>
              <input
                type="number"
                step="0.1"
                value={diabetesForm.BMI}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, BMI: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Age */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Age (Years) *</span>
                <span className="text-[10px] text-slate-400">21 - 85</span>
              </label>
              <input
                type="number"
                value={diabetesForm.Age}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, Age: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Pregnancies */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Pregnancies</span>
                <span className="text-[10px] text-slate-400">0 - 15</span>
              </label>
              <input
                type="number"
                value={diabetesForm.Pregnancies}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, Pregnancies: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Insulin */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>2-Hr Serum Insulin (mu U/ml)</span>
                <span className="text-[10px] text-slate-400">0 - 300</span>
              </label>
              <input
                type="number"
                value={diabetesForm.Insulin}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, Insulin: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Skin Thickness */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Triceps Skin Fold (mm)</span>
                <span className="text-[10px] text-slate-400">10 - 50</span>
              </label>
              <input
                type="number"
                value={diabetesForm.SkinThickness}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, SkinThickness: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Diabetes Pedigree Function */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Pedigree Function (Genetic)</span>
                <span className="text-[10px] text-slate-400">0.05 - 2.5</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={diabetesForm.DiabetesPedigreeFunction}
                onChange={(e) => setDiabetesForm({ ...diabetesForm, DiabetesPedigreeFunction: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleSubmitPrediction}
              disabled={isSubmitting}
              className="w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold py-4 px-6 rounded-2xl shadow-lg shadow-blue-600/30 transition-all duration-300 hover:scale-[1.01] flex items-center justify-center gap-3 text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  <span>Computing Soft Voting Ensemble Inference...</span>
                </>
              ) : (
                <>
                  <Sparkles size={20} />
                  <span>Execute Diabetes Prediction Inference</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. TAB 2: HEART DISEASE RISK FORM (REAL ML MODEL: CLEVELAND COHORT) */}
      {/* ========================================================================= */}
      {assessmentType === 'heart' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <Heart className="text-red-500" size={22} />
                <span>Cardiovascular Heart Disease Risk Prediction</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Required clinical biomarkers for FastAPI endpoint:{' '}
                <code className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded font-mono">
                  POST /cardio/heart
                </code>
              </p>
            </div>

            {/* Quick Test Presets */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-bold hidden sm:inline">Quick Test:</span>
              <button
                type="button"
                onClick={() => handleLoadHeartPreset('low-risk')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Standard Profile
              </button>
              <button
                type="button"
                onClick={() => handleLoadHeartPreset('high-risk')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-red-50 hover:text-red-700 hover:border-red-300 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                High-Risk Profile
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Age */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Age (Years) *</label>
              <input
                type="number"
                value={heartForm.age}
                onChange={(e) => setHeartForm({ ...heartForm, age: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Biological Sex */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Biological Sex *</label>
              <select
                value={heartForm.sex}
                onChange={(e) => setHeartForm({ ...heartForm, sex: Number(e.target.value) })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              >
                <option value={1}>Male (1)</option>
                <option value={0}>Female (0)</option>
              </select>
            </div>

            {/* Resting Blood Pressure (trestbps) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Resting BP (mm Hg) *</span>
                <span className="text-[10px] text-slate-400">trestbps</span>
              </label>
              <input
                type="number"
                value={heartForm.trestbps}
                onChange={(e) => setHeartForm({ ...heartForm, trestbps: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Cholesterol (chol) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Serum Cholesterol (mg/dL) *</span>
                <span className="text-[10px] text-slate-400">chol</span>
              </label>
              <input
                type="number"
                value={heartForm.chol}
                onChange={(e) => setHeartForm({ ...heartForm, chol: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Fasting Blood Sugar > 120 (fbs) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Fasting Blood Sugar &gt; 120 mg/dL</label>
              <select
                value={heartForm.fbs}
                onChange={(e) => setHeartForm({ ...heartForm, fbs: Number(e.target.value) })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              >
                <option value={0}>No (0)</option>
                <option value={1}>Yes (1)</option>
              </select>
            </div>

            {/* Resting ECG (restecg) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Resting ECG Results</label>
              <select
                value={heartForm.restecg}
                onChange={(e) => setHeartForm({ ...heartForm, restecg: Number(e.target.value) })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              >
                <option value={0}>Normal (0)</option>
                <option value={1}>ST-T Wave Abnormality (1)</option>
                <option value={2}>Left Ventricular Hypertrophy (2)</option>
              </select>
            </div>

            {/* Max Heart Rate (thalach) */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Maximum Heart Rate Achieved (bpm) *</span>
                <span className="text-[10px] text-slate-400">thalach (70 - 210)</span>
              </label>
              <input
                type="number"
                value={heartForm.thalach}
                onChange={(e) => setHeartForm({ ...heartForm, thalach: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleSubmitPrediction}
              disabled={isSubmitting}
              className="w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold py-4 px-6 rounded-2xl shadow-lg shadow-blue-600/30 transition-all duration-300 hover:scale-[1.01] flex items-center justify-center gap-3 text-sm uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  <span>Computing Soft Voting Ensemble Inference...</span>
                </>
              ) : (
                <>
                  <Sparkles size={20} />
                  <span>Execute Heart Disease Inference</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. TAB 3: GENERAL SYMPTOM REVIEW (PRESERVED) */}
      {/* ========================================================================= */}
      {assessmentType === 'symptoms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT: Symptom Library */}
          <section className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-900">Symptom Library</h2>
                <p className="text-xs text-slate-500 font-medium">
                  Select all symptoms you are currently experiencing
                </p>
              </div>

              {/* Search input */}
              <div className="relative w-full sm:w-64">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search symptoms..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>
            </div>

            {/* Categories filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
              {['All', ...SYMPTOM_CATEGORIES].map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    selectedCategory === category
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Symptom Badges List */}
            {loadingSymptoms ? (
              <div className="p-12 text-center text-slate-400 space-y-2">
                <Loader2 size={24} className="animate-spin mx-auto text-blue-600" />
                <p className="text-xs font-semibold">Loading symptom database...</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5 max-h-[380px] overflow-y-auto p-1">
                {filteredSymptoms.map((sym) => {
                  const isSelected = selectedSymptoms.includes(sym.name);
                  return (
                    <button
                      key={sym.id}
                      onClick={() => toggleSymptom(sym.name)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/20'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100/70'
                      }`}
                    >
                      <span>{sym.name}</span>
                      {isSelected ? <Check size={14} /> : <span className="text-slate-300">+</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT: Selected & Demographics */}
          <section className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-black text-slate-900 text-base">Selected Symptoms</h3>
                <span className="text-xs font-black text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                  {selectedSymptoms.length} selected
                </span>
              </div>

              {selectedSymptoms.length > 0 && (
                <button
                  onClick={handleClearAll}
                  className="text-xs font-bold text-slate-400 hover:text-red-600 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Clear All</span>
                </button>
              )}

              {selectedSymptoms.length === 0 ? (
                <div className="p-6 text-center bg-slate-50/80 border border-dashed border-slate-200 rounded-2xl">
                  <p className="text-xs text-slate-500 font-medium">
                    No symptoms selected yet. Tap any symptom to add.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedSymptoms.map((symName) => (
                    <span
                      key={symName}
                      className="inline-flex items-center gap-1.5 bg-blue-600 text-white font-extrabold text-xs px-3 py-1.5 rounded-xl shadow-2xs"
                    >
                      <span>{symName}</span>
                      <button
                        onClick={() => toggleSymptom(symName)}
                        className="p-0.5 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Submit General Symptoms */}
            <button
              onClick={handleSubmitPrediction}
              disabled={selectedSymptoms.length === 0 || isSubmitting}
              className="w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white font-extrabold py-4 px-6 rounded-2xl shadow-lg shadow-blue-600/30 transition-all duration-300 hover:scale-[1.02] flex items-center justify-center gap-3 text-sm uppercase tracking-wider cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  <span>Analyzing Symptoms...</span>
                </>
              ) : (
                <>
                  <Sparkles size={20} />
                  <span>Analyze Symptoms with AURA</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export default Predict;
